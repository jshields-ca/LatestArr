import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import {
  IMAGE_REQUEST_TIMEOUT_MS,
  readBytesCapped,
  SignInError,
  SOURCE_REQUEST_TIMEOUT_MS,
  sameOrigin,
  trimTrailingSlashes,
} from "@latestarr/adapter-core";

// Pley's own API (docs/API.md in pley-media-server/pley): JSON under /api,
// snake_case, ids are numbers and times are unix seconds. Its Plex- and
// Jellyfin-compatible APIs take long-lived tokens, but this one doesn't
// (#526): LatestArr signs in with a username and password once, keeps the
// session token Pley gives back (which lasts until it goes 90 days unused),
// and never keeps the password.

export type LibraryKind = "movies" | "shows" | "music" | "audiobooks";

export interface PleyServer {
  id: string;
  name: string;
  version?: string;
  two_step_required?: boolean;
  proof?: string | null;
  address?: string;
}

export interface PleyUser {
  id: number;
  username: string;
  name: string;
  is_admin: boolean;
  managed: boolean;
  disabled: boolean;
}

export interface PleyLibrary {
  id: number;
  name: string;
  kind: LibraryKind;
}

export interface PleyItem {
  id: number;
  library_id: number;
  kind: string;
  title: string;
  year?: number;
  index?: number;
  parent_id?: number;
  parent_title?: string;
  parent_index?: number;
  grandparent_id?: number;
  grandparent_title?: string;
  duration_ms?: number;
  rating?: number;
  added_at: number;
  poster_url?: string;
  leaf_count?: number;
  summary?: string;
  release_date?: string;
  authors?: string[];
}

export interface PleyItemDetail extends PleyItem {
  tmdb_id?: number | null;
  imdb_id?: string | null;
  book?: { asin?: string };
}

/** What's kept for a Pley source in place of the password. */
export interface PleySession {
  token: string;
  /** The account signed in, shown on the Sources page. */
  username: string;
  /** The server signed in to, which proves it before each use. */
  serverId: string;
  proofId?: string;
  proofKey?: string;
}

const USER_AGENT = "LatestArr";

function buildUrl(baseUrl: string, path: string, params: Record<string, string> = {}): URL {
  // Only ever a web address: never file:, data: or anything else fetch reads.
  if (!/^https?:$/.test(new URL(baseUrl).protocol)) {
    throw new Error("Pley's Base URL has to start with http:// or https://");
  }
  const url = new URL(`${trimTrailingSlashes(baseUrl)}${path}`);
  for (const [key, value] of Object.entries(params)) url.searchParams.set(key, value);
  return url;
}

// Pley shows audiobook libraries only to requests that say they can show
// them. Pictures don't depend on it.
function headers(token?: string): Record<string, string> {
  return {
    Accept: "application/json",
    "User-Agent": USER_AGENT,
    "X-Pley-Features": "audiobooks",
    ...(token && { Authorization: `Bearer ${token}` }),
  };
}

async function errorMessage(response: Response): Promise<string | undefined> {
  try {
    const body = (await response.json()) as { message?: unknown };
    return typeof body.message === "string" ? body.message : undefined;
  } catch {
    return undefined;
  }
}

export const SIGNED_OUT_MESSAGE =
  "Pley ended LatestArr's sign-in (signed out, a new password, or 90 days unused). Edit the source and sign in again.";

async function call<T>(baseUrl: string, token: string, path: string, params?: Record<string, string>): Promise<T> {
  const response = await fetch(buildUrl(baseUrl, path, params), {
    headers: headers(token),
    redirect: "error",
    signal: AbortSignal.timeout(SOURCE_REQUEST_TIMEOUT_MS),
  });
  if (response.status === 401) throw new Error(SIGNED_OUT_MESSAGE);
  if (!response.ok) {
    const message = await errorMessage(response);
    throw new Error(`Pley request failed with HTTP ${response.status}${message ? `: ${message}` : ""}`);
  }
  return (await response.json()) as T;
}

export async function getServer(baseUrl: string, proof?: { challenge: string; proofId: string }): Promise<PleyServer> {
  const response = await fetch(
    buildUrl(baseUrl, "/api/server", proof ? { challenge: proof.challenge, proof_id: proof.proofId } : {}),
    // A proof counts only from the address itself, never after a redirect.
    { headers: headers(), redirect: "manual", signal: AbortSignal.timeout(SOURCE_REQUEST_TIMEOUT_MS) },
  );
  if (!response.ok) {
    const message = response.status >= 300 && response.status < 400 ? "it redirected elsewhere" : await errorMessage(response);
    const error = new Error(`Pley answered HTTP ${response.status}${message ? `: ${message}` : ""}`);
    (error as Error & { status?: number }).status = response.status;
    throw error;
  }
  return (await response.json()) as PleyServer;
}

interface LoginFailure {
  code?: string;
  message?: string;
}

/**
 * Signs in and returns the session to keep. Pley gives the token in the
 * body only to clients that send no Origin header, as a server's fetch
 * doesn't. Refusals are SignInErrors, worded for the Sources page.
 */
export async function signIn(
  baseUrl: string,
  input: { username: string; password: string; code?: string },
): Promise<PleySession> {
  const response = await fetch(buildUrl(baseUrl, "/api/auth/login"), {
    method: "POST",
    headers: { ...headers(), "Content-Type": "application/json" },
    body: JSON.stringify({ username: input.username, password: input.password, ...(input.code && { code: input.code }) }),
    redirect: "error",
    signal: AbortSignal.timeout(SOURCE_REQUEST_TIMEOUT_MS),
  });
  if (!response.ok) {
    let failure: LoginFailure = {};
    try {
      failure = (await response.json()) as LoginFailure;
    } catch {
      // Not Pley's JSON: answered below by status.
    }
    if (response.status === 401 && failure.code === "two_step") {
      throw new SignInError(
        input.code
          ? "Pley didn't accept that two-step code. Enter the current code from your authenticator app, or a recovery code."
          : "This Pley account uses two-step sign-in. Enter the code from your authenticator app in Two-step code.",
        "code",
      );
    }
    if (response.status === 401 && failure.code === "two_step_setup") {
      throw new SignInError(
        "This Pley server requires two-step sign-in, and this account hasn't set it up yet. Sign in to Pley's web app once to set it up, then sign in here with a code.",
      );
    }
    if (response.status === 401) throw new SignInError("Pley didn't accept that username and password.");
    if (response.status === 403) throw new SignInError("That Pley account is disabled.");
    if (response.status === 429) {
      throw new SignInError("Too many sign-in attempts. Pley allows 5 failures in 15 minutes, so wait a while and try again.");
    }
    throw new Error(`Pley answered HTTP ${response.status}${failure.message ? `: ${failure.message}` : ""}`);
  }
  const body = (await response.json()) as { user?: PleyUser; token?: string };
  if (!body.token || !body.user) throw new Error("Pley signed in but sent no token back");

  // The key the server proves itself with before each later use. A server
  // older than these proofs has no such endpoint: its id alone is kept.
  const keyResponse = await fetch(buildUrl(baseUrl, "/api/server/proof-key"), {
    headers: headers(body.token),
    redirect: "error",
    signal: AbortSignal.timeout(SOURCE_REQUEST_TIMEOUT_MS),
  }).catch(() => undefined);
  let key: { server_id?: string; proof_id?: string; proof_key?: string } = {};
  if (keyResponse?.ok) key = (await keyResponse.json()) as typeof key;
  const serverId = key.server_id ?? (await getServer(baseUrl)).id;

  return {
    token: body.token,
    username: body.user.username,
    serverId,
    ...(key.proof_id && key.proof_key && { proofId: key.proof_id, proofKey: key.proof_key }),
  };
}

/** Ends a session. Best-effort: never rejects. */
export async function signOut(baseUrl: string, token: string): Promise<void> {
  await fetch(buildUrl(baseUrl, "/api/auth/logout"), {
    method: "POST",
    headers: headers(token),
    redirect: "error",
    signal: AbortSignal.timeout(SOURCE_REQUEST_TIMEOUT_MS),
  }).catch(() => undefined);
}

/** The address a proof covers, written as Pley writes its issuer: scheme,
 *  lower-case host and any port that isn't the default, no path. */
export function proofAddress(baseUrl: string): string {
  return new URL(baseUrl).origin;
}

export function serverProof(proofKey: string, serverId: string, address: string, challenge: string): string {
  return createHmac("sha256", Buffer.from(proofKey, "base64url"))
    .update(`pley-server-proof\n${serverId}\n${address}\n${challenge}`)
    .digest("base64url");
}

function sameText(a: string, b: string): boolean {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  return left.length === right.length && timingSafeEqual(left, right);
}

// As Pley's own apps do, a proof counts for half an hour.
const PROOF_LIFETIME_MS = 30 * 60 * 1000;
const provenAt = new Map<string, number>();

/** Test-only: forgets every proof. */
export function clearProofs(): void {
  provenAt.clear();
}

/**
 * Makes sure the server at baseUrl is the one LatestArr signed in to before
 * the token goes there: an address can later lead to another device (the
 * router hands it out again). The server answers a random challenge with
 * an HMAC under a key only it and this sign-in share. A session from a Pley
 * older than these proofs has no key, and isn't checked. `fresh` asks again
 * even within the half hour.
 */
export async function verifyServer(
  baseUrl: string,
  session: Pick<PleySession, "serverId" | "proofId" | "proofKey">,
  options: { fresh?: boolean } = {},
): Promise<void> {
  if (!session.proofId || !session.proofKey) return;
  const address = proofAddress(baseUrl);
  const cacheKey = `${address}\n${session.serverId}\n${session.proofId}`;
  const proven = provenAt.get(cacheKey);
  // A refresh token and a sign-out wait for a proof made just then.
  if (!options.fresh && proven !== undefined && Date.now() - proven < PROOF_LIFETIME_MS) return;

  const challenge = randomBytes(32).toString("base64url");
  let server: PleyServer;
  try {
    server = await getServer(baseUrl, { challenge, proofId: session.proofId });
  } catch (err) {
    const status = (err as { status?: number }).status;
    // A 5xx is the server (or a proxy before it) out of reach for now.
    if (status === undefined || status >= 500) throw err;
    throw new Error(
      `LatestArr didn't send its Pley sign-in, because the server at this address wouldn't prove it's the one signed in to (${(err as Error).message}). Pley proves itself only to apps on its home network, or through a proxy there.`,
      { cause: err },
    );
  }
  const expected = serverProof(session.proofKey, session.serverId, address, challenge);
  if (server.id === session.serverId && typeof server.proof === "string" && sameText(server.proof, expected)) {
    provenAt.set(cacheKey, Date.now());
    return;
  }
  if (server.id === session.serverId && server.address && server.address !== address) {
    throw new Error(
      `The Pley server here proved itself for ${server.address}, not ${address}. A reverse proxy in front of Pley must pass on the original Host and X-Forwarded-Proto.`,
    );
  }
  throw new Error(
    "LatestArr didn't send its Pley sign-in, because another server answers at this address now. Check the Base URL, or edit the source and sign in again if this Pley server was reinstalled.",
  );
}

export function getMe(baseUrl: string, token: string): Promise<PleyUser> {
  return call<PleyUser>(baseUrl, token, "/api/auth/me");
}

export function getLibraries(baseUrl: string, token: string): Promise<PleyLibrary[]> {
  return call<PleyLibrary[]>(baseUrl, token, "/api/libraries");
}

/** A library's top-level items (a music library's albums), newest first. */
export async function getNewestItems(
  baseUrl: string,
  token: string,
  libraryId: number,
  options: { offset: number; limit: number; albums?: boolean; summaries?: boolean },
): Promise<PleyItem[]> {
  const body = await call<{ items?: PleyItem[] }>(baseUrl, token, `/api/libraries/${libraryId}/items`, {
    sort: "added",
    order: "desc",
    offset: String(options.offset),
    limit: String(options.limit),
    ...(options.albums && { kind: "album" }),
    ...(options.summaries && { summaries: "1" }),
  });
  return body.items ?? [];
}

/** A show's seasons, a season's episodes, by number. */
export async function getChildren(baseUrl: string, token: string, id: number): Promise<PleyItem[]> {
  const body = await call<{ items?: PleyItem[] }>(baseUrl, token, `/api/items/${id}/children`);
  return body.items ?? [];
}

/** One item's details. Not for movies or episodes: asking for one of those
 *  starts Pley reading its video ahead, as if it were about to play. */
export function getItem(baseUrl: string, token: string, id: number): Promise<PleyItemDetail> {
  return call<PleyItemDetail>(baseUrl, token, `/api/items/${id}`);
}

/** Every account, for an administrator's sign-in. */
export async function getUsers(baseUrl: string, token: string): Promise<PleyUser[]> {
  const response = await fetch(buildUrl(baseUrl, "/api/users"), {
    headers: headers(token),
    redirect: "error",
    signal: AbortSignal.timeout(SOURCE_REQUEST_TIMEOUT_MS),
  });
  if (response.status === 403) {
    throw new Error("Listing Pley's users needs an administrator's account. Sign this source in as one to import them.");
  }
  if (response.status === 401) throw new Error(SIGNED_OUT_MESSAGE);
  if (!response.ok) throw new Error(`Pley request failed with HTTP ${response.status}`);
  return (await response.json()) as PleyUser[];
}

/** An image address from an item (its poster_url), sized for an email card. */
export function imageUrl(baseUrl: string, path: string): string {
  const url = new URL(`${trimTrailingSlashes(baseUrl)}${path.startsWith("/") ? path : `/${path}`}`);
  url.searchParams.set("w", "300");
  return url.toString();
}

/** Resolves to null (never rejects), so one missing poster doesn't fail a
 *  send. The token goes only to the source's own address. */
export async function fetchImage(
  baseUrl: string,
  token: string,
  url: string,
): Promise<{ data: Uint8Array; contentType: string } | null> {
  if (!sameOrigin(url, baseUrl)) return null;
  try {
    const response = await fetch(url, {
      headers: { Accept: "image/*", "User-Agent": USER_AGENT, Authorization: `Bearer ${token}` },
      redirect: "error",
      signal: AbortSignal.timeout(IMAGE_REQUEST_TIMEOUT_MS),
    });
    if (!response.ok) return null;
    const contentType = response.headers.get("content-type") ?? "image/jpeg";
    const data = await readBytesCapped(response);
    return data ? { data, contentType } : null;
  } catch {
    return null;
  }
}

// ---- Sign-in through Pley's own page (OAuth 2.1), the second way in ----
//
// Each LatestArr is its own app to Pley: its client ID is the https address
// of a small JSON description it serves itself, and Pley sends the browser
// back to it. Pley reads that description only over https on port 443 from
// a public address, and only once an administrator turns on "Apps by other
// publishers", so this suits an install with a public address; the
// username-and-password sign-in works everywhere else. The token opens only
// what the `library` scope allows.

export const OAUTH_SCOPE = "library";

/** What an OAuth sign-in keeps: a one-hour access token, the refresh token
 *  that replaces it (each works once), and the server's proof key. */
export interface PleyGrant {
  accessToken: string;
  refreshToken: string;
  /** When the access token stops working, in ms since 1970. */
  expiresAt: number;
  clientId: string;
  serverId: string;
  proofId?: string;
  proofKey?: string;
}

interface TokenAnswer {
  access_token?: string;
  refresh_token?: string;
  expires_in?: number;
  server_id?: string;
  proof_id?: string;
  proof_key?: string;
  error?: string;
  error_description?: string;
}

interface AuthorizationServerAnswer {
  issuer?: unknown;
  authorization_endpoint?: unknown;
  client_id_metadata_document_supported?: unknown;
}

/** Where Pley's consent page is, checked to be on the Base URL's own address. */
export interface PleyAuthorizationServer {
  /** Pley's own name for the address it was asked at: the Base URL's origin. */
  issuer: string;
  /** The consent page's path and query, on that address. */
  authorizationPath: string;
  /** Whether Pley's administrator allows apps by other publishers. */
  thirdPartyApps: boolean;
}

/**
 * Pley's sign-in addresses (RFC 8414), as seen at baseUrl. Pley answers for
 * the address it was asked at, so its issuer has to be the Base URL's own
 * origin, and its consent page has to be on that origin too. Only the
 * page's path is kept: the browser is never sent to an address Pley names,
 * only to the Base URL's (or the source's Public URL's) own.
 */
export async function getAuthorizationServer(baseUrl: string): Promise<PleyAuthorizationServer> {
  const response = await fetch(buildUrl(baseUrl, "/.well-known/oauth-authorization-server"), {
    headers: { Accept: "application/json", "User-Agent": USER_AGENT },
    redirect: "error",
    signal: AbortSignal.timeout(SOURCE_REQUEST_TIMEOUT_MS),
  });
  if (response.status === 404) throw new Error("This Pley server is too old to sign in apps through its own page. Use a username and password instead.");
  if (!response.ok) throw new Error(`Pley answered HTTP ${response.status}`);
  const answer = (await response.json()) as AuthorizationServerAnswer;

  const origin = new URL(baseUrl).origin;
  const issuer = typeof answer.issuer === "string" ? answer.issuer.replace(/\/+$/, "") : "";
  if (issuer !== origin) {
    throw new Error(
      issuer
        ? `The server at ${origin} says it's ${issuer}. Use the address Pley answers at as the Base URL.`
        : `The server at ${origin} didn't say where Pley's sign-in page is. Check that the Base URL is Pley's address.`,
    );
  }
  let endpoint: URL;
  try {
    endpoint = new URL(String(answer.authorization_endpoint));
  } catch {
    throw new Error("Pley didn't say where its sign-in page is");
  }
  if (endpoint.origin !== origin) {
    throw new Error(`Pley put its sign-in page on another address (${endpoint.origin}), so LatestArr won't send you there`);
  }
  return {
    issuer,
    authorizationPath: `${endpoint.pathname}${endpoint.search}`,
    thirdPartyApps: answer.client_id_metadata_document_supported === true,
  };
}

/**
 * The consent page's address on origin. Built by setting the path on that
 * origin, so a path like `//elsewhere/x` stays a path and can't name a host.
 */
export function authorizationUrl(origin: string, server: Pick<PleyAuthorizationServer, "authorizationPath">): URL {
  const url = new URL(origin);
  if (!/^https?:$/.test(url.protocol)) throw new Error("Pley's sign-in page has to be on an http:// or https:// address");
  const page = new URL(server.authorizationPath, "http://path.invalid");
  url.pathname = page.pathname;
  url.search = page.search;
  if (url.origin !== new URL(origin).origin) throw new Error("Pley's sign-in page isn't on Pley's address");
  return url;
}

/** A PKCE verifier and its S256 challenge (RFC 7636). */
export function pkcePair(): { verifier: string; challenge: string } {
  const verifier = randomBytes(32).toString("base64url");
  return { verifier, challenge: createHash("sha256").update(verifier).digest("base64url") };
}

function grantFrom(answer: TokenAnswer, clientId: string, previous?: PleyGrant): PleyGrant {
  if (!answer.access_token || !answer.refresh_token) {
    throw new Error("Pley gave LatestArr no refresh token, so the sign-in couldn't last past an hour");
  }
  const serverId = answer.server_id ?? previous?.serverId;
  if (!serverId) throw new Error("Pley's token answer didn't say which server it is");
  // The first proof key a sign-in gets is kept; a later one never replaces it.
  const proofId = previous?.proofId ?? answer.proof_id;
  const proofKey = previous?.proofKey ?? answer.proof_key;
  return {
    accessToken: answer.access_token,
    refreshToken: answer.refresh_token,
    expiresAt: Date.now() + (answer.expires_in ?? 3600) * 1000,
    clientId,
    serverId,
    ...(proofId && proofKey && { proofId, proofKey }),
  };
}

async function tokenRequest(baseUrl: string, form: Record<string, string>): Promise<{ status: number; answer: TokenAnswer }> {
  const response = await fetch(buildUrl(baseUrl, "/api/oauth/token"), {
    method: "POST",
    headers: { Accept: "application/json", "User-Agent": USER_AGENT, "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams(form).toString(),
    redirect: "error",
    signal: AbortSignal.timeout(SOURCE_REQUEST_TIMEOUT_MS),
  });
  let answer: TokenAnswer = {};
  try {
    answer = (await response.json()) as TokenAnswer;
  } catch {
    // Answered below by status.
  }
  return { status: response.status, answer };
}

/** Exchanges the code Pley sent the browser back with (within 60 seconds). */
export async function exchangeCode(
  baseUrl: string,
  input: { code: string; verifier: string; clientId: string; redirectUri: string },
): Promise<PleyGrant> {
  const { status, answer } = await tokenRequest(baseUrl, {
    grant_type: "authorization_code",
    code: input.code,
    client_id: input.clientId,
    code_verifier: input.verifier,
    redirect_uri: input.redirectUri,
  });
  if (status >= 400 || answer.error) {
    throw new SignInError(`Pley didn't finish the sign-in: ${answer.error_description ?? answer.error ?? `HTTP ${status}`}`);
  }
  return grantFrom(answer, input.clientId);
}

export const GRANT_ENDED_MESSAGE =
  "Pley ended LatestArr's sign-in (signed out in Pley, a new password, 90 days unused, or a year since it was allowed). Edit the source and sign in again.";

/**
 * Trades the refresh token for new tokens. Each refresh token works once:
 * one used twice ends the sign-in, so callers refresh one at a time.
 */
export async function refreshGrant(baseUrl: string, grant: PleyGrant): Promise<PleyGrant> {
  const { status, answer } = await tokenRequest(baseUrl, {
    grant_type: "refresh_token",
    refresh_token: grant.refreshToken,
    client_id: grant.clientId,
  });
  if (answer.error === "invalid_grant" || answer.error === "unauthorized_client") throw new Error(GRANT_ENDED_MESSAGE);
  if (status >= 400 || answer.error) {
    throw new Error(`Pley didn't renew LatestArr's sign-in: ${answer.error_description ?? answer.error ?? `HTTP ${status}`}`);
  }
  return grantFrom(answer, grant.clientId, grant);
}

/** Signs the app out (RFC 7009). Best-effort: never rejects. */
export async function revokeGrant(baseUrl: string, grant: Pick<PleyGrant, "refreshToken" | "clientId">): Promise<void> {
  await fetch(buildUrl(baseUrl, "/api/oauth/revoke"), {
    method: "POST",
    headers: { "User-Agent": USER_AGENT, "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ token: grant.refreshToken, client_id: grant.clientId }).toString(),
    redirect: "error",
    signal: AbortSignal.timeout(SOURCE_REQUEST_TIMEOUT_MS),
  }).catch(() => undefined);
}
