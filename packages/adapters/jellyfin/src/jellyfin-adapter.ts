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
import { outsideIdsFrom, readNewest, trimTrailingSlashes, type OutsideIds } from "@latestarr/adapter-core";
import {
  type BaseItem,
  buildImageUrl,
  fetchImage,
  getItemsWithProviderIds,
  getMediaFolders,
  getRecentItems,
  getServerInfo,
  getUsers,
  RECENT_ITEM_TYPES,
  type ServerFlavor,
} from "./jellyfin-client.js";

const TICKS_PER_SECOND = 10_000_000;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const ITEM_KIND: Record<string, MediaKind> = {
  Movie: "movie",
  Episode: "tv_episode",
  Book: "book",
  AudioBook: "audiobook",
};

const ITEM_TYPES_FOR_KIND: Partial<Record<MediaKind, string>> = Object.fromEntries(
  Object.entries(ITEM_KIND).map(([type, kind]) => [kind, type]),
);

// A library of mixed content has no CollectionType; "movie" is only a
// label for the library picker, never a filter on what's fetched from it.
function libraryKind(collectionType: string | undefined): MediaKind {
  switch (collectionType) {
    case "tvshows":
      return "tv_episode";
    case "books":
      return "book";
    default:
      return "movie";
  }
}

// An episode's own Name is just the episode title, so the series name
// leads and the SxxExx detail moves to the subtitle, as in the Plex adapter.
function episodeSubtitle(item: BaseItem): string | undefined {
  if (!item.SeriesName) return undefined;
  const season = String(item.ParentIndexNumber ?? 0).padStart(2, "0");
  const episode = String(item.IndexNumber ?? 0).padStart(2, "0");
  return `S${season}E${episode} - ${item.Name}`;
}

function author(item: BaseItem): string | undefined {
  return item.People?.find((person) => person.Type === "Author")?.Name ?? item.AlbumArtist;
}

// Episodes use their series' poster: an episode's own image is a video
// still, which looks out of place beside movie posters.
function posterUrl(baseUrl: string, item: BaseItem): string | undefined {
  if (item.Type === "Episode" && item.SeriesId && item.SeriesPrimaryImageTag) {
    return buildImageUrl(baseUrl, item.SeriesId, item.SeriesPrimaryImageTag);
  }
  if (item.ImageTags?.Primary) return buildImageUrl(baseUrl, item.Id, item.ImageTags.Primary);
  return undefined;
}

function itemLink(flavor: ServerFlavor, webUrl: string, item: BaseItem, serverId: string | undefined): string {
  const base = trimTrailingSlashes(webUrl);
  const id = encodeURIComponent(item.Id);
  const server = serverId ? `&serverId=${encodeURIComponent(serverId)}` : "";
  return flavor === "jellyfin"
    ? `${base}/web/#/details?id=${id}${server}`
    : `${base}/web/index.html#!/item?id=${id}${server}`;
}

function toNewItem(
  flavor: ServerFlavor,
  config: SourceConnectionConfig,
  item: BaseItem,
  kind: MediaKind,
  addedAt: Date,
  serverId: string | undefined,
): NewItem {
  const seconds = item.RunTimeTicks ? Math.round(item.RunTimeTicks / TICKS_PER_SECOND) : undefined;
  const isEpisode = kind === "tv_episode";
  return {
    id: item.Id,
    externalId: item.Id,
    kind,
    title: isEpisode ? (item.SeriesName ?? item.Name) : item.Name,
    subtitle: isEpisode ? episodeSubtitle(item) : kind === "book" || kind === "audiobook" ? author(item) : undefined,
    overview: item.Overview || undefined,
    addedAt,
    releaseDate: item.PremiereDate ? new Date(item.PremiereDate) : undefined,
    posterUrl: posterUrl(config.baseUrl, item),
    genres: item.Genres?.length ? item.Genres : undefined,
    rating: item.CommunityRating ? { source: flavor, value: item.CommunityRating, scale: 10 } : undefined,
    runtimeMinutes: seconds && (kind === "movie" || isEpisode) ? Math.round(seconds / 60) : undefined,
    durationSeconds: seconds && kind === "audiobook" ? seconds : undefined,
    externalUrl: itemLink(flavor, config.publicUrl ?? config.baseUrl, item, item.ServerId ?? serverId),
    ...(outsideIdsFrom(item.ProviderIds) && { outsideIds: outsideIdsFrom(item.ProviderIds) }),
    raw: item,
  };
}

// As in the Plex adapter: a few requests at most, 50 shows to each.
const MAX_SHOW_LOOKUPS = 150;
const SHOWS_PER_REQUEST = 50;

/** The outside IDs of these episodes' shows, by series id. Best-effort. */
async function showOutsideIds(
  flavor: ServerFlavor,
  baseUrl: string,
  apiKey: string,
  items: BaseItem[],
): Promise<Map<string, OutsideIds>> {
  const ids = [...new Set(items.flatMap((item) => (item.Type === "Episode" && item.SeriesId ? [item.SeriesId] : [])))].slice(
    0,
    MAX_SHOW_LOOKUPS,
  );
  const found = new Map<string, OutsideIds>();
  for (let i = 0; i < ids.length; i += SHOWS_PER_REQUEST) {
    const shows = await getItemsWithProviderIds(flavor, baseUrl, apiKey, ids.slice(i, i + SHOWS_PER_REQUEST)).catch(() => []);
    for (const show of shows) {
      const outside = outsideIdsFrom(show.ProviderIds);
      if (outside) found.set(show.Id, outside);
    }
  }
  return found;
}

function createAdapter(flavor: ServerFlavor): SourceAdapter {
  const apiKeyOf = (config: SourceConnectionConfig) => config.credentials.apiKey ?? "";

  return {
    kind: flavor,
    capabilities: {
      supportsMediaKinds: ["movie", "tv_episode", "book", "audiobook"],
      supportsLibraryChoice: true,
      supportsIncrementalSync: false,
    },

    async testConnection(config: SourceConnectionConfig): Promise<ConnectionTestResult> {
      try {
        const info = await getServerInfo(flavor, config.baseUrl, apiKeyOf(config));
        return { ok: true, serverInfo: { name: info.ServerName, version: info.Version } };
      } catch (err) {
        return { ok: false, message: err instanceof Error ? err.message : "Unknown error" };
      }
    },

    async listLibraries(config: SourceConnectionConfig): Promise<SourceLibrary[]> {
      const folders = await getMediaFolders(flavor, config.baseUrl, apiKeyOf(config));
      return folders
        .filter((folder) => folder.CollectionType !== "music" && folder.CollectionType !== "playlists")
        .map((folder) => ({ id: folder.Id, name: folder.Name, kind: libraryKind(folder.CollectionType) }));
    },

    // Jellyfin accounts have no email address, so those need one typed in
    // when importing. An Emby user linked to Emby Connect often signs in
    // with an email, which is used when it looks like one.
    async listUsers(config: SourceConnectionConfig): Promise<SourceUser[]> {
      const users = await getUsers(flavor, config.baseUrl, apiKeyOf(config));
      return users
        .filter((user) => !user.Policy?.IsDisabled)
        .map((user) => {
          const connect = user.ConnectUserName?.trim();
          const email = flavor === "emby" && connect && EMAIL_PATTERN.test(connect) ? connect : undefined;
          return { externalId: user.Id, username: user.Name, ...(email && { email }) };
        });
    },

    async fetchRecentItems(config: SourceConnectionConfig, params: FetchRecentItemsParams): Promise<NewItem[]> {
      const apiKey = apiKeyOf(config);
      const itemTypes = params.mediaKinds
        ? params.mediaKinds.map((kind) => ITEM_TYPES_FOR_KIND[kind]).filter((type): type is string => Boolean(type))
        : RECENT_ITEM_TYPES;
      if (itemTypes.length === 0) return [];

      // Item links need the server's id. Most responses carry it on each
      // item; this covers any that don't, and is best-effort.
      const serverId = await getServerInfo(flavor, config.baseUrl, apiKey)
        .then((info) => info.Id)
        .catch(() => undefined);

      const parentIds = params.libraryIds && params.libraryIds.length > 0 ? params.libraryIds : [undefined];
      const results: NewItem[] = [];
      const seen = new Set<string>();
      for (const parentId of parentIds) {
        // Newest first, page by page, back to the start of the lookback window.
        const items = await readNewest({
          fetchPage: (offset, size) =>
            getRecentItems(flavor, config.baseUrl, apiKey, { limit: size, startIndex: offset, parentId, itemTypes }),
          addedAt: (item) => (item.DateCreated ? new Date(item.DateCreated) : undefined),
          key: (item) => item.Id,
          since: params.since,
          limit: params.limit,
          onCapReached: params.onCapReached,
        });
        for (const item of items) {
          const kind = ITEM_KIND[item.Type];
          if (!kind || !item.DateCreated || seen.has(item.Id)) continue;
          const addedAt = new Date(item.DateCreated);
          if (Number.isNaN(addedAt.getTime()) || addedAt < params.since) continue;
          seen.add(item.Id);
          results.push(toNewItem(flavor, config, item, kind, addedAt, serverId));
        }
      }
      // A show's IDs match an episode more reliably than its own (#392):
      // looked up only for a newsletter that lists items once across servers.
      if (params.outsideIds) {
        const shows = await showOutsideIds(flavor, config.baseUrl, apiKey, results.map((item) => item.raw as BaseItem));
        for (const item of results) {
          const raw = item.raw as BaseItem;
          const show = raw.SeriesId ? shows.get(raw.SeriesId) : undefined;
          if (show) item.show = { outsideIds: show, season: raw.ParentIndexNumber, episode: raw.IndexNumber };
        }
      }
      return results;
    },

    async fetchImageBytes(config: SourceConnectionConfig, item: NewItem): Promise<FetchedImage | null> {
      if (!item.posterUrl) return null;
      return fetchImage(flavor, apiKeyOf(config), item.posterUrl);
    },
  };
}

export const jellyfinAdapter = createAdapter("jellyfin");
export const embyAdapter = createAdapter("emby");
