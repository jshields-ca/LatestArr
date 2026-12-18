import type {
  ConnectionTestResult,
  FetchedImage,
  FetchRecentItemsParams,
  MediaKind,
  NewItem,
  SourceAdapter,
  SourceConnectionConfig,
  SourceLibrary,
  SourceUser,
} from "@latestarr/adapter-core";
import {
  buildPlexWebDeepLink,
  fillAlbumOverviews,
  outsideIdsFrom,
  plexWebAppUrl,
  readNewest,
  releaseDateOf,
  type OutsideIds,
} from "@latestarr/adapter-core";
import {
  buildImageUrl,
  fetchImage,
  getAccounts,
  getItemSummary,
  getItemsWithGuids,
  getLibraries,
  getRecentlyAdded,
  getServerIdentity,
  type PlexMetadataItem,
} from "./plex-client.js";


function mapMediaType(type: string): MediaKind | null {
  switch (type) {
    case "movie":
      return "movie";
    case "episode":
      return "tv_episode";
    case "season":
      return "tv_season";
    case "album":
      return "album";
    default:
      // The feed can also hold show/artist/track/photo entries we don't
      // model; skip rather than mis-map them. Music arrives as albums: a
      // new album, single or EP is one entry. Tracks added later to an
      // album already there don't bring it back up the list (#354).
      return null;
  }
}

function mapLibraryType(sectionType: string): MediaKind {
  if (sectionType === "artist") return "album";
  return sectionType === "show" ? "tv_episode" : "movie";
}

// The kinds each library type's recently-added list holds.
const LIBRARY_KINDS: Record<string, MediaKind[]> = {
  movie: ["movie"],
  show: ["tv_episode", "tv_season"],
  artist: ["album"],
};

// The libraries to read: every one holding a kind the newsletter wants,
// or of those only the ones it chose (#483). Each library's own list,
// never the server-wide one, which folds a new episode into its season and dates that season by
// when it first arrived, so a new episode of a season already there looked
// old and was left out (#466).
async function librariesToRead(
  baseUrl: string,
  token: string,
  mediaKinds: MediaKind[] | undefined,
  chosen: string[] | undefined,
): Promise<string[]> {
  const libraries = await getLibraries(baseUrl, token);
  return libraries
    .filter((library) => {
      const kinds = LIBRARY_KINDS[library.type];
      if (chosen && !chosen.includes(library.key)) return false;
      return kinds !== undefined && (!mediaKinds || kinds.some((kind) => mediaKinds.includes(kind)));
    })
    .map((library) => library.key);
}

// A `tv_episode` item's own `title` is just the episode's name (e.g.
// "Winter Is Coming") — rendered as the prominent title on its own, that
// reads as if the *episode* were the show, with no indication which series
// it belongs to. The series name (`grandparentTitle`) belongs in the
// primary title instead, with the SxxExx/episode-name detail demoted to
// the subtitle.
function buildEpisodeTitle(item: PlexMetadataItem): string {
  return item.grandparentTitle ?? item.title;
}

function buildEpisodeSubtitle(item: PlexMetadataItem): string | undefined {
  if (!item.grandparentTitle) return undefined;
  const season = String(item.parentIndex ?? 0).padStart(2, "0");
  const episode = String(item.index ?? 0).padStart(2, "0");
  return `S${season}E${episode} - ${item.title}`;
}

// A `tv_season` item's own `title` is just the season's name (e.g.
// "Season 1") with no indication which show it belongs to — same problem
// as the bare episode title above. `parentTitle` is the direct-parent show
// name here (one level up from a season, unlike `grandparentTitle`, which
// is two levels up and only populated for episodes).
function buildSeasonTitle(item: PlexMetadataItem): string {
  return item.parentTitle ?? item.title;
}

function buildSeasonSubtitle(item: PlexMetadataItem): string | undefined {
  if (!item.parentTitle) return undefined;
  return item.title;
}

// The address a recipient's browser should actually open — publicUrl when
// the source connection has one configured (e.g. this Plex server's own
// baseUrl is a Tailscale/LAN address), falling back to baseUrl otherwise,
// which matches today's behavior for a fully-public single-Plex setup.
function resolveWebUrl(config: SourceConnectionConfig): string {
  return config.publicUrl ?? config.baseUrl;
}

// Builds the per-item deep link once the server's machineIdentifier is
// known; falls back to a plain library-root link (still using publicUrl
// when set) when it couldn't be fetched — better than no link at all, and
// exactly what a template's {{#if externalUrl}} was already prepared to
// handle for a source with no per-item linking at all.
function buildExternalUrl(
  webUrl: string,
  machineIdentifier: string | undefined,
  ratingKey: string,
): string {
  if (machineIdentifier) return buildPlexWebDeepLink(webUrl, machineIdentifier, ratingKey);
  return plexWebAppUrl(webUrl);
}

// Episodes use the series poster, so every image is the same portrait
// shape rather than some being wide video stills.
function posterPath(kind: MediaKind, item: PlexMetadataItem): string | undefined {
  return (kind === "tv_episode" && item.grandparentThumb) || item.thumb;
}

// At most this many shows are looked up per read, 50 to a request: a long
// lookback (the "something random" fallback reads everything) shouldn't
// turn into hundreds of requests. Episodes of shows past it still match on
// their own IDs.
const MAX_SHOW_LOOKUPS = 150;
const SHOWS_PER_REQUEST = 50;

/**
 * The outside IDs of the shows these episodes and seasons belong to
 * (#392), by the show's rating key. Best-effort: a failed lookup leaves
 * those items to match on their own IDs.
 */
async function showOutsideIds(baseUrl: string, token: string, items: PlexMetadataItem[]): Promise<Map<string, OutsideIds>> {
  const keys = [
    ...new Set(
      items.flatMap((item) => {
        const key = item.type === "episode" ? item.grandparentRatingKey : item.type === "season" ? item.parentRatingKey : undefined;
        return key ? [key] : [];
      }),
    ),
  ].slice(0, MAX_SHOW_LOOKUPS);
  const found = new Map<string, OutsideIds>();
  for (let i = 0; i < keys.length; i += SHOWS_PER_REQUEST) {
    const shows = await getItemsWithGuids(baseUrl, token, keys.slice(i, i + SHOWS_PER_REQUEST)).catch(() => []);
    for (const show of shows) {
      const ids = outsideIdsFrom(show.Guid);
      if (ids) found.set(show.ratingKey, ids);
    }
  }
  return found;
}

function showOf(kind: MediaKind, item: PlexMetadataItem, shows: Map<string, OutsideIds>): NewItem["show"] {
  const key = kind === "tv_episode" ? item.grandparentRatingKey : kind === "tv_season" ? item.parentRatingKey : undefined;
  const ids = key ? shows.get(key) : undefined;
  if (!ids) return undefined;
  return kind === "tv_episode" ? { outsideIds: ids, season: item.parentIndex, episode: item.index } : { outsideIds: ids, season: item.index };
}

export const plexAdapter: SourceAdapter = {
  kind: "plex",
  capabilities: {
    supportsMediaKinds: ["movie", "tv_episode", "tv_season", "album"],
    // Music came later (#354), so it's off until a newsletter turns it on.
    defaultMediaKinds: ["movie", "tv_episode", "tv_season"],
    supportsLibraryChoice: true,
    supportsIncrementalSync: false,
  },

  async testConnection(config: SourceConnectionConfig): Promise<ConnectionTestResult> {
    try {
      await getLibraries(config.baseUrl, config.credentials.token ?? "");
      return { ok: true };
    } catch (err) {
      return { ok: false, message: err instanceof Error ? err.message : "Unknown error" };
    }
  },

  // The server's machine identifier. A Tautulli watching this server
  // reports the same one, which is how the two are known to overlap.
  async getServerId(config: SourceConnectionConfig): Promise<string | undefined> {
    const machineIdentifier = await getServerIdentity(config.baseUrl, config.credentials.token ?? "");
    return machineIdentifier ? `plex:${machineIdentifier}` : undefined;
  },

  async listLibraries(config: SourceConnectionConfig): Promise<SourceLibrary[]> {
    const libraries = await getLibraries(config.baseUrl, config.credentials.token ?? "");
    // Only libraries it reads: photos and the like never reach a newsletter.
    return libraries.filter((library) => LIBRARY_KINDS[library.type]).map((library) => ({
      id: library.key,
      name: library.title,
      kind: mapLibraryType(library.type),
    }));
  },

  // The local server's /accounts listing gives usernames for everyone
  // who's ever authenticated (owner plus every shared/managed user), but
  // not their plex.tv email — that's only visible via plex.tv's own
  // account API, which needs a plex.tv-linked token this adapter (server-
  // token only) doesn't have. So every entry here comes back with no
  // email; a caller offering these as recipient-import candidates needs
  // to handle that (see SourceUser's own doc comment). id 0 is the
  // server's own implicit "local" account, not a real person.
  async listUsers(config: SourceConnectionConfig): Promise<SourceUser[]> {
    const accounts = await getAccounts(config.baseUrl, config.credentials.token ?? "");
    return accounts
      .filter((account) => account.id !== 0)
      .map((account) => ({ externalId: String(account.id), username: account.name }));
  },

  async fetchRecentItems(
    config: SourceConnectionConfig,
    params: FetchRecentItemsParams,
  ): Promise<NewItem[]> {
    const token = config.credentials.token ?? "";

    // Fetched once per call (not per section/item) and best-effort — an
    // identity lookup failing (e.g. an older Plex server, or a transient
    // network hiccup) shouldn't fail the whole fetch, just mean every
    // item's externalUrl falls back to a plain library link instead of a
    // real per-item deep link.
    const webUrl = resolveWebUrl(config);
    const machineIdentifier = await getServerIdentity(config.baseUrl, token).catch(() => undefined);

    // One library at a time, merged below — same shape as the Tautulli
    // adapter's equivalent loop. With none chosen, every library that has
    // something wanted (see librariesToRead for why not the server-wide list).
    const sectionKeys = await librariesToRead(
      config.baseUrl,
      token,
      params.mediaKinds,
      params.libraryIds && params.libraryIds.length > 0 ? params.libraryIds : undefined,
    );

    const results: NewItem[] = [];
    for (const sectionKey of sectionKeys) {
      // Newest first, page by page, back to the start of the lookback window.
      const items = await readNewest({
        fetchPage: (offset, size) => getRecentlyAdded(config.baseUrl, token, size, sectionKey, offset),
        addedAt: (item) => new Date(item.addedAt * 1000),
        key: (item) => item.ratingKey,
        since: params.since,
        limit: params.limit,
        onCapReached: params.onCapReached,
      });
      for (const item of items) {
        const kind = mapMediaType(item.type);
        if (!kind) continue;
        if (params.mediaKinds && !params.mediaKinds.includes(kind)) continue;

        const addedAt = new Date(item.addedAt * 1000);
        const poster = posterPath(kind, item);
        // recentlyAdded has no server-side "since" filter — it's sorted by
        // most-recently-added, so we page in `count` items and cut here.
        if (addedAt < params.since) continue;

        results.push({
          id: item.ratingKey,
          externalId: item.ratingKey,
          kind,
          title:
            kind === "tv_episode"
              ? buildEpisodeTitle(item)
              : kind === "tv_season"
                ? buildSeasonTitle(item)
                : item.title,
          subtitle:
            kind === "tv_episode"
              ? buildEpisodeSubtitle(item)
              : kind === "tv_season"
                ? buildSeasonSubtitle(item)
                : kind === "album"
                  ? item.parentTitle
                  : undefined,
          overview: item.summary || undefined,
          addedAt,
          releaseDate: releaseDateOf(kind, item.originallyAvailableAt),
          posterUrl: poster ? buildImageUrl(config.baseUrl, token, poster) : undefined,
          ...(kind === "album" && item.leafCount ? { trackCount: item.leafCount } : {}),
          externalUrl: buildExternalUrl(webUrl, machineIdentifier, item.ratingKey),
          ...(kind === "tv_episode" && item.parentRatingKey ? { seasonId: item.parentRatingKey } : {}),
          ...(kind === "tv_episode" && machineIdentifier && {
            seasonUrl: item.parentRatingKey ? buildPlexWebDeepLink(webUrl, machineIdentifier, item.parentRatingKey) : undefined,
            seriesUrl: item.grandparentRatingKey
              ? buildPlexWebDeepLink(webUrl, machineIdentifier, item.grandparentRatingKey)
              : undefined,
          }),
          ...(outsideIdsFrom(item.Guid) && { outsideIds: outsideIdsFrom(item.Guid) }),
          raw: item,
        });
      }
    }

    // A show's IDs match an episode more reliably than its own (#392), but
    // only the show carries them: looked up only for a newsletter that
    // lists items once across servers.
    if (params.outsideIds) {
      const shows = await showOutsideIds(
        config.baseUrl,
        token,
        results.map((item) => item.raw as PlexMetadataItem),
      );
      for (const item of results) {
        const show = showOf(item.kind, item.raw as PlexMetadataItem, shows);
        if (show) item.show = show;
      }
    }

    // Newest first across libraries, as the server-wide list was: a section
    // showing the first few would otherwise favour the first library read.
    if (sectionKeys.length > 1) results.sort((a, b) => b.addedAt.getTime() - a.addedAt.getTime());
    // An album with no description of its own gets its artist's bio (#476).
    await fillAlbumOverviews(
      results,
      (item) => (item.raw as PlexMetadataItem).parentRatingKey,
      (artistKey) => getItemSummary(config.baseUrl, token, artistKey),
    );
    return results;
  },

  // config is unused here — posterUrl (built above with buildImageUrl) is
  // already an absolute, token-bearing URL, so no extra auth is needed at
  // fetch time. It's still part of the signature to satisfy SourceAdapter
  // and to mirror the other adapters, some of which do need it.
  async fetchImageBytes(_config: SourceConnectionConfig, item: NewItem): Promise<FetchedImage | null> {
    if (!item.posterUrl) return null;
    return fetchImage(item.posterUrl);
  },
};
