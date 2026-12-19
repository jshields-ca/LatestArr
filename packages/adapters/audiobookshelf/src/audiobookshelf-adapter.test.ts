import type { SourceConnectionConfig } from "@latestarr/adapter-core";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { audiobookshelfAdapter } from "./audiobookshelf-adapter.js";

const mockFetch = vi.fn();

beforeEach(() => {
  vi.stubGlobal("fetch", mockFetch);
});

afterEach(() => {
  vi.unstubAllGlobals();
  mockFetch.mockReset();
});

function jsonResponse(body: unknown, ok = true, status = 200) {
  return { ok, status, json: async () => body };
}

const config: SourceConnectionConfig = {
  baseUrl: "http://abs.local:13378",
  credentials: { token: "tok123" },
};

// Routes each request by path: the library list, a library's items, and a
// podcast library's home page shelves.
function serve(options: {
  libraries?: { id: string; name: string; mediaType: string }[];
  items?: Record<string, unknown[]>;
  shelves?: Record<string, unknown[]>;
}) {
  const libraries = options.libraries ?? [{ id: "lib1", name: "Audiobooks", mediaType: "book" }];
  mockFetch.mockImplementation(async (input: string | URL) => {
    const url = new URL(String(input));
    if (url.pathname === "/api/libraries") return jsonResponse({ libraries });
    const items = /^\/api\/libraries\/([^/]+)\/items$/.exec(url.pathname);
    if (items) return jsonResponse({ results: url.searchParams.get("page") === "0" ? (options.items?.[items[1]!] ?? []) : [] });
    const personalized = /^\/api\/libraries\/([^/]+)\/personalized$/.exec(url.pathname);
    if (personalized) return jsonResponse(options.shelves?.[personalized[1]!] ?? []);
    throw new Error(`unexpected ${url}`);
  });
}
const requestedPaths = () => mockFetch.mock.calls.map(([input]) => new URL(String(input)).pathname);

const baseItem = {
  mediaType: "book",
  media: { metadata: { title: "A Book", authorName: "An Author", description: "A description." } },
};

describe("testConnection", () => {
  it("returns ok on a successful call", async () => {
    mockFetch.mockResolvedValueOnce(jsonResponse({ libraries: [] }));
    await expect(audiobookshelfAdapter.testConnection(config)).resolves.toEqual({ ok: true });
  });

  it("returns a failure message instead of throwing", async () => {
    mockFetch.mockResolvedValueOnce(jsonResponse({}, false, 401));
    const result = await audiobookshelfAdapter.testConnection(config);
    expect(result.ok).toBe(false);
    expect(result.message).toContain("401");
  });
});

describe("listLibraries", () => {
  it("maps book libraries to audiobooks and podcast libraries to podcast episodes", async () => {
    mockFetch.mockResolvedValueOnce(
      jsonResponse({
        libraries: [
          { id: "lib1", name: "Audiobooks", mediaType: "book" },
          { id: "lib2", name: "Podcasts", mediaType: "podcast" },
        ],
      }),
    );

    const libraries = await audiobookshelfAdapter.listLibraries(config);
    expect(libraries).toEqual([
      { id: "lib1", name: "Audiobooks", kind: "audiobook" },
      { id: "lib2", name: "Podcasts", kind: "podcast_episode" },
    ]);
  });
});

describe("fetchRecentItems", () => {
  it("discovers libraries and fetches items from each when no libraryIds given", async () => {
    mockFetch
      .mockResolvedValueOnce(
        jsonResponse({
          libraries: [
            { id: "lib1", name: "Audiobooks", mediaType: "book" },
            { id: "lib2", name: "More Audiobooks", mediaType: "book" },
          ],
        }),
      )
      .mockResolvedValueOnce(
        jsonResponse({
          results: [{ ...baseItem, id: "item1", addedAt: 1700000000000, updatedAt: 1700000000000 }],
        }),
      )
      .mockResolvedValueOnce(
        jsonResponse({
          results: [{ ...baseItem, id: "item2", addedAt: 1700000000000, updatedAt: 1700000000000 }],
        }),
      );

    const items = await audiobookshelfAdapter.fetchRecentItems(config, { since: new Date(0) });

    expect(mockFetch).toHaveBeenCalledTimes(3);
    expect(items.map((item) => item.externalId).sort()).toEqual(["item1", "item2"]);
    expect(items[0]?.kind).toBe("audiobook");
    expect(items[0]?.subtitle).toBe("An Author");
  });

  it("reads only the given libraryIds, skipping one that's gone", async () => {
    serve({
      libraries: [
        { id: "lib1", name: "Audiobooks", mediaType: "book" },
        { id: "lib2", name: "More Audiobooks", mediaType: "book" },
      ],
      items: { lib1: [{ ...baseItem, id: "item1", addedAt: 1700000000000, updatedAt: 1700000000000 }] },
    });

    const items = await audiobookshelfAdapter.fetchRecentItems(config, {
      since: new Date(0),
      libraryIds: ["lib1", "gone"],
    });

    expect(requestedPaths()).toEqual(["/api/libraries", "/api/libraries/lib1/items"]);
    expect(items).toHaveLength(1);
  });

  it("treats addedAt as milliseconds and filters by the since cutoff", async () => {
    serve({ items: { lib1: [
          { ...baseItem, id: "old", addedAt: 1000, updatedAt: 1000 },
          { ...baseItem, id: "new", addedAt: 2000, updatedAt: 2000 },
        ] } });

    const items = await audiobookshelfAdapter.fetchRecentItems(config, {
      since: new Date(1500),
      libraryIds: ["lib1"],
    });

    expect(items).toHaveLength(1);
    expect(items[0]?.externalId).toBe("new");
  });

  it("returns an empty array when mediaKinds excludes audiobook", async () => {
    const items = await audiobookshelfAdapter.fetchRecentItems(config, {
      since: new Date(0),
      mediaKinds: ["movie"],
    });

    expect(items).toEqual([]);
    expect(mockFetch).not.toHaveBeenCalled();
  });

  it("labels a book item as Audiobook", async () => {
    serve({ items: { lib1: [
          { ...baseItem, id: "book1", mediaType: "book", addedAt: 1700000000000, updatedAt: 1700000000000 },
        ] } });

    const items = await audiobookshelfAdapter.fetchRecentItems(config, {
      since: new Date(0),
      libraryIds: ["lib1"],
    });

    expect(items.find((item) => item.externalId === "book1")?.contentLabel).toBe("Audiobook");
  });

  // #392: to match the same book on another server.
  it("reads a book's ISBN and ASIN, when it has them", async () => {
    serve({ items: { lib1: [
          { ...baseItem, id: "book1", media: { metadata: { ...baseItem.media.metadata, isbn: "0-306-40615-2", asin: "B00ABC1234" } }, addedAt: 1700000000000, updatedAt: 1700000000000 },
          { ...baseItem, id: "book2", media: { metadata: { ...baseItem.media.metadata, isbn: null, asin: "" } }, addedAt: 1700000000001, updatedAt: 1700000000001 },
        ] } });
    const items = await audiobookshelfAdapter.fetchRecentItems(config, { since: new Date(0), libraryIds: ["lib1"] });
    expect(items.find((item) => item.externalId === "book1")?.outsideIds).toEqual({ isbn: "9780306406157", asin: "B00ABC1234" });
    expect(items.find((item) => item.externalId === "book2")?.outsideIds).toBeUndefined();
  });

  it("builds an absolute, token-bearing posterUrl when the item has a coverPath", async () => {
    serve({ items: { lib1: [
          {
            ...baseItem,
            id: "item1",
            media: { ...baseItem.media, coverPath: "/metadata/item1/cover.jpg" },
            addedAt: 1700000000000,
            updatedAt: 1700000000000,
          },
        ] } });

    const items = await audiobookshelfAdapter.fetchRecentItems(config, {
      since: new Date(0),
      libraryIds: ["lib1"],
    });

    expect(items[0]?.posterUrl).toBe("http://abs.local:13378/api/items/item1/cover?token=tok123");
  });

  it("omits posterUrl when the item has no coverPath", async () => {
    serve({ items: { lib1: [{ ...baseItem, id: "item1", addedAt: 1700000000000, updatedAt: 1700000000000 }] } });

    const items = await audiobookshelfAdapter.fetchRecentItems(config, {
      since: new Date(0),
      libraryIds: ["lib1"],
    });

    expect(items[0]?.posterUrl).toBeUndefined();
  });

  describe("externalUrl", () => {
    it("builds an item web link from baseUrl when no publicUrl is configured", async () => {
      serve({ items: { lib1: [{ ...baseItem, id: "item1", addedAt: 1700000000000, updatedAt: 1700000000000 }] } });

      const items = await audiobookshelfAdapter.fetchRecentItems(config, {
        since: new Date(0),
        libraryIds: ["lib1"],
      });

      expect(items[0]?.externalUrl).toBe("http://abs.local:13378/item/item1");
    });

    it("builds the item web link from publicUrl instead of baseUrl when configured", async () => {
      serve({ items: { lib1: [{ ...baseItem, id: "item1", addedAt: 1700000000000, updatedAt: 1700000000000 }] } });

      const publicConfig: SourceConnectionConfig = { ...config, publicUrl: "https://abs.example.com" };
      const items = await audiobookshelfAdapter.fetchRecentItems(publicConfig, {
        since: new Date(0),
        libraryIds: ["lib1"],
      });

      expect(items[0]?.externalUrl).toBe("https://abs.example.com/item/item1");
    });
  });
});

// #511: a podcast library's "Newest Episodes" home page shelf, shaped as
// Audiobookshelf 2.39 builds it (LibraryItem.toOldJSONMinified with the
// episode's PodcastEpisode.toOldJSON as recentEpisode), trimmed.
function episodeEntity(show: { id: string; title: string }, episode: { id: string; title: string; addedAt: number }) {
  return {
    id: show.id,
    libraryId: "pods",
    mediaType: "podcast",
    media: {
      id: `podcast-${show.id}`,
      metadata: { title: show.title, author: "A Host", description: "<p>About the show.</p>" },
      coverPath: `/metadata/items/${show.id}/cover.jpg`,
      numEpisodes: 120,
    },
    addedAt: 1600000000000,
    updatedAt: episode.addedAt,
    recentEpisode: {
      libraryItemId: show.id,
      podcastId: `podcast-${show.id}`,
      id: episode.id,
      index: 1,
      season: "",
      episode: "",
      episodeType: "full",
      title: episode.title,
      subtitle: "Short summary",
      description: "<p>What happens in it.</p>",
      pubDate: "Mon, 14 Dec 2026 08:00:00 GMT",
      publishedAt: episode.addedAt - 3_600_000,
      addedAt: episode.addedAt,
      updatedAt: episode.addedAt,
      audioFile: { duration: 2940.5 },
    },
  };
}

describe("podcast episodes (#511)", () => {
  const libraries = [
    { id: "books", name: "Audiobooks", mediaType: "book" },
    { id: "pods", name: "Podcasts", mediaType: "podcast" },
  ];
  const ferry = { id: "show1", title: "Field Notes" };
  const day = 86_400_000;
  const now = Date.parse("2026-12-18T12:00:00Z");
  const shelves = {
    pods: [
      { id: "continue-listening", entities: [] },
      {
        id: "newest-episodes",
        type: "episode",
        entities: [
          episodeEntity(ferry, { id: "ep2", title: "The Night Ferry", addedAt: now - day }),
          episodeEntity(ferry, { id: "ep1", title: "Lighthouse Keepers", addedAt: now - 3 * day }),
          episodeEntity(ferry, { id: "ep0", title: "Too Old", addedAt: now - 30 * day }),
        ],
      },
    ],
  };
  const since = new Date(now - 7 * day);

  it("supports podcast episodes, off until a newsletter turns them on", () => {
    expect(audiobookshelfAdapter.capabilities.supportsMediaKinds).toEqual(["audiobook", "podcast_episode"]);
    expect(audiobookshelfAdapter.capabilities.defaultMediaKinds).toEqual(["audiobook"]);
  });

  it("reads a podcast library's newest episodes, one item per episode under the podcast's name", async () => {
    serve({ libraries, shelves });
    const items = await audiobookshelfAdapter.fetchRecentItems(config, { since, mediaKinds: ["podcast_episode"] });

    expect(requestedPaths()).toEqual(["/api/libraries", "/api/libraries/pods/personalized"]);
    expect(items.map((item) => item.subtitle)).toEqual(["The Night Ferry", "Lighthouse Keepers"]);
    expect(items[0]).toMatchObject({
      id: "ep2",
      externalId: "ep2",
      kind: "podcast_episode",
      title: "Field Notes",
      overview: "<p>What happens in it.</p>",
      addedAt: new Date(now - day),
      releaseDate: new Date(now - day - 3_600_000),
      durationSeconds: 2941,
      posterUrl: "http://abs.local:13378/api/items/show1/cover?token=tok123",
      externalUrl: "http://abs.local:13378/item/show1",
      seriesUrl: "http://abs.local:13378/item/show1",
    });
    expect(items[0]?.contentLabel).toBeUndefined();
  });

  it("asks for as many episodes as the newsletter's limit", async () => {
    serve({ libraries, shelves });
    await audiobookshelfAdapter.fetchRecentItems(config, { since, mediaKinds: ["podcast_episode"], limit: 25 });
    const shelfCall = mockFetch.mock.calls.map(([input]) => new URL(String(input))).find((url) => url.pathname.endsWith("/personalized"));
    expect(shelfCall?.searchParams.get("limit")).toBe("25");
  });

  it("leaves podcast libraries alone when only audiobooks are wanted, as by default", async () => {
    serve({ libraries, shelves, items: { books: [{ ...baseItem, id: "book1", addedAt: now - day, updatedAt: now - day }] } });
    const items = await audiobookshelfAdapter.fetchRecentItems(config, { since, mediaKinds: ["audiobook"] });

    expect(requestedPaths()).toEqual(["/api/libraries", "/api/libraries/books/items"]);
    expect(items.map((item) => item.kind)).toEqual(["audiobook"]);
  });

  it("reads both when both are wanted", async () => {
    serve({ libraries, shelves, items: { books: [{ ...baseItem, id: "book1", addedAt: now - day, updatedAt: now - day }] } });
    const items = await audiobookshelfAdapter.fetchRecentItems(config, { since, mediaKinds: ["audiobook", "podcast_episode"] });
    expect(items.map((item) => item.kind).sort()).toEqual(["audiobook", "podcast_episode", "podcast_episode"]);
  });

  it("reads nothing from a podcast library with no new episodes shelf", async () => {
    serve({ libraries, shelves: { pods: [{ id: "continue-listening", entities: [] }] } });
    const items = await audiobookshelfAdapter.fetchRecentItems(config, { since, mediaKinds: ["podcast_episode"] });
    expect(items).toEqual([]);
  });
});

describe("fetchImageBytes", () => {
  it("fetches the item's posterUrl directly and returns its bytes and content type", async () => {
    mockFetch.mockResolvedValueOnce({
      ok: true,
      status: 200,
      headers: new Headers({ "content-type": "image/jpeg" }),
      arrayBuffer: async () => new Uint8Array([1, 2, 3]).buffer,
    });

    const result = await audiobookshelfAdapter.fetchImageBytes!(config, {
      id: "1",
      externalId: "1",
      kind: "audiobook",
      title: "A Book",
      addedAt: new Date(),
      posterUrl: "http://abs.local:13378/api/items/1/cover?token=tok123",
    });

    expect(result).toEqual({ data: new Uint8Array([1, 2, 3]), contentType: "image/jpeg" });
  });

  it("returns null when the item has no posterUrl", async () => {
    const result = await audiobookshelfAdapter.fetchImageBytes!(config, {
      id: "1",
      externalId: "1",
      kind: "audiobook",
      title: "A Book",
      addedAt: new Date(),
    });

    expect(result).toBeNull();
    expect(mockFetch).not.toHaveBeenCalled();
  });
});

describe("listUsers", () => {
  it("lists active users with their emails, when set", async () => {
    mockFetch.mockResolvedValueOnce(
      jsonResponse({
        users: [
          { id: "u1", username: "alex", email: "alex@example.com", isActive: true },
          { id: "u2", username: "sam", email: null, isActive: true },
          { id: "u3", username: "gone", email: "gone@example.com", isActive: false },
        ],
      }),
    );
    await expect(audiobookshelfAdapter.listUsers!(config)).resolves.toEqual([
      { externalId: "u1", username: "alex", email: "alex@example.com" },
      { externalId: "u2", username: "sam", email: undefined },
    ]);
    const [url, init] = mockFetch.mock.calls[0] as [URL, RequestInit];
    expect(String(url)).toMatch(/\/api\/users$/);
    expect(init.headers).toMatchObject({ Authorization: expect.stringMatching(/^Bearer /) });
  });
});

// 150 items added an hour apart, newest first: more than one page of 100.
const PAGED_NOW = new Date("2026-10-17T12:00:00Z");
const pagedAt = (n: number) => new Date(PAGED_NOW.getTime() - n * 3_600_000);
const pagedSince = new Date(PAGED_NOW.getTime() - 7 * 24 * 3_600_000);
const PAGED_TOTAL = 150;
const pagedSlice = (start: number, size: number) =>
  Array.from({ length: PAGED_TOTAL }, (_, n) => n).slice(start, start + size);

describe("reading past one page", () => {
  it("pages each library with page until it has everything in the window", async () => {
    mockFetch.mockImplementation(async (input: string) => {
      const url = new URL(input);
      if (url.pathname === "/api/libraries") {
        return jsonResponse({ libraries: [{ id: "lib1", name: "Audiobooks", mediaType: "book" }] });
      }
      const page = Number(url.searchParams.get("page"));
      const limit = Number(url.searchParams.get("limit"));
      return jsonResponse({
        results: pagedSlice(page * limit, limit).map((n) => ({ ...baseItem, id: `li${n}`, addedAt: pagedAt(n).getTime() })),
      });
    });

    const items = await audiobookshelfAdapter.fetchRecentItems(config, { since: pagedSince });

    expect(items).toHaveLength(PAGED_TOTAL);
    const pages = mockFetch.mock.calls
      .map(([input]) => new URL(input as string).searchParams.get("page"))
      .filter((page) => page !== null);
    expect(pages).toEqual(["0", "1"]);
  });
});
