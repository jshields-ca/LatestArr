// Audiobookshelf exposes a documented REST API (see
// https://api.audiobookshelf.org/) authenticated with a bearer token
// (`Authorization: Bearer <token>`, or a `?token=` query param for GET
// requests — we use the header form here).

import { IMAGE_REQUEST_TIMEOUT_MS, readBytesCapped, SOURCE_REQUEST_TIMEOUT_MS, trimTrailingSlashes } from "@latestarr/adapter-core";

export interface AudiobookshelfLibrary {
  id: string;
  name: string;
  mediaType: string;
}

export interface AudiobookshelfMetadata {
  title: string;
  authorName?: string;
  description?: string;
  // Documented as a string (e.g. "2008"), not a number.
  publishedYear?: string;
  /** Either may be null or missing; used to match the same book on another
   * server (#392). */
  isbn?: string | null;
  asin?: string | null;
}

export interface AudiobookshelfLibraryItem {
  id: string;
  mediaType: string;
  media: { metadata: AudiobookshelfMetadata; coverPath?: string };
  // Milliseconds since epoch — unlike Tautulli/Plex's seconds-based Unix
  // timestamps, this can be passed directly to `new Date(...)`.
  addedAt: number;
  updatedAt: number;
}

interface LibrariesResponse {
  libraries: AudiobookshelfLibrary[];
}

interface LibraryItemsResponse {
  results: AudiobookshelfLibraryItem[];
}

function buildUrl(baseUrl: string, path: string, params: Record<string, string> = {}): URL {
  const trimmedBase = trimTrailingSlashes(baseUrl);
  const url = new URL(`${trimmedBase}${path}`);
  for (const [key, value] of Object.entries(params)) {
    url.searchParams.set(key, value);
  }
  return url;
}

async function callAudiobookshelf<T>(
  baseUrl: string,
  path: string,
  token: string,
  params?: Record<string, string>,
): Promise<T> {
  const url = buildUrl(baseUrl, path, params);
  const response = await fetch(url, {
    headers: { Authorization: `Bearer ${token}` },
    signal: AbortSignal.timeout(SOURCE_REQUEST_TIMEOUT_MS),
  });
  if (!response.ok) {
    throw new Error(`Audiobookshelf request failed with HTTP ${response.status}`);
  }
  return (await response.json()) as T;
}

export async function getLibraries(baseUrl: string, token: string): Promise<AudiobookshelfLibrary[]> {
  const body = await callAudiobookshelf<LibrariesResponse>(baseUrl, "/api/libraries", token);
  return body.libraries ?? [];
}

// Audiobookshelf's cover endpoint accepts the token as a `?token=` query
// param for GET requests (see the top-of-file comment) — unlike
// callAudiobookshelf's header-based auth used for the JSON API, this lets
// the resulting URL be fetched with no extra headers, the same way
// buildImageUrl works for the Plex adapter.
export function buildCoverUrl(baseUrl: string, token: string, itemId: string): string {
  return buildUrl(baseUrl, `/api/items/${itemId}/cover`, { token }).toString();
}

// Audiobookshelf's web client resolves a library item's detail page at this
// route (no auth needed in the URL itself — the app's own session/login
// handles that once opened in a browser), unlike the API/cover URLs above
// which need a token to be fetched directly.
export function buildItemWebUrl(webUrl: string, itemId: string): string {
  return `${trimTrailingSlashes(webUrl)}/item/${itemId}`;
}

/**
 * Fetches a library item's cover image bytes for CID embedding. `imageUrl`
 * is expected to be one buildCoverUrl already produced (so the token is
 * already on it). Returns null instead of throwing on any failure
 * (including a timeout), so a caller embedding several items' images can
 * skip just this one.
 */
export async function fetchImage(
  imageUrl: string,
): Promise<{ data: Uint8Array; contentType: string } | null> {
  try {
    const response = await fetch(imageUrl, { signal: AbortSignal.timeout(IMAGE_REQUEST_TIMEOUT_MS) });
    if (!response.ok) return null;
    const contentType = response.headers.get("content-type") ?? "image/jpeg";
    const data = await readBytesCapped(response);
    return data ? { data, contentType } : null;
  } catch {
    return null;
  }
}

export async function getLibraryItems(
  baseUrl: string,
  token: string,
  libraryId: string,
  count: number,
  page = 0,
): Promise<AudiobookshelfLibraryItem[]> {
  const body = await callAudiobookshelf<LibraryItemsResponse>(
    baseUrl,
    `/api/libraries/${encodeURIComponent(libraryId)}/items`,
    token,
    { sort: "addedAt", desc: "1", limit: String(count), page: String(page) },
  );
  return body.results ?? [];
}

/** A downloaded podcast episode, as the "Newest Episodes" shelf gives it
 * (PodcastEpisode.toOldJSON in Audiobookshelf 2.39). Times are ms. */
export interface AudiobookshelfEpisode {
  id: string;
  title: string;
  subtitle?: string | null;
  description?: string | null;
  /** When the feed published it. */
  publishedAt?: number | null;
  /** When it was downloaded into the library. */
  addedAt: number;
  audioFile?: { duration?: number } | null;
}

/** A podcast with one of its new episodes, from the "Newest Episodes" shelf. */
export interface AudiobookshelfPodcastEpisodeEntity {
  id: string;
  media: { metadata: { title: string; author?: string | null; description?: string | null }; coverPath?: string | null };
  recentEpisode?: AudiobookshelfEpisode;
}

interface PersonalizedShelf {
  id: string;
  entities?: AudiobookshelfPodcastEpisodeEntity[];
}

/**
 * A podcast library's newest downloaded episodes, newest added first (#511).
 * Audiobookshelf has no paged list of episodes by date added: its own home
 * page "Newest Episodes" shelf is the one place, ordered by when each was
 * downloaded and limited to the last 60 days. `limit` sets the shelf's
 * size. Library items in a podcast library are shows, sorted by when the
 * show was added, so new episodes of an old show never come up there.
 */
export async function getNewestEpisodes(
  baseUrl: string,
  token: string,
  libraryId: string,
  limit: number,
): Promise<AudiobookshelfPodcastEpisodeEntity[]> {
  const shelves = await callAudiobookshelf<PersonalizedShelf[]>(
    baseUrl,
    `/api/libraries/${encodeURIComponent(libraryId)}/personalized`,
    token,
    { limit: String(limit) },
  );
  const shelf = Array.isArray(shelves) ? shelves.find((candidate) => candidate.id === "newest-episodes") : undefined;
  return shelf?.entities ?? [];
}

export interface AudiobookshelfUser {
  id: string;
  username: string;
  email?: string | null;
  isActive?: boolean;
}

// Needs a token belonging to an admin (or root) user.
export async function getUsers(baseUrl: string, token: string): Promise<AudiobookshelfUser[]> {
  const body = await callAudiobookshelf<{ users?: AudiobookshelfUser[] }>(baseUrl, "/api/users", token);
  return body.users ?? [];
}
