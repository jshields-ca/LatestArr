import type { NewItem, OutsideIds } from "@latestarr/adapter-core";
import { fillGaps } from "./shared-server-items.js";

// Someone with two media servers over the same files (Plex and Jellyfin,
// say) who links both to a newsletter would get each new item twice. Their
// own ids differ, so the same-server merge (#391) can't tell. What they
// share is the IDs other sites give an item: IMDb, TMDB, TVDB, ISBN (#392).
// Off unless the newsletter turns on "Show each item once across servers".

const ID_TYPES = ["imdb", "tmdb", "tvdb", "isbn", "asin"] as const satisfies readonly (keyof OutsideIds)[];

function idPairs(ids: OutsideIds | undefined): [string, string][] {
  return ID_TYPES.flatMap((type) => (ids?.[type] ? [[type, ids[type]] as [string, string]] : []));
}

/**
 * The keys an item matches others on. Each starts with the kind, so a film
 * and a show with the same IMDb-style id never meet. An episode matches on
 * its own IDs, or on its show's IDs with the same season and episode
 * numbers. A season matches on its show's IDs and number.
 */
export function matchKeys(item: NewItem): string[] {
  switch (item.kind) {
    case "tv_episode": {
      const own = idPairs(item.outsideIds).map(([type, id]) => `episode|${type}|${id}`);
      const { show } = item;
      const byShow =
        show && show.season !== undefined && show.episode !== undefined
          ? idPairs(show.outsideIds).map(([type, id]) => `episode|show-${type}|${id}|${show.season}|${show.episode}`)
          : [];
      return [...own, ...byShow];
    }
    case "tv_season":
      return seasonKeys(item);
    case "album":
    case "podcast_episode":
      // Nothing yet gives these outside IDs.
      return [];
    default:
      return idPairs(item.outsideIds).map(([type, id]) => `${item.kind}|${type}|${id}`);
  }
}

// The season an episode or season row belongs to, by its show's IDs.
function seasonKeys(item: NewItem): string[] {
  const { show } = item;
  if (!show || show.season === undefined) return [];
  return idPairs(show.outsideIds).map(([type, id]) => `season|${type}|${id}|${show.season}`);
}

export interface AcrossServersResult {
  items: NewItem[];
  /** How many were left out, per pair of sources, for the log. */
  leftOut: { from: number; keptFrom: number; count: number }[];
}

/**
 * Lists each item once across sources. `sourceOf` gives the position of an
 * item's source on the newsletter. Two items from different sources are
 * the same when they share any match key. The copy from the source listed
 * first is kept, in its place, and gains details only the other had.
 * Repeats within one source are left alone, as items without outside IDs
 * are. A season row is left out when another source listed new episodes
 * of that season, as for Plex and Tautulli (#466): the episodes say which
 * are new.
 */
export function mergeAcrossServers(items: NewItem[], sourceOf: (item: NewItem) => number): AcrossServersResult {
  const leftOut = new Map<string, { from: number; keptFrom: number; count: number }>();
  const countLeftOut = (from: number, keptFrom: number) => {
    const key = `${from}>${keptFrom}`;
    const entry = leftOut.get(key) ?? { from, keptFrom, count: 0 };
    entry.count += 1;
    leftOut.set(key, entry);
  };

  // Seasons with new episodes listed, and which sources listed them.
  const episodeSeasons = new Map<string, Set<number>>();
  for (const item of items) {
    if (item.kind !== "tv_episode") continue;
    for (const key of seasonKeys(item)) {
      const sources = episodeSeasons.get(key) ?? new Set<number>();
      sources.add(sourceOf(item));
      episodeSeasons.set(key, sources);
    }
  }

  const kept: NewItem[] = [];
  const owners = new Map<string, { index: number; source: number }>();
  for (const item of items) {
    const source = sourceOf(item);
    if (item.kind === "tv_season") {
      const episodesFrom = seasonKeys(item)
        .flatMap((key) => [...(episodeSeasons.get(key) ?? [])])
        .find((other) => other !== source);
      if (episodesFrom !== undefined) {
        countLeftOut(source, episodesFrom);
        continue;
      }
    }

    const keys = matchKeys(item);
    const match = keys.map((key) => owners.get(key)).find((owner) => owner !== undefined && owner.source !== source);
    if (match) {
      fillGaps(kept[match.index]!, item);
      // Its other IDs find the kept copy too, for a third server.
      for (const key of keys) if (!owners.has(key)) owners.set(key, match);
      countLeftOut(source, match.source);
      continue;
    }
    const owner = { index: kept.length, source };
    kept.push(item);
    for (const key of keys) if (!owners.has(key)) owners.set(key, owner);
  }

  return { items: kept, leftOut: [...leftOut.values()] };
}
