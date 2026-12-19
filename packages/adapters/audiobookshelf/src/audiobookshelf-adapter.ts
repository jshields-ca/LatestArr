import type {
  ConnectionTestResult,
  FetchedImage,
  FetchRecentItemsParams,
  NewItem,
  SourceAdapter,
  SourceConnectionConfig,
  SourceLibrary,
  SourceUser,
} from "@latestarr/adapter-core";
import { MAX_RECENT_ITEMS, outsideIdsFrom, readNewest } from "@latestarr/adapter-core";
import {
  buildCoverUrl,
  buildItemWebUrl,
  fetchImage,
  getLibraries,
  getLibraryItems,
  getNewestEpisodes,
  getUsers,
  type AudiobookshelfLibraryItem,
  type AudiobookshelfPodcastEpisodeEntity,
} from "./audiobookshelf-client.js";

// A book library's items are audiobooks. A podcast library's are shows, so
// its new episodes are read separately (#511), as podcast_episode.
function mapItem(item: AudiobookshelfLibraryItem, baseUrl: string, token: string, webUrl: string): NewItem {
  const metadata = item.media.metadata;
  const outsideIds = outsideIdsFrom({ isbn: metadata.isbn ?? undefined, asin: metadata.asin ?? undefined });
  return {
    id: item.id,
    externalId: item.id,
    kind: "audiobook",
    contentLabel: "Audiobook",
    title: metadata.title,
    subtitle: metadata.authorName,
    overview: metadata.description,
    addedAt: new Date(item.addedAt),
    releaseDate: metadata.publishedYear ? new Date(metadata.publishedYear) : undefined,
    posterUrl: item.media.coverPath ? buildCoverUrl(baseUrl, token, item.id) : undefined,
    externalUrl: buildItemWebUrl(webUrl, item.id),
    ...(outsideIds && { outsideIds }),
    raw: item,
  };
}

// One new episode, under its podcast's name and cover, so a design can fold
// a show's episodes into one row. Audiobookshelf has no page per episode,
// so it links to the podcast's page.
function mapEpisode(
  entity: AudiobookshelfPodcastEpisodeEntity,
  baseUrl: string,
  token: string,
  webUrl: string,
): NewItem | undefined {
  const episode = entity.recentEpisode;
  if (!episode?.id || !episode.addedAt) return undefined;
  const podcast = entity.media.metadata;
  const showUrl = buildItemWebUrl(webUrl, entity.id);
  return {
    id: episode.id,
    externalId: episode.id,
    kind: "podcast_episode",
    title: podcast.title,
    subtitle: episode.title,
    overview: episode.description || episode.subtitle || undefined,
    addedAt: new Date(episode.addedAt),
    releaseDate: episode.publishedAt ? new Date(episode.publishedAt) : undefined,
    durationSeconds: episode.audioFile?.duration ? Math.round(episode.audioFile.duration) : undefined,
    posterUrl: entity.media.coverPath ? buildCoverUrl(baseUrl, token, entity.id) : undefined,
    externalUrl: showUrl,
    seriesUrl: showUrl,
    raw: entity,
  };
}

export const audiobookshelfAdapter: SourceAdapter = {
  kind: "audiobookshelf",
  capabilities: {
    supportsMediaKinds: ["audiobook", "podcast_episode"],
    // Podcasts used to come in as audiobooks (shows, never new episodes).
    // Their own section stays off until a newsletter turns it on (#511).
    defaultMediaKinds: ["audiobook"],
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

  async listLibraries(config: SourceConnectionConfig): Promise<SourceLibrary[]> {
    const libraries = await getLibraries(config.baseUrl, config.credentials.token ?? "");
    return libraries.map((library) => ({
      id: library.id,
      name: library.name,
      kind: library.mediaType === "podcast" ? "podcast_episode" : "audiobook",
    }));
  },

  async fetchRecentItems(
    config: SourceConnectionConfig,
    params: FetchRecentItemsParams,
  ): Promise<NewItem[]> {
    const wantsAudiobooks = !params.mediaKinds || params.mediaKinds.includes("audiobook");
    const wantsPodcasts = !params.mediaKinds || params.mediaKinds.includes("podcast_episode");
    if (!wantsAudiobooks && !wantsPodcasts) {
      return [];
    }

    const token = config.credentials.token ?? "";

    // Unlike Tautulli/Plex/BookLore, Audiobookshelf has no global
    // cross-library "recent items" endpoint: items are only queryable
    // per library. The list says which libraries are books and which are
    // podcasts; with libraryIds, only those are read (a removed one is
    // skipped).
    const chosen = params.libraryIds && params.libraryIds.length > 0 ? new Set(params.libraryIds) : undefined;
    const libraries = (await getLibraries(config.baseUrl, token)).filter((library) => !chosen || chosen.has(library.id));

    const webUrl = config.publicUrl ?? config.baseUrl;

    const results: NewItem[] = [];
    for (const library of libraries) {
      if (library.mediaType === "podcast") {
        if (!wantsPodcasts) continue;
        const max = params.limit ?? MAX_RECENT_ITEMS;
        const entities = await getNewestEpisodes(config.baseUrl, token, library.id, max);
        if (entities.length >= max && params.limit === undefined) params.onCapReached?.();
        for (const entity of entities) {
          const episode = mapEpisode(entity, config.baseUrl, token, webUrl);
          if (episode && episode.addedAt >= params.since) results.push(episode);
        }
        continue;
      }
      if (!wantsAudiobooks) continue;
      // Newest first, page by page, back to the start of the lookback window.
      const items = await readNewest({
        fetchPage: (offset, size) => getLibraryItems(config.baseUrl, token, library.id, size, offset / size),
        addedAt: (item) => mapItem(item, config.baseUrl, token, webUrl).addedAt,
        key: (item) => item.id,
        since: params.since,
        limit: params.limit,
        onCapReached: params.onCapReached,
      });
      for (const item of items) {
        const mapped = mapItem(item, config.baseUrl, token, webUrl);
        if (mapped.addedAt >= params.since) {
          results.push(mapped);
        }
      }
    }

    return results;
  },

  // config is unused here — posterUrl (built above with buildCoverUrl) is
  // already an absolute, token-bearing URL, so no extra auth is needed at
  // fetch time.
  // Audiobookshelf only lists users for an admin token; each may or may
  // not have an email set. Deactivated accounts are left out.
  async listUsers(config: SourceConnectionConfig): Promise<SourceUser[]> {
    const users = await getUsers(config.baseUrl, config.credentials.token ?? "");
    return users
      .filter((user) => user.isActive !== false)
      .map((user) => ({ externalId: user.id, username: user.username, email: user.email || undefined }));
  },

  async fetchImageBytes(_config: SourceConnectionConfig, item: NewItem): Promise<FetchedImage | null> {
    if (!item.posterUrl) return null;
    return fetchImage(item.posterUrl);
  },
};
