import { describe, expect, it } from "vitest";
import {
  includedKinds,
  isGroupIncluded,
  isWatchGroupOn,
  kindGroupsOf,
  toggledFilter,
  toggledWatchKinds,
  watchSummary,
} from "./source-kinds";

const plex = {
  mediaKinds: ["movie", "tv_episode", "tv_season", "album"],
  defaultMediaKinds: ["movie", "tv_episode", "tv_season"],
  mediaTypeFilter: null as string[] | null,
};

describe("source kinds", () => {
  it("groups a source's kinds the way designs do", () => {
    expect(kindGroupsOf(plex.mediaKinds)).toEqual([
      { label: "Movies", kinds: ["movie"] },
      { label: "TV", kinds: ["tv_episode", "tv_season"] },
      { label: "Music", kinds: ["album"] },
    ]);
    // Jellyfin has episodes but not seasons.
    expect(kindGroupsOf(["movie", "tv_episode"])[1]).toEqual({ label: "TV", kinds: ["tv_episode"] });
  });

  it("follows the defaults until something is chosen", () => {
    expect(includedKinds(plex)).toEqual(plex.defaultMediaKinds);
    const [, tv, music] = kindGroupsOf(plex.mediaKinds);
    expect(isGroupIncluded(plex, tv!)).toBe(true);
    expect(isGroupIncluded(plex, music!)).toBe(false);
  });

  // Linking allowed an empty list before #354; it shows and sends the defaults.
  it("treats an empty filter as the defaults", () => {
    expect(includedKinds({ ...plex, mediaTypeFilter: [] })).toEqual(plex.defaultMediaKinds);
  });

  it("turns a group on or off, back to null when that's the defaults", () => {
    const [movies, tv, music] = kindGroupsOf(plex.mediaKinds);
    const withMusic = toggledFilter(plex, music!);
    expect(withMusic).toEqual(["movie", "tv_episode", "tv_season", "album"]);
    expect(toggledFilter({ ...plex, mediaTypeFilter: withMusic }, music!)).toBeNull();
    expect(toggledFilter(plex, tv!)).toEqual(["movie"]);
    expect(toggledFilter({ ...plex, mediaTypeFilter: ["album"] }, movies!)).toEqual(["movie", "album"]);
  });
});

describe("where to watch (#540)", () => {
  const jellyfin = ["movie", "tv_episode", "tv_season", "book", "audiobook"];
  const [movies, tv, books, audiobooks] = kindGroupsOf(jellyfin);

  it("starts with every group on", () => {
    expect(kindGroupsOf(jellyfin).every((group) => isWatchGroupOn(null, group))).toBe(true);
    expect(watchSummary(jellyfin, null)).toBeNull();
  });

  it("turns groups off in the source's order, TV as both its kinds", () => {
    const noBooks = toggledWatchKinds(jellyfin, null, books!);
    expect(noBooks).toEqual(["movie", "tv_episode", "tv_season", "audiobook"]);
    const videoOnly = toggledWatchKinds(jellyfin, noBooks, audiobooks!);
    expect(videoOnly).toEqual(["movie", "tv_episode", "tv_season"]);
    expect(watchSummary(jellyfin, videoOnly)).toBe("Movies, TV");
    expect(toggledWatchKinds(jellyfin, videoOnly, tv!)).toEqual(["movie"]);
  });

  it("goes back to null once everything is on again", () => {
    expect(toggledWatchKinds(jellyfin, ["movie", "tv_episode", "tv_season", "book"], audiobooks!)).toBeNull();
  });

  it("can turn every group off", () => {
    expect(toggledWatchKinds(jellyfin, ["movie"], movies!)).toEqual([]);
    expect(watchSummary(jellyfin, [])).toBe("none");
  });
});
