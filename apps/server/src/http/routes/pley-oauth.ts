import { randomBytes } from "node:crypto";
import { getAdapter } from "@latestarr/adapter-core";
import { authorizationUrl, completeOAuthSignIn, getAuthorizationServer, OAUTH_SCOPE, pkcePair } from "@latestarr/adapter-pley";
import { decrypt, encrypt } from "@latestarr/crypto";
import { type Db, sourceConnections } from "@latestarr/db";
import { eq } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { hasRole } from "../../auth/roles.js";
import { getSessionUser, SESSION_COOKIE } from "../../auth/session.js";
import { isPrivateOrigin } from "../../mailer/unsubscribe.js";
import { getEncryptionKey } from "../../secrets.js";
import { requireAuth } from "../require-auth.js";
import { parseBody } from "../validate.js";

// Signing a Pley source in on Pley's own page (OAuth 2.1, #526). Pley has
// no app registry: an app's client ID is the https address of a small JSON
// description that the app serves, and Pley reads it when someone opens its
// consent page. So each LatestArr serves its own, at WEB_ORIGIN, and Pley
// sends the browser back there with a code. Pley reads the description
// only over https on port 443 from a public address, so this needs
// WEB_ORIGIN to be one; the username-and-password sign-in works anywhere.

const CLIENT_PATH = "/api/pley/client.json";
const CALLBACK_PATH = "/api/pley/callback";
const FLOW_TTL_MS = 10 * 60 * 1000;

const IP_ADDRESS = /^(\d{1,3}(\.\d{1,3}){3}|\[[0-9a-f:.]+\])$/i;

/** Where this LatestArr can be a Pley app from, or why it can't. */
export function oauthOrigin(webOrigin = process.env.WEB_ORIGIN): { origin: string } | { reason: string } {
  const needs = "Signing in on Pley's page needs WEB_ORIGIN to be LatestArr's public https address on a domain name, with no port";
  let url: URL;
  try {
    url = new URL(webOrigin ?? "");
  } catch {
    return { reason: `${needs}, and it isn't set.` };
  }
  if (url.protocol !== "https:" || url.port !== "" || IP_ADDRESS.test(url.hostname) || !url.hostname.includes(".")) {
    return { reason: `${needs} (it's ${url.origin}).` };
  }
  if (isPrivateOrigin(url.origin)) {
    return { reason: `${needs}: Pley reads LatestArr's description from the internet, and ${url.hostname} is a private name.` };
  }
  return { origin: url.origin };
}

export function pleyClient(origin: string) {
  return { clientId: `${origin}${CLIENT_PATH}`, redirectUri: `${origin}${CALLBACK_PATH}` };
}

interface Flow {
  userId: string;
  expiresAt: number;
  verifier: string;
  clientId: string;
  redirectUri: string;
  /** The issuer of the address the browser signs in at (RFC 9207). */
  issuer: string;
  draft: { name: string; baseUrl: string; publicUrl?: string; sourceId?: string };
}

const flows = new Map<string, Flow>();

function takeFlow(state: string): Flow | undefined {
  const now = Date.now();
  for (const [key, flow] of flows) if (flow.expiresAt <= now) flows.delete(key);
  const flow = flows.get(state);
  flows.delete(state);
  return flow;
}

/** Why a sign-in ended, for the Sources page to say in words. */
export type PleyOutcome = "added" | "signed-in" | "denied" | "expired" | "failed";

const authorizeSchema = z.union([
  z.object({ sourceId: z.string().min(1) }),
  z.object({
    name: z.string().trim().min(1, "name is required"),
    baseUrl: z.url({ protocol: /^https?$/, error: "baseUrl must be an http:// or https:// address" }),
    publicUrl: z.union([z.url({ protocol: /^https?$/ }), z.literal("")]).optional(),
  }),
]);

export function registerPleyOAuthRoutes(app: FastifyInstance, db: Db): void {
  // The app's description, which Pley reads when its consent page opens.
  // Public: Pley sends no cookies, and it holds nothing secret.
  app.get("/pley/client.json", async (_request, reply) => {
    const available = oauthOrigin();
    if (!("origin" in available)) return reply.code(404).send({ error: "Not found" });
    const { clientId, redirectUri } = pleyClient(available.origin);
    return reply.header("Cache-Control", "public, max-age=3600").send({
      client_id: clientId,
      client_name: "LatestArr",
      redirect_uris: [redirectUri],
      grant_types: ["authorization_code", "refresh_token"],
      response_types: ["code"],
      token_endpoint_auth_method: "none",
      scope: OAUTH_SCOPE,
    });
  });

  // Where Pley sends the browser back. It has to work as a plain
  // navigation, so a missing session or flow goes back to the Sources page
  // with an outcome, not a JSON error.
  app.get<{ Querystring: Record<string, string | undefined> }>("/pley/callback", async (request, reply) => {
    const back = (outcome: PleyOutcome) => {
      const base = process.env.WEB_ORIGIN?.replace(/\/+$/, "") ?? "";
      return reply.redirect(`${base}/sources?pley=${outcome}`);
    };
    const { state, code, error, iss } = request.query;
    const flow = state ? takeFlow(state) : undefined;
    const token = request.cookies[SESSION_COOKIE];
    const user = token ? await getSessionUser(db, token) : null;
    if (!flow || flow.expiresAt <= Date.now() || !user || user.id !== flow.userId || !hasRole(user.role, "admin")) {
      request.log.warn("Pley sign-in came back without the sign-in that started it: it took over 10 minutes, or another browser finished it");
      return back("expired");
    }
    const log = request.log.child({ user: user.email });
    if (error) {
      log.info({ error }, `Pley sign-in for "${flow.draft.name}" ended: ${error}`);
      return back(error === "access_denied" ? "denied" : "failed");
    }
    if (iss && iss !== flow.issuer) {
      log.warn({ iss, expected: flow.issuer }, "Pley sign-in came back from another server than it went to");
      return back("failed");
    }
    if (!code) return back("failed");

    let credentials: Record<string, string>;
    try {
      credentials = await completeOAuthSignIn(flow.draft.baseUrl, {
        code,
        verifier: flow.verifier,
        clientId: flow.clientId,
        redirectUri: flow.redirectUri,
      });
    } catch (err) {
      log.warn({ err }, `Couldn't finish the Pley sign-in for "${flow.draft.name}"`);
      return back("failed");
    }
    const credentialsEncrypted = encrypt(JSON.stringify(credentials), getEncryptionKey());

    const { draft } = flow;
    if (draft.sourceId) {
      const [existing] = await db.select().from(sourceConnections).where(eq(sourceConnections.id, draft.sourceId));
      if (!existing) return back("failed");
      await db.update(sourceConnections).set({ credentialsEncrypted }).where(eq(sourceConnections.id, existing.id));
      // The sign-in this one replaces isn't used any more.
      const adapter = getAdapter("pley");
      try {
        const old = JSON.parse(decrypt(existing.credentialsEncrypted, getEncryptionKey())) as Record<string, string>;
        await adapter?.releaseCredentials?.({ baseUrl: existing.baseUrl, credentials: old });
      } catch {
        // Unreadable or out of reach: it ends on its own.
      }
      log.info({ sourceId: existing.id }, `Signed source "${existing.name}" in to Pley again, on Pley's page`);
      return back("signed-in");
    }
    const [row] = await db
      .insert(sourceConnections)
      .values({ name: draft.name, kind: "pley", baseUrl: draft.baseUrl, publicUrl: draft.publicUrl ?? null, credentialsEncrypted })
      .returning();
    log.info({ sourceId: row!.id, kind: "pley" }, `Added pley source "${draft.name}", signed in on Pley's page`);
    return back("added");
  });

  void app.register(async (scope) => {
    scope.addHook("preHandler", requireAuth(db, { read: "admin", write: "admin" }));

    // Whether the Sources page can offer Pley's page, and if not, why.
    scope.get("/pley/oauth", async (_request, reply) => {
      const available = oauthOrigin();
      if (!("origin" in available)) return reply.send({ available: false, reason: available.reason });
      return reply.send({ available: true, ...pleyClient(available.origin) });
    });

    // Starts a sign-in: for a new source (its name and addresses) or to
    // sign an existing one in again. Answers with where to send the browser.
    scope.post("/pley/authorize", async (request, reply) => {
      const body = parseBody(authorizeSchema, request.body, reply);
      if (!body) return reply;
      const available = oauthOrigin();
      if (!("origin" in available)) return reply.code(409).send({ error: available.reason });
      const origin = new URL(available.origin);
      if (request.host !== origin.host) {
        return reply.code(409).send({ error: `Open LatestArr at ${available.origin} to sign in on Pley's page: that's where Pley sends you back to.` });
      }

      let draft: Flow["draft"];
      if ("sourceId" in body) {
        const [row] = await db.select().from(sourceConnections).where(eq(sourceConnections.id, body.sourceId));
        if (!row || row.kind !== "pley") return reply.code(404).send({ error: "Not found" });
        draft = { name: row.name, baseUrl: row.baseUrl, publicUrl: row.publicUrl ?? undefined, sourceId: row.id };
      } else {
        draft = { name: body.name, baseUrl: body.baseUrl, publicUrl: body.publicUrl || undefined };
      }

      let server: Awaited<ReturnType<typeof getAuthorizationServer>>;
      try {
        server = await getAuthorizationServer(draft.baseUrl);
      } catch (err) {
        return reply.code(502).send({ error: `Couldn't reach Pley: ${err instanceof Error ? err.message : "Unknown error"}` });
      }
      if (!server.thirdPartyApps) {
        return reply.code(409).send({
          error: "This Pley server doesn't allow apps by other publishers yet. Turn them on in Pley under Settings, Server, Apps, then try again.",
        });
      }

      // The browser signs in at Pley's public address when there is one:
      // the Base URL may only work from LatestArr's server. Either way it
      // goes to an address the admin typed, never one Pley's answer names.
      let authorize: URL;
      try {
        authorize = authorizationUrl(draft.publicUrl ? new URL(draft.publicUrl).origin : server.issuer, server);
      } catch (err) {
        return reply.code(502).send({ error: `Couldn't reach Pley: ${err instanceof Error ? err.message : "Unknown error"}` });
      }
      const { clientId, redirectUri } = pleyClient(available.origin);
      const { verifier, challenge } = pkcePair();
      const state = randomBytes(32).toString("base64url");
      flows.set(state, {
        userId: request.sessionUser!.id,
        expiresAt: Date.now() + FLOW_TTL_MS,
        verifier,
        clientId,
        redirectUri,
        issuer: authorize.origin,
        draft,
      });
      for (const [key, value] of Object.entries({
        response_type: "code",
        client_id: clientId,
        redirect_uri: redirectUri,
        code_challenge: challenge,
        code_challenge_method: "S256",
        scope: OAUTH_SCOPE,
        state,
      })) {
        authorize.searchParams.set(key, value);
      }
      request.log.info({ sourceId: draft.sourceId }, `Sending the browser to Pley to sign "${draft.name}" in`);
      return reply.send({ url: authorize.toString() });
    });
  });
}

/** Test-only. */
export function clearPleyFlows(): void {
  flows.clear();
}
