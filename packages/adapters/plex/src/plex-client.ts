import { IMAGE_REQUEST_TIMEOUT_MS, readBytesCapped, SOURCE_REQUEST_TIMEOUT_MS, trimTrailingSlashes } from "@latestarr/adapter-core";

export interface PlexLibrary {
  key: string;
  title: string;
  type: string;
}

export interface PlexMetadataItem {
  ratingKey: string;
  title: string;
  type: string;
  addedAt: number;
  originallyAvailableAt?: string;
  summary?: string;
  thumb?: string;
  /** An episode's series poster; its own thumb is a video still. */
  grandparentThumb?: string;
  art?: string;
  grandparentTitle?: string;
  parentTitle?: string;
  /** An episode's season and series. */
  parentRatingKey?: string;
  grandparentRatingKey?: string;
  parentIndex?: number;
  index?: number;
  year?: number;
  /** An album's number of tracks (a show's or season's episodes). */
  leafCount?: number;
  /** Outside IDs ("imdb://tt0111161", "tmdb://278", "tvdb://81189"), sent
   * when asked for with includeGuids=1 (#392). */
  Guid?: { id: string }[];
}

interface PlexEnvelope<T> {
  MediaContainer: T;
}

function buildUrl(
  baseUrl: string,
  path: string,
  token: string,
  params: Record<string, string> = {},
): URL {
  // Concatenate rather than resolve as a relative URL, so any subpath in
  // baseUrl (e.g. behind a reverse proxy) is preserved instead of being
  // replaced by a leading-slash path.
  const trimmedBase = trimTrailingSlashes(baseUrl);
  const url = new URL(`${trimmedBase}${path}`);
  url.searchParams.set("X-Plex-Token", token);
  for (const [key, value] of Object.entries(params)) {
    url.searchParams.set(key, value);
  }
  return url;
}

// `thumb`/`art` on a PlexMetadataItem are paths relative to this same
// server (e.g. "/library/metadata/123/thumb/456"), not standalone URLs —
// this builds the same kind of token-bearing absolute URL any other Plex
// API call in this client already authenticates with, so the result can
// be fetched directly with no extra headers.
export function buildImageUrl(baseUrl: string, token: string, imagePath: string): string {
  return buildUrl(baseUrl, imagePath, token).toString();
}

/**
 * Fetches a Plex thumb/art image's raw bytes for CID embedding. `imageUrl`
 * is expected to be one buildImageUrl already produced (so the token is
 * already on it) — a plain fetch with no extra auth is enough. Returns
 * null instead of throwing on any failure (including a timeout), so a
 * caller embedding several items' images can skip just this one.
 */
export async function fetchImage(
  imageUrl: string,
): Promise<{ data: Uint8Array; contentType: string } | null> {
  try {
    const response = await fetch(imageUrl, {
      headers: { Accept: "image/*" },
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

async function callPlex<T>(
  baseUrl: string,
  path: string,
  token: string,
  params?: Record<string, string>,
): Promise<T> {
  const url = buildUrl(baseUrl, path, token, params);
  // Plex Media Server defaults to XML; every endpoint honors this header to
  // return JSON instead, which is what the rest of this codebase's adapters
  // are built around.
  const response = await fetch(url, {
    headers: { Accept: "application/json" },
    signal: AbortSignal.timeout(SOURCE_REQUEST_TIMEOUT_MS),
  });
  if (!response.ok) {
    throw new Error(`Plex request failed with HTTP ${response.status}`);
  }

  const body = (await response.json()) as PlexEnvelope<T>;
  return body.MediaContainer;
}

// The Plex Media Server's own permanent identifier, used to build a Plex
// web app deep link — {webUrl}/web/index.html#!/server/{machineIdentifier}
// /details?key=... — which needs to name *which* server the item lives on
// even once the browser is pointed at plex.tv/desktop rather than at the
// server directly. /identity is unauthenticated on a real Plex server, but
// the token is sent anyway (harmless) so this can reuse buildUrl/callPlex
// like every other request here.
export async function getServerIdentity(baseUrl: string, token: string): Promise<string | undefined> {
  const container = await callPlex<{ machineIdentifier?: string }>(baseUrl, "/identity", token);
  return container.machineIdentifier;
}

export async function getLibraries(baseUrl: string, token: string): Promise<PlexLibrary[]> {
  const container = await callPlex<{ Directory?: PlexLibrary[] }>(baseUrl, "/library/sections", token);
  return container.Directory ?? [];
}

export interface PlexAccount {
  id: number;
  name: string;
  // The local server's own /accounts listing doesn't carry a shared
  // user's email — that's only visible via plex.tv's own account API
  // using a plex.tv-linked account token, which this adapter (server-
  // token only) doesn't have. Kept optional here rather than omitted
  // entirely so a future plex.tv-aware lookup can populate it without an
  // interface change.
  email?: string;
}

// /accounts lists every account that has ever authenticated to this
// server (the owner plus every shared/managed user) — id 0 is always the
// server's own implicit "local" account (unauthenticated/direct access),
// not a real person, filtered out by the adapter rather than here.
export async function getAccounts(baseUrl: string, token: string): Promise<PlexAccount[]> {
  const container = await callPlex<{ Account?: PlexAccount[] }>(baseUrl, "/accounts", token);
  return container.Account ?? [];
}

// One item's own metadata: for an artist, its bio (#476).
export async function getItemSummary(baseUrl: string, token: string, ratingKey: string): Promise<string | undefined> {
  const container = await callPlex<{ Metadata?: PlexMetadataItem[] }>(
    baseUrl,
    `/library/metadata/${encodeURIComponent(ratingKey)}`,
    token,
  );
  return container.Metadata?.[0]?.summary || undefined;
}

export async function getRecentlyAdded(
  baseUrl: string,
  token: string,
  count: number,
  sectionKey?: string,
  start = 0,
): Promise<PlexMetadataItem[]> {
  // A section key scopes to one library; omitting it hits Plex's own
  // cross-library "recently added" endpoint.
  const path = sectionKey ? `/library/sections/${encodeURIComponent(sectionKey)}/recentlyAdded` : "/library/recentlyAdded";
  const container = await callPlex<{ Metadata?: PlexMetadataItem[] }>(baseUrl, path, token, {
    "X-Plex-Container-Start": String(start),
    "X-Plex-Container-Size": String(count),
    includeGuids: "1",
  });
  return container.Metadata ?? [];
}

// Several items' metadata in one request (Plex takes a comma-separated
// list of rating keys), with their outside IDs: for the shows of new
// episodes, whose IDs the episodes don't carry (#392).
export async function getItemsWithGuids(baseUrl: string, token: string, ratingKeys: string[]): Promise<PlexMetadataItem[]> {
  if (ratingKeys.length === 0) return [];
  const container = await callPlex<{ Metadata?: PlexMetadataItem[] }>(
    baseUrl,
    `/library/metadata/${ratingKeys.map((key) => encodeURIComponent(key)).join(",")}`,
    token,
    { includeGuids: "1" },
  );
  return container.Metadata ?? [];
}
