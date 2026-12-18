import { describe, expect, it } from "vitest";
import { albumReleaseDate, mediaKindsFor, outsideIdsFrom, releaseDateOf, type SourceCapabilities } from "./source-adapter.js";

describe("albumReleaseDate", () => {
  it("keeps a real date", () => {
    expect(albumReleaseDate("2024-03-14")).toEqual(new Date("2024-03-14"));
  });

  // Plex gives 1 January when the tags only have a year (#354).
  it("leaves out 1 January, which is all a year-only tag gives", () => {
    expect(albumReleaseDate("2026-01-01")).toBeUndefined();
  });

  it("only applies to albums", () => {
    expect(releaseDateOf("album", "2026-01-01")).toBeUndefined();
    expect(releaseDateOf("movie", "2026-01-01")).toEqual(new Date("2026-01-01"));
    expect(releaseDateOf("movie", undefined)).toBeUndefined();
  });

  it("leaves out a missing or unreadable date", () => {
    expect(albumReleaseDate(undefined)).toBeUndefined();
    expect(albumReleaseDate("")).toBeUndefined();
    expect(albumReleaseDate("not a date")).toBeUndefined();
  });
});

describe("mediaKindsFor", () => {
  const plexLike: SourceCapabilities = {
    supportsMediaKinds: ["movie", "tv_episode", "tv_season", "album"],
    defaultMediaKinds: ["movie", "tv_episode", "tv_season"],
    supportsIncrementalSync: false,
  };

  it("gives the source's defaults when nothing was chosen", () => {
    expect(mediaKindsFor(plexLike)).toEqual(["movie", "tv_episode", "tv_season"]);
    expect(mediaKindsFor({ supportsMediaKinds: ["book"], supportsIncrementalSync: false })).toEqual(["book"]);
  });

  // Linking allowed an empty list before #354; it means the defaults.
  it("treats an empty choice as the defaults", () => {
    expect(mediaKindsFor(plexLike, [])).toEqual(["movie", "tv_episode", "tv_season"]);
  });

  it("gives what was chosen, dropping kinds the source doesn't have", () => {
    expect(mediaKindsFor(plexLike, ["album", "book"])).toEqual(["album"]);
  });
});

describe("outsideIdsFrom (#392)", () => {
  it("reads Jellyfin and Emby ProviderIds, whatever the key's case", () => {
    expect(outsideIdsFrom({ Imdb: "tt0111161", Tmdb: "278", Tvdb: "", TvRage: "123" })).toEqual({ imdb: "tt0111161", tmdb: "278" });
    expect(outsideIdsFrom({ IMDB: "TT0111161", tvdb: 81189 })).toEqual({ imdb: "tt0111161", tvdb: "81189" });
  });

  it("reads Plex's Guid list", () => {
    expect(outsideIdsFrom([{ id: "imdb://tt0903747" }, { id: "tmdb://1396" }, { id: "tvdb://81189" }, { id: "plex://show/5d9c" }])).toEqual({
      imdb: "tt0903747",
      tmdb: "1396",
      tvdb: "81189",
    });
  });

  it("writes an ISBN-10 as ISBN-13 so both forms of a book match", () => {
    expect(outsideIdsFrom({ isbn: "0-306-40615-2" })).toEqual({ isbn: "9780306406157" });
    expect(outsideIdsFrom({ isbn: "978-0-306-40615-7", asin: "b00abc1234" })).toEqual({ isbn: "9780306406157", asin: "B00ABC1234" });
  });

  it("drops anything that doesn't look like an ID", () => {
    expect(outsideIdsFrom({ Imdb: "0111161", Tmdb: "0", isbn: "12345" })).toBeUndefined();
    expect(outsideIdsFrom(null)).toBeUndefined();
    expect(outsideIdsFrom([{ id: 42 }, {}])).toBeUndefined();
  });
});
