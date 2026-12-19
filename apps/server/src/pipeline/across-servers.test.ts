import type { NewItem } from "@latestarr/adapter-core";
import { describe, expect, it } from "vitest";
import { matchKeys, mergeAcrossServers } from "./across-servers.js";

function item(id: string, fields: Partial<NewItem>): NewItem {
  return { id, externalId: id, kind: "movie", title: id, addedAt: new Date("2026-12-01T00:00:00Z"), ...fields };
}

// Items tagged with the position of their source, as run-newsletter does.
function merge(groups: NewItem[][]) {
  const source = new Map<NewItem, number>();
  groups.forEach((group, index) => group.forEach((entry) => source.set(entry, index)));
  return mergeAcrossServers(groups.flat(), (entry) => source.get(entry)!);
}

describe("mergeAcrossServers (#392)", () => {
  it("lists a film once when two servers give it the same IMDb or TMDB ID, keeping the first source's copy", () => {
    const plex = item("p1", { title: "The Quiet Harbour", outsideIds: { imdb: "tt0111161" }, externalUrl: "https://plex/p1" });
    const jellyfin = item("j1", {
      title: "The Quiet Harbour",
      outsideIds: { imdb: "tt0111161", tmdb: "278" },
      genres: ["Drama"],
      externalUrl: "https://jf/j1",
    });
    const other = item("j2", { outsideIds: { imdb: "tt0000002" } });

    const { items, leftOut } = merge([[plex], [jellyfin, other]]);

    expect(items.map((entry) => entry.id)).toEqual(["p1", "j2"]);
    // Gaps filled from the other copy; its own link kept.
    expect(items[0]).toMatchObject({ genres: ["Drama"], externalUrl: "https://plex/p1" });
    expect(leftOut).toEqual([{ from: 1, keptFrom: 0, count: 1 }]);
  });

  it("leaves items without outside IDs, and repeats within one source, alone", () => {
    const { items } = merge([
      [item("a", {}), item("b", { outsideIds: { imdb: "tt0111161" } }), item("c", { outsideIds: { imdb: "tt0111161" } })],
      [item("d", {})],
    ]);
    expect(items.map((entry) => entry.id)).toEqual(["a", "b", "c", "d"]);
  });

  it("never matches a film with a show's episode, or a book with an audiobook", () => {
    const { items } = merge([
      [item("film", { outsideIds: { tmdb: "1396" } }), item("book", { kind: "book", outsideIds: { isbn: "9780306406157" } })],
      [
        item("ep", { kind: "tv_episode", outsideIds: { tmdb: "1396" } }),
        item("audio", { kind: "audiobook", outsideIds: { isbn: "9780306406157" } }),
      ],
    ]);
    expect(items).toHaveLength(4);
  });

  it("matches an episode on its show's IDs with the same season and episode", () => {
    const show = { outsideIds: { tvdb: "81189" } };
    const plex = item("p", { kind: "tv_episode", show: { ...show, season: 2, episode: 5 } });
    const sameOnJellyfin = item("j", { kind: "tv_episode", show: { outsideIds: { tvdb: "81189", imdb: "tt0903747" }, season: 2, episode: 5 } });
    const nextEpisode = item("j6", { kind: "tv_episode", show: { ...show, season: 2, episode: 6 } });
    const { items } = merge([[plex], [sameOnJellyfin, nextEpisode]]);
    expect(items.map((entry) => entry.id)).toEqual(["p", "j6"]);
  });

  it("matches an episode on its own IDs when its show's aren't known", () => {
    const { items } = merge([
      [item("p", { kind: "tv_episode", outsideIds: { tvdb: "349232" } })],
      [item("j", { kind: "tv_episode", outsideIds: { tvdb: "349232" } })],
    ]);
    expect(items.map((entry) => entry.id)).toEqual(["p"]);
  });

  it("leaves out a season when another server listed new episodes of it", () => {
    const show = { outsideIds: { tvdb: "81189" } };
    const { items, leftOut } = merge([
      [item("season", { kind: "tv_season", show: { ...show, season: 2 } }), item("s3", { kind: "tv_season", show: { ...show, season: 3 } })],
      [item("e", { kind: "tv_episode", show: { ...show, season: 2, episode: 1 } })],
    ]);
    expect(items.map((entry) => entry.id)).toEqual(["s3", "e"]);
    expect(leftOut).toEqual([{ from: 0, keptFrom: 1, count: 1 }]);
  });

  it("finds the kept copy through any of the IDs either copy had, for a third server", () => {
    const { items } = merge([
      [item("a", { outsideIds: { imdb: "tt0111161" } })],
      [item("b", { outsideIds: { imdb: "tt0111161", tmdb: "278" } })],
      [item("c", { outsideIds: { tmdb: "278" } })],
    ]);
    expect(items.map((entry) => entry.id)).toEqual(["a"]);
  });

  it("gives albums and podcast episodes no keys", () => {
    expect(matchKeys(item("x", { kind: "album", outsideIds: { imdb: "tt0111161" } }))).toEqual([]);
  });
});
