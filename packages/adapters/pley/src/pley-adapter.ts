import type {
  ConnectionTestResult,
  FetchedImage,
  FetchRecentItemsParams,
  MediaKind,
  NewItem,
  OutsideIds,
  SourceAdapter,
  SourceConnectionConfig,
  SourceLibrary,
  SourceUser,
} from "@latestarr/adapter-core";
import {
  albumReleaseDate,
  fillAlbumOverviews,
  MAX_RECENT_ITEMS,
  outsideIdsFrom,
  readNewest,
  SignInError,
  trimTrailingSlashes,
} from "@latestarr/adapter-core";
import {
  fetchImage,
  getChildren,
  getItem,
  getLibraries,
  getMe,
  getNewestItems,
  getServer,
  getUsers,
  imageUrl,
  type LibraryKind,
  type PleyItem,
  type PleyLibrary,
  type PleySession,
  signIn,
  signOut,
  verifyServer,
} from "./pley-client.js";

const KIND_OF_LIBRARY: Record<LibraryKind, MediaKind> = {
  movies: "movie",
  shows: "tv_episode",
  music: "album",
  audiobooks: "audiobook",
};

/** What's typed on the Sources page. The password and code are used once. */
function typedSignIn(credentials: Record<string, string>): { username: string; password: string; code?: string } {
  const username = credentials.username?.trim() ?? "";
  const password = credentials.password ?? "";
  if (!username || !password) throw new SignInError("Enter the username and password of a Pley account.");
  const code = credentials.code?.replace(/\s+/g, "");
  return { username, password, ...(code && { code }) };
}

function sessionOf(config: SourceConnectionConfig): PleySession {
  const { token, username, serverId, proofId, proofKey } = config.credentials;
  if (!token || !serverId) throw new Error("This Pley source isn't signed in. Edit it and sign in.");
  return { token, username: username ?? "", serverId, ...(proofId && proofKey && { proofId, proofKey }) };
}

/** The session, once the server at the address has proved it's the one
 *  signed in to. */
async function connect(config: SourceConnectionConfig): Promise<PleySession> {
  const session = sessionOf(config);
  await verifyServer(config.baseUrl, session);
  return session;
}

function webUrl(config: SourceConnectionConfig): string {
  return trimTrailingSlashes(config.publicUrl ?? config.baseUrl);
}

function itemLink(config: SourceConnectionConfig, id: number): string {
  return `${webUrl(config)}/item/${id}`;
}

function minutes(durationMs: number | undefined): number | undefined {
  return durationMs ? Math.round(durationMs / 60_000) : undefined;
}

function dateOf(value: string | undefined): Date | undefined {
  if (!value) return undefined;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? undefined : date;
}

function addedAt(item: PleyItem): Date {
  return new Date(item.added_at * 1000);
}

function padded(value: number | undefined): string {
  return String(value ?? 0).padStart(2, "0");
}

function toNewItem(config: SourceConnectionConfig, item: PleyItem, kind: MediaKind): NewItem {
  const id = String(item.id);
  return {
    id,
    externalId: id,
    kind,
    title: item.title,
    subtitle: kind === "album" ? item.parent_title : kind === "audiobook" ? item.authors?.join(", ") || undefined : undefined,
    overview: item.summary || undefined,
    addedAt: addedAt(item),
    releaseDate: kind === "album" ? albumReleaseDate(item.release_date) : dateOf(item.release_date),
    posterUrl: item.poster_url ? imageUrl(config.baseUrl, item.poster_url) : undefined,
    rating: item.rating ? { source: "pley", value: item.rating, scale: 10 } : undefined,
    runtimeMinutes: kind === "movie" ? minutes(item.duration_ms) : undefined,
    durationSeconds: kind === "audiobook" && item.duration_ms ? Math.round(item.duration_ms / 1000) : undefined,
    ...(kind === "album" && item.leaf_count ? { trackCount: item.leaf_count } : {}),
    externalUrl: itemLink(config, item.id),
    raw: item,
  };
}

// An episode's own title is just the episode's, so the show's name leads
// and "S02E05 - Title" goes under it, as for Plex and Jellyfin.
function episodeItem(config: SourceConnectionConfig, show: PleyItem, episode: PleyItem): NewItem {
  const id = String(episode.id);
  return {
    id,
    externalId: id,
    kind: "tv_episode",
    title: episode.grandparent_title ?? show.title,
    subtitle: `S${padded(episode.parent_index)}E${padded(episode.index)} - ${episode.title}`,
    overview: episode.summary || undefined,
    addedAt: addedAt(episode),
    releaseDate: dateOf(episode.release_date),
    // The show's poster: an episode's own picture is a video still.
    posterUrl: show.poster_url ? imageUrl(config.baseUrl, show.poster_url) : undefined,
    rating: episode.rating ? { source: "pley", value: episode.rating, scale: 10 } : undefined,
    runtimeMinutes: minutes(episode.duration_ms),
    externalUrl: itemLink(config, episode.id),
    ...(episode.parent_id !== undefined && {
      seasonId: String(episode.parent_id),
      seasonUrl: itemLink(config, episode.parent_id),
    }),
    seriesUrl: itemLink(config, show.id),
    raw: { ...episode, grandparent_id: episode.grandparent_id ?? show.id },
  };
}

/** Pages of a library's newest items back to `since`, as NewItems. */
async function newestOfLibrary(
  config: SourceConnectionConfig,
  token: string,
  library: PleyLibrary,
  kind: MediaKind,
  params: FetchRecentItemsParams,
): Promise<NewItem[]> {
  const items = await readNewest({
    fetchPage: (offset, limit) =>
      getNewestItems(config.baseUrl, token, library.id, { offset, limit, albums: kind === "album", summaries: true }),
    addedAt,
    key: (item) => String(item.id),
    since: params.since,
    limit: params.limit,
    onCapReached: params.onCapReached,
  });
  return items.filter((item) => addedAt(item) >= params.since).map((item) => toNewItem(config, item, kind));
}

/** Shows read per request, when looking for new episodes. */
const SHOW_PAGE_SIZE = 25;
/** The most shows whose episodes one fetch reads. */
const MAX_SHOWS = 200;

/**
 * A TV library's new episodes. Pley sorts shows by their newest episode,
 * but a show's own added_at is when the show was, so each show's episodes
 * are read in turn, and the walk stops at the first show whose newest
 * episode is older than the window: every show after it is older still.
 */
async function newEpisodesOfLibrary(
  config: SourceConnectionConfig,
  token: string,
  library: PleyLibrary,
  params: FetchRecentItemsParams,
  shows: Map<number, PleyItem>,
): Promise<NewItem[]> {
  const max = params.limit ?? MAX_RECENT_ITEMS;
  const results: NewItem[] = [];
  let walked = 0;
  for (let offset = 0; walked < MAX_SHOWS; offset += SHOW_PAGE_SIZE) {
    const page = await getNewestItems(config.baseUrl, token, library.id, { offset, limit: SHOW_PAGE_SIZE });
    for (const show of page) {
      if (walked >= MAX_SHOWS) break;
      walked++;
      const seasons = await getChildren(config.baseUrl, token, show.id);
      const episodes = (await Promise.all(seasons.map((season) => getChildren(config.baseUrl, token, season.id)))).flat();
      if (episodes.length === 0) continue;
      const newest = Math.max(...episodes.map((episode) => episode.added_at));
      if (newest * 1000 < params.since.getTime()) return results;
      shows.set(show.id, show);
      const fresh = episodes
        .filter((episode) => episode.kind === "episode" && addedAt(episode) >= params.since)
        .sort((a, b) => b.added_at - a.added_at);
      for (const episode of fresh) {
        if (results.length >= max) {
          if (params.limit === undefined) params.onCapReached?.();
          return results;
        }
        results.push(episodeItem(config, show, episode));
      }
    }
    if (page.length < SHOW_PAGE_SIZE) return results;
  }
  if (params.limit === undefined) params.onCapReached?.();
  return results;
}

// As for Plex and Jellyfin: a few dozen shows at most.
const MAX_SHOW_LOOKUPS = 150;

/** The outside IDs of these shows (#392). Best-effort. */
async function showOutsideIds(baseUrl: string, token: string, showIds: number[]): Promise<Map<number, OutsideIds>> {
  const found = new Map<number, OutsideIds>();
  for (const id of showIds.slice(0, MAX_SHOW_LOOKUPS)) {
    const show = await getItem(baseUrl, token, id).catch(() => undefined);
    const ids = show ? outsideIdsFrom({ imdb: show.imdb_id ?? undefined, tmdb: show.tmdb_id ?? undefined }) : undefined;
    if (ids) found.set(id, ids);
  }
  return found;
}

export const pleyAdapter: SourceAdapter = {
  kind: "pley",
  capabilities: {
    supportsMediaKinds: ["movie", "tv_episode", "audiobook", "album"],
    supportsLibraryChoice: true,
    supportsIncrementalSync: false,
  },

  async prepareCredentials(config: SourceConnectionConfig): Promise<Record<string, string>> {
    const session = await signIn(config.baseUrl, typedSignIn(config.credentials));
    return {
      token: session.token,
      username: session.username,
      serverId: session.serverId,
      ...(session.proofId && session.proofKey && { proofId: session.proofId, proofKey: session.proofKey }),
    };
  },

  async releaseCredentials(config: SourceConnectionConfig): Promise<void> {
    try {
      await signOut(config.baseUrl, (await connect(config)).token);
    } catch {
      // Out of reach, or not the same server any more: the session ends on
      // its own after 90 days unused.
    }
  },

  async testConnection(config: SourceConnectionConfig): Promise<ConnectionTestResult> {
    try {
      const session = await connect(config);
      const [server, me] = await Promise.all([getServer(config.baseUrl), getMe(config.baseUrl, session.token)]);
      return {
        ok: true,
        message: `Signed in as ${me.username}`,
        serverInfo: { name: server.name, ...(server.version && { version: server.version }) },
      };
    } catch (err) {
      return { ok: false, message: err instanceof Error ? err.message : "Unknown error" };
    }
  },

  async getServerId(config: SourceConnectionConfig): Promise<string | undefined> {
    return sessionOf(config).serverId;
  },

  async listLibraries(config: SourceConnectionConfig): Promise<SourceLibrary[]> {
    const { token } = await connect(config);
    const libraries = await getLibraries(config.baseUrl, token);
    return libraries
      .filter((library) => library.kind in KIND_OF_LIBRARY)
      .map((library) => ({ id: String(library.id), name: library.name, kind: KIND_OF_LIBRARY[library.kind] }));
  },

  // Pley accounts have no email address, so each needs one typed in when
  // importing. Household profiles without a password (a child's) are left
  // in: whoever imports picks who to add.
  async listUsers(config: SourceConnectionConfig): Promise<SourceUser[]> {
    const { token } = await connect(config);
    const users = await getUsers(config.baseUrl, token);
    return users.filter((user) => !user.disabled).map((user) => ({ externalId: String(user.id), username: user.username }));
  },

  async fetchRecentItems(config: SourceConnectionConfig, params: FetchRecentItemsParams): Promise<NewItem[]> {
    const { token } = await connect(config);
    const wanted = params.mediaKinds ? new Set(params.mediaKinds) : undefined;
    const chosen = params.libraryIds && params.libraryIds.length > 0 ? new Set(params.libraryIds) : undefined;
    const libraries = (await getLibraries(config.baseUrl, token)).filter((library) => {
      const kind = KIND_OF_LIBRARY[library.kind];
      return kind && (!wanted || wanted.has(kind)) && (!chosen || chosen.has(String(library.id)));
    });

    const results: NewItem[] = [];
    const shows = new Map<number, PleyItem>();
    for (const library of libraries) {
      const kind = KIND_OF_LIBRARY[library.kind];
      const items =
        kind === "tv_episode"
          ? await newEpisodesOfLibrary(config, token, library, params, shows)
          : await newestOfLibrary(config, token, library, kind, params);
      results.push(...items);
    }

    // A show's IDs match an episode more reliably than its own (#392):
    // looked up only for a newsletter that lists items once across
    // servers. Movies' IDs aren't: Pley gives them only in a movie's
    // details, and asking for those starts it reading the video ahead.
    if (params.outsideIds && shows.size > 0) {
      const ids = await showOutsideIds(config.baseUrl, token, [...shows.keys()]);
      for (const item of results) {
        const raw = item.raw as PleyItem;
        const show = item.kind === "tv_episode" && raw.grandparent_id !== undefined ? ids.get(raw.grandparent_id) : undefined;
        if (show) item.show = { outsideIds: show, season: raw.parent_index, episode: raw.index };
      }
    }

    // Newest first across libraries, so a section showing the first few
    // doesn't favour the first library read.
    if (libraries.length > 1) results.sort((a, b) => b.addedAt.getTime() - a.addedAt.getTime());
    // An album with no description of its own gets its artist's (#476).
    await fillAlbumOverviews(
      results,
      (item) => {
        const artist = (item.raw as PleyItem).parent_id;
        return artist === undefined ? undefined : String(artist);
      },
      async (artistId) => (await getItem(config.baseUrl, token, Number(artistId))).summary || undefined,
    );
    return results;
  },

  async fetchImageBytes(config: SourceConnectionConfig, item: NewItem): Promise<FetchedImage | null> {
    if (!item.posterUrl) return null;
    let session: PleySession;
    try {
      session = await connect(config);
    } catch {
      return null;
    }
    return fetchImage(config.baseUrl, session.token, item.posterUrl);
  },
};
