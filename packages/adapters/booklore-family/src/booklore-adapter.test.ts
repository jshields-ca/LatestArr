import type { SourceConnectionConfig } from "@latestarr/adapter-core";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { bookOrbitAdapter, bookloreAdapter, grimmoryAdapter } from "./booklore-adapter.js";

const mockFetch = vi.fn();

beforeEach(() => {
  vi.stubGlobal("fetch", mockFetch);
});

afterEach(() => {
  vi.unstubAllGlobals();
  mockFetch.mockReset();
});

function xmlResponse(xml: string, ok = true, status = 200) {
  return { ok, status, text: async () => xml };
}

const config: SourceConnectionConfig = {
  baseUrl: "http://booklore.local:6060",
  credentials: { username: "admin", password: "secret" },
};

const RECENT_FEED = `<?xml version="1.0" encoding="UTF-8"?>
<feed xmlns="http://www.w3.org/2005/Atom">
  <id>urn:uuid:recent</id>
  <title>Recently Added</title>
  <updated>2026-01-20T00:00:00Z</updated>
  <entry>
    <title>Old Book</title>
    <id>urn:uuid:book-old</id>
    <updated>2000-01-01T00:00:00Z</updated>
    <author><name>Someone</name></author>
  </entry>
  <entry>
    <title>New Book</title>
    <id>urn:uuid:book-new</id>
    <updated>2026-01-15T00:00:00Z</updated>
    <author><name>Someone Else</name></author>
    <dc:issued>2020</dc:issued>
    <summary type="text">A newer book.</summary>
    <link rel="http://opds-spec.org/image" href="/api/v1/opds/cover/book-new" type="image/jpeg"/>
    <link rel="http://opds-spec.org/acquisition" href="/api/v1/opds/download/book-new" type="application/epub+zip"/>
  </entry>
</feed>`;

describe("createBookloreFamilyAdapter", () => {
  it("gives each of the three exports its own kind but identical behavior", () => {
    expect(bookloreAdapter.kind).toBe("booklore");
    expect(bookOrbitAdapter.kind).toBe("bookorbit");
    expect(grimmoryAdapter.kind).toBe("grimmory");
    expect(bookloreAdapter.capabilities).toEqual(bookOrbitAdapter.capabilities);
    expect(bookloreAdapter.capabilities).toEqual(grimmoryAdapter.capabilities);
  });
});

describe("testConnection", () => {
  it("returns ok on a successful call", async () => {
    mockFetch.mockResolvedValueOnce(
      xmlResponse(
        `<feed xmlns="http://www.w3.org/2005/Atom"><id>urn:uuid:root</id><title>Libraries</title><updated>2026-01-01T00:00:00Z</updated></feed>`,
      ),
    );
    await expect(bookloreAdapter.testConnection(config)).resolves.toEqual({ ok: true });
  });

  it("returns a failure message instead of throwing", async () => {
    mockFetch.mockResolvedValueOnce(xmlResponse("", false, 401));
    const result = await bookloreAdapter.testConnection(config);
    expect(result.ok).toBe(false);
    expect(result.message).toContain("401");
  });
});

describe("listLibraries", () => {
  it("maps each library with a catalog link to a book library, by its catalog number", async () => {
    mockFetch.mockResolvedValueOnce(
      xmlResponse(`<?xml version="1.0" encoding="UTF-8"?>
<feed xmlns="http://www.w3.org/2005/Atom">
  <id>urn:uuid:root</id>
  <title>Libraries</title>
  <updated>2026-01-01T00:00:00Z</updated>
  <entry>
    <title>Fiction</title>
    <id>urn:uuid:lib-1</id>
    <updated>2026-01-01T00:00:00Z</updated>
    <link rel="subsection" href="/api/v1/opds/catalog?libraryId=3" type="application/atom+xml;profile=opds-catalog;kind=acquisition"/>
  </entry>
  <entry>
    <title>No catalog</title>
    <id>urn:uuid:lib-2</id>
    <updated>2026-01-01T00:00:00Z</updated>
  </entry>
</feed>`),
    );

    const libraries = await bookloreAdapter.listLibraries(config);
    expect(libraries).toEqual([{ id: "3", name: "Fiction", kind: "book" }]);
    // The server only saves plain ids in a newsletter's library filter.
    expect(libraries.every((library) => /^[A-Za-z0-9_-]{1,100}$/.test(library.id))).toBe(true);
  });
});

describe("fetchRecentItems", () => {
  it("maps entries and filters by the since cutoff", async () => {
    mockFetch.mockResolvedValueOnce(xmlResponse(RECENT_FEED));

    const items = await bookloreAdapter.fetchRecentItems(config, {
      since: new Date("2026-01-10T00:00:00Z"),
    });

    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({
      externalId: "urn:uuid:book-new",
      kind: "book",
      title: "New Book",
      subtitle: "Someone Else",
      overview: "A newer book.",
      contentLabel: "Ebook",
      posterUrl: "http://booklore.local:6060/api/v1/opds/cover/book-new",
      // No rel="alternate"/"self" link on this entry, so externalUrl falls
      // back to the library root built from baseUrl (no publicUrl here).
      externalUrl: "http://booklore.local:6060",
    });
    expect(items[0]?.releaseDate?.getFullYear()).toBe(2020);
    // Read as the text "2020", not the number (#426).
    expect(typeof items[0]?.title).toBe("string");
  });

  describe("externalUrl", () => {
    const feedWithPermalink = (linkTag: string) => `<?xml version="1.0" encoding="UTF-8"?>
<feed xmlns="http://www.w3.org/2005/Atom">
  <id>urn:uuid:recent</id>
  <title>Recently Added</title>
  <updated>2026-01-20T00:00:00Z</updated>
  <entry>
    <title>Linked Book</title>
    <id>urn:uuid:book-linked</id>
    <updated>2026-01-15T00:00:00Z</updated>
    ${linkTag}
  </entry>
</feed>`;

    it("prefers rel=\"alternate\" over rel=\"self\" and resolves it against baseUrl", async () => {
      mockFetch.mockResolvedValueOnce(
        xmlResponse(
          feedWithPermalink(
            `<link rel="self" href="/api/v1/opds/entry/book-linked"/>` +
              `<link rel="alternate" href="/reader/book-linked" type="text/html"/>`,
          ),
        ),
      );

      const items = await bookloreAdapter.fetchRecentItems(config, { since: new Date(0) });

      expect(items[0]?.externalUrl).toBe("http://booklore.local:6060/reader/book-linked");
    });

    it("falls back to rel=\"self\" when there's no rel=\"alternate\"", async () => {
      mockFetch.mockResolvedValueOnce(
        xmlResponse(feedWithPermalink(`<link rel="self" href="/api/v1/opds/entry/book-linked"/>`)),
      );

      const items = await bookloreAdapter.fetchRecentItems(config, { since: new Date(0) });

      expect(items[0]?.externalUrl).toBe("http://booklore.local:6060/api/v1/opds/entry/book-linked");
    });

    it("rebases the permalink onto publicUrl's origin instead of baseUrl's when configured", async () => {
      mockFetch.mockResolvedValueOnce(
        xmlResponse(feedWithPermalink(`<link rel="alternate" href="/reader/book-linked" type="text/html"/>`)),
      );

      const publicConfig: SourceConnectionConfig = {
        ...config,
        publicUrl: "https://books.example.com",
      };
      const items = await bookloreAdapter.fetchRecentItems(publicConfig, { since: new Date(0) });

      expect(items[0]?.externalUrl).toBe("https://books.example.com/reader/book-linked");
    });

    it("falls back to the (public, when configured) library root when the entry has no permalink at all", async () => {
      mockFetch.mockResolvedValueOnce(xmlResponse(RECENT_FEED));

      const publicConfig: SourceConnectionConfig = {
        ...config,
        publicUrl: "https://books.example.com",
      };
      const items = await bookloreAdapter.fetchRecentItems(publicConfig, {
        since: new Date("2026-01-10T00:00:00Z"),
      });

      expect(items[0]?.externalUrl).toBe("https://books.example.com");
    });

    // Regression test: an OPDS entry's own <link> is untrusted content
    // from the source server itself. Handlebars' default {{}} escaping
    // (used to render {{externalUrl}} in a sent email) only guards
    // markup-relevant characters, not URL schemes — a compromised/
    // malicious feed handing back a javascript:/data: href must be caught
    // here, not left to the template layer.
    it("falls back to the library root instead of propagating a javascript: permalink href", async () => {
      mockFetch.mockResolvedValueOnce(
        xmlResponse(feedWithPermalink(`<link rel="alternate" href="javascript:alert(1)" type="text/html"/>`)),
      );

      const items = await bookloreAdapter.fetchRecentItems(config, { since: new Date(0) });

      expect(items[0]?.externalUrl).toBe("http://booklore.local:6060");
    });

    it("falls back to the library root instead of propagating a data: permalink href", async () => {
      mockFetch.mockResolvedValueOnce(
        xmlResponse(
          feedWithPermalink(`<link rel="alternate" href="data:text/html,&lt;script&gt;" type="text/html"/>`),
        ),
      );

      const items = await bookloreAdapter.fetchRecentItems(config, { since: new Date(0) });

      expect(items[0]?.externalUrl).toBe("http://booklore.local:6060");
    });

    it("leaves an absolute permalink pointing at a genuinely different host untouched, rather than force-rebasing it", async () => {
      mockFetch.mockResolvedValueOnce(
        xmlResponse(
          feedWithPermalink(
            `<link rel="alternate" href="https://publisher.example.com/books/linked" type="text/html"/>`,
          ),
        ),
      );

      const publicConfig: SourceConnectionConfig = {
        ...config,
        publicUrl: "https://books.example.com",
      };
      const items = await bookloreAdapter.fetchRecentItems(publicConfig, { since: new Date(0) });

      expect(items[0]?.externalUrl).toBe("https://publisher.example.com/books/linked");
    });

    it("republishes an absolute permalink onto publicUrl when it points at baseUrl's own origin", async () => {
      mockFetch.mockResolvedValueOnce(
        xmlResponse(
          feedWithPermalink(
            `<link rel="alternate" href="http://booklore.local:6060/reader/book-linked" type="text/html"/>`,
          ),
        ),
      );

      const publicConfig: SourceConnectionConfig = {
        ...config,
        publicUrl: "https://books.example.com",
      };
      const items = await bookloreAdapter.fetchRecentItems(publicConfig, { since: new Date(0) });

      expect(items[0]?.externalUrl).toBe("https://books.example.com/reader/book-linked");
    });
  });

  it("labels a comic acquisition link as Comic and falls back to Book with no acquisition link", async () => {
    const comicFeed = `<?xml version="1.0" encoding="UTF-8"?>
<feed xmlns="http://www.w3.org/2005/Atom">
  <id>urn:uuid:recent</id>
  <title>Recently Added</title>
  <updated>2026-01-20T00:00:00Z</updated>
  <entry>
    <title>Some Comic</title>
    <id>urn:uuid:comic-1</id>
    <updated>2026-01-15T00:00:00Z</updated>
    <link rel="http://opds-spec.org/acquisition" href="/download/comic-1" type="application/vnd.comicbook+zip"/>
  </entry>
  <entry>
    <title>Untyped Entry</title>
    <id>urn:uuid:untyped-1</id>
    <updated>2026-01-16T00:00:00Z</updated>
  </entry>
</feed>`;
    mockFetch.mockResolvedValueOnce(xmlResponse(comicFeed));

    const items = await bookloreAdapter.fetchRecentItems(config, { since: new Date(0) });

    expect(items.find((item) => item.externalId === "urn:uuid:comic-1")?.contentLabel).toBe("Comic");
    expect(items.find((item) => item.externalId === "urn:uuid:untyped-1")?.contentLabel).toBe("Book");
  });

  it("prefers the full image link over the thumbnail when both are present", async () => {
    const feedWithBoth = `<?xml version="1.0" encoding="UTF-8"?>
<feed xmlns="http://www.w3.org/2005/Atom">
  <id>urn:uuid:recent</id>
  <title>Recently Added</title>
  <updated>2026-01-20T00:00:00Z</updated>
  <entry>
    <title>Book With Both</title>
    <id>urn:uuid:book-both</id>
    <updated>2026-01-15T00:00:00Z</updated>
    <link rel="http://opds-spec.org/image/thumbnail" href="/thumb/book-both"/>
    <link rel="http://opds-spec.org/image" href="/full/book-both"/>
  </entry>
</feed>`;
    mockFetch.mockResolvedValueOnce(xmlResponse(feedWithBoth));

    const items = await bookloreAdapter.fetchRecentItems(config, { since: new Date(0) });

    expect(items[0]?.posterUrl).toBe("http://booklore.local:6060/full/book-both");
  });

  it("returns nothing when mediaKinds excludes book", async () => {
    const items = await bookloreAdapter.fetchRecentItems(config, {
      since: new Date(0),
      mediaKinds: ["movie"],
    });

    expect(items).toEqual([]);
    expect(mockFetch).not.toHaveBeenCalled();
  });

  describe("BookOrbit's own feed", () => {
    // Shaped like BookOrbit's real /api/v1/opds/recent entries: an id of
    // urn:bookorbit:book:<id>, no rel="alternate" or rel="self", and one
    // acquisition link per file, typed by format.
    const entry = (id: number, title: string, files: string[]) => `
  <entry>
    <title>${title}</title>
    <id>urn:bookorbit:book:${id}</id>
    <updated>2026-01-15T00:00:00Z</updated>
    ${id === 7 ? '<content type="text">A synopsis from BookOrbit.</content>' : '<content type="text"/>'}
    ${files.map((type, i) => `<link rel="http://opds-spec.org/acquisition" href="/api/v1/opds/${id}/download?fileId=${i}" type="${type}"/>`).join("")}
  </entry>`;
    const feed = `<?xml version="1.0" encoding="UTF-8"?>
<feed xmlns="http://www.w3.org/2005/Atom">
  <id>urn:bookorbit:recent</id>
  <title>Recent Books</title>
  <updated>2026-01-20T00:00:00Z</updated>
  ${entry(7, "Ebook", ["application/epub+zip"])}
  ${entry(8, "Audiobook", ["audio/mp4"])}
  ${entry(9, "Both", ["application/epub+zip", "audio/mpeg"])}
</feed>`;
    const publicConfig = { ...config, publicUrl: "https://books.example.com" };

    it("shows audio-only items as audiobooks, and keeps a book with an ebook a book", async () => {
      mockFetch.mockResolvedValueOnce(xmlResponse(feed));
      const items = await bookOrbitAdapter.fetchRecentItems(publicConfig, { since: new Date(0) });
      expect(items.map((item) => [item.title, item.kind, item.contentLabel])).toEqual([
        ["Ebook", "book", "Ebook"],
        ["Audiobook", "audiobook", "Audiobook"],
        ["Both", "book", "Ebook + audio"],
      ]);
    });

    it("reads the synopsis from <content>, where BookOrbit puts it", async () => {
      mockFetch.mockResolvedValueOnce(xmlResponse(feed));
      const items = await bookOrbitAdapter.fetchRecentItems(publicConfig, { since: new Date(0) });
      expect(items.map((item) => item.overview)).toEqual(["A synopsis from BookOrbit.", undefined, undefined]);
    });

    it("links each item to its own page at the public URL", async () => {
      mockFetch.mockResolvedValueOnce(xmlResponse(feed));
      const items = await bookOrbitAdapter.fetchRecentItems(publicConfig, { since: new Date(0) });
      expect(items.map((item) => item.externalUrl)).toEqual([
        "https://books.example.com/book/7",
        "https://books.example.com/book/8",
        "https://books.example.com/book/9",
      ]);
    });

    it("links BookLore and Grimmory books the same way", async () => {
      mockFetch.mockResolvedValueOnce(
        xmlResponse(feed.replaceAll("urn:bookorbit:book:", "urn:booklore:book:")),
      );
      const items = await grimmoryAdapter.fetchRecentItems(config, { since: new Date(0) });
      expect(items[0]?.externalUrl).toBe("http://booklore.local:6060/book/7");
    });

    it("keeps only the kinds a newsletter asks for", async () => {
      mockFetch.mockResolvedValueOnce(xmlResponse(feed));
      const items = await bookOrbitAdapter.fetchRecentItems(publicConfig, {
        since: new Date(0),
        mediaKinds: ["audiobook"],
      });
      expect(items.map((item) => item.title)).toEqual(["Audiobook"]);
    });
  });

  it("passes the requested limit through as the size param", async () => {
    mockFetch.mockResolvedValueOnce(xmlResponse(RECENT_FEED));

    await bookloreAdapter.fetchRecentItems(config, { since: new Date(0), limit: 10 });

    const [url] = mockFetch.mock.calls[0] as [string, RequestInit];
    expect(new URL(url).searchParams.get("size")).toBe("10");
  });
});

describe("fetchImageBytes", () => {
  it("fetches the item's posterUrl with Basic Auth and returns its bytes and content type", async () => {
    mockFetch.mockResolvedValueOnce({
      ok: true,
      status: 200,
      headers: new Headers({ "content-type": "image/jpeg" }),
      arrayBuffer: async () => new Uint8Array([1, 2, 3]).buffer,
    });

    const result = await bookloreAdapter.fetchImageBytes!(config, {
      id: "1",
      externalId: "1",
      kind: "book",
      title: "A Book",
      addedAt: new Date(),
      posterUrl: "http://booklore.local:6060/api/v1/opds/cover/1",
    });

    expect(result).toEqual({ data: new Uint8Array([1, 2, 3]), contentType: "image/jpeg" });
    const [, init] = mockFetch.mock.calls[0] as [string, RequestInit];
    const expectedAuth = `Basic ${Buffer.from("admin:secret").toString("base64")}`;
    expect((init.headers as Record<string, string>).Authorization).toBe(expectedAuth);
  });

  it("returns null when the item has no posterUrl", async () => {
    const result = await bookloreAdapter.fetchImageBytes!(config, {
      id: "1",
      externalId: "1",
      kind: "book",
      title: "A Book",
      addedAt: new Date(),
    });

    expect(result).toBeNull();
    expect(mockFetch).not.toHaveBeenCalled();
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
  it("pages the OPDS feed until it has everything in the window", async () => {
    mockFetch.mockImplementation(async (input: string) => {
      const url = new URL(input);
      const page = Number(url.searchParams.get("page"));
      const size = Number(url.searchParams.get("size"));
      const entries = pagedSlice((page - 1) * size, size)
        .map(
          (n) =>
            `<entry><title>Book ${n}</title><id>urn:bookorbit:book:${n}</id><updated>${pagedAt(n).toISOString()}</updated></entry>`,
        )
        .join("");
      return xmlResponse(`<?xml version="1.0"?><feed xmlns="http://www.w3.org/2005/Atom"><id>r</id><title>Recent</title>${entries}</feed>`);
    });

    const items = await bookOrbitAdapter.fetchRecentItems(config, { since: pagedSince });

    expect(items).toHaveLength(PAGED_TOTAL);
    const pages = mockFetch.mock.calls.map(([input]) => new URL(input as string).searchParams.get("page"));
    expect(pages).toEqual(["1", "2"]);
  });
});

// #543: the shape of BookOrbit's /api/v1/opds/libraries and a library's
// /api/v1/opds/catalog?libraryId=<n>, from a BookOrbit server's real feeds
// (titles changed). BookLore and Grimmory link libraries the same way.
const LIBRARIES_FEED = `<?xml version="1.0" encoding="UTF-8"?>
<feed xmlns="http://www.w3.org/2005/Atom"
      xmlns:dc="http://purl.org/dc/terms/"
      xmlns:opds="http://opds-spec.org/2010/catalog"
      xmlns:opensearch="http://a9.com/-/spec/opensearch/1.1/">
  <title>Libraries</title>
  <id>urn:bookorbit:libraries</id>
  <updated>2026-12-18T17:59:46.853Z</updated>
  <link rel="self" href="/api/v1/opds/libraries" type="application/atom+xml;profile=opds-catalog;kind=navigation"/>
<entry>
  <title>Books</title>
  <id>urn:bookorbit:library:1</id>
  <updated>2026-12-18T17:59:46.853Z</updated>
  <content type="text">5295 books</content>
  <link rel="subsection" href="/api/v1/opds/catalog?libraryId=1" type="application/atom+xml;profile=opds-catalog;kind=acquisition"/>
</entry>
<entry>
  <title>Comics</title>
  <id>urn:bookorbit:library:4</id>
  <updated>2026-12-18T17:59:46.853Z</updated>
  <content type="text">1000 books</content>
  <link rel="subsection" href="/api/v1/opds/catalog?libraryId=4" type="application/atom+xml;profile=opds-catalog;kind=acquisition"/>
</entry>
<entry>
  <title>Audiobooks</title>
  <id>urn:bookorbit:library:5</id>
  <updated>2026-12-18T17:59:46.853Z</updated>
  <content type="text">560 books</content>
  <link rel="subsection" href="/api/v1/opds/catalog?libraryId=5" type="application/atom+xml;profile=opds-catalog;kind=acquisition"/>
</entry>
</feed>`;

function catalogEntry(id: number, title: string, updated: string, type = "application/epub+zip") {
  return `<entry>
  <title>${title}</title>
  <id>urn:bookorbit:book:${id}</id>
  <updated>${updated}</updated>
  <author><name>An Author</name></author>
  <content type="text"/>
  <link rel="http://opds-spec.org/image" href="/api/v1/opds/${id}/cover?t=1.abc" type="image/jpeg"/>
  <link rel="http://opds-spec.org/acquisition" href="/api/v1/opds/${id}/download?fileId=${id}" type="${type}" title="EPUB"/>
</entry>`;
}

function catalogFeed(libraryId: string, entries: string[]) {
  return `<?xml version="1.0" encoding="UTF-8"?>
<feed xmlns="http://www.w3.org/2005/Atom" xmlns:opensearch="http://a9.com/-/spec/opensearch/1.1/">
  <title>Catalog</title>
  <id>urn:bookorbit:catalog:libraryId:${libraryId}</id>
  <updated>2026-12-18T18:02:20.315Z</updated>
  <opensearch:totalResults>${entries.length}</opensearch:totalResults>
  <link rel="self" href="/api/v1/opds/catalog?libraryId=${libraryId}&amp;page=1&amp;size=100" type="application/atom+xml;profile=opds-catalog;kind=acquisition"/>
${entries.join("\n")}
</feed>`;
}

describe("choosing libraries (#543)", () => {
  const since = new Date("2026-12-11T00:00:00Z");
  const catalogs: Record<string, string[]> = {
    "1": [
      catalogEntry(5876, "New Novel", "2026-12-17T19:54:31.823Z"),
      catalogEntry(5865, "Another New Novel", "2026-12-15T19:52:15.944Z"),
      catalogEntry(5001, "Old Novel", "2026-09-09T19:52:15.939Z"),
    ],
    "4": [catalogEntry(6100, "New Comic", "2026-12-16T10:00:00Z", "application/vnd.comicbook+zip")],
    "5": [catalogEntry(7000, "New Audiobook", "2026-12-14T10:00:00Z", "audio/mp4")],
  };

  function serveBookOrbit() {
    mockFetch.mockImplementation(async (input: string | URL) => {
      const url = new URL(String(input));
      if (url.pathname === "/api/v1/opds/libraries") return xmlResponse(LIBRARIES_FEED);
      if (url.pathname === "/api/v1/opds/catalog") {
        const id = url.searchParams.get("libraryId")!;
        return xmlResponse(catalogFeed(id, url.searchParams.get("page") === "1" ? (catalogs[id] ?? []) : []));
      }
      throw new Error(`unexpected ${url}`);
    });
  }
  const requested = () => mockFetch.mock.calls.map(([input]) => new URL(String(input)));

  it("lets a newsletter choose libraries", () => {
    expect(bookOrbitAdapter.capabilities.supportsLibraryChoice).toBe(true);
  });

  it("reads only the chosen libraries' catalogs, newest first, back to the window", async () => {
    serveBookOrbit();
    const items = await bookOrbitAdapter.fetchRecentItems(config, {
      since,
      libraryIds: ["1", "5"],
    });

    expect(items.map((item) => item.title)).toEqual(["New Novel", "Another New Novel", "New Audiobook"]);
    expect(items.find((item) => item.title === "New Audiobook")?.kind).toBe("audiobook");
    const catalogIds = requested()
      .filter((url) => url.pathname === "/api/v1/opds/catalog")
      .map((url) => url.searchParams.get("libraryId"));
    expect(new Set(catalogIds)).toEqual(new Set(["1", "5"]));
    expect(requested().some((url) => url.pathname === "/api/v1/opds/recent")).toBe(false);
  });

  it("reads /recent, as before, when no library is chosen", async () => {
    mockFetch.mockResolvedValueOnce(xmlResponse(RECENT_FEED));
    await bookOrbitAdapter.fetchRecentItems(config, { since: new Date("2026-01-10T00:00:00Z"), libraryIds: [] });
    expect(requested().map((url) => url.pathname)).toEqual(["/api/v1/opds/recent"]);
  });

  it("skips a chosen library that's no longer there", async () => {
    serveBookOrbit();
    const items = await bookOrbitAdapter.fetchRecentItems(config, {
      since,
      libraryIds: ["4", "99"],
    });
    expect(items.map((item) => item.title)).toEqual(["New Comic"]);
  });

  it("reads nothing when none of the chosen libraries is left", async () => {
    serveBookOrbit();
    const items = await bookOrbitAdapter.fetchRecentItems(config, { since, libraryIds: ["99"] });
    expect(items).toEqual([]);
  });

  it("builds every catalog request on the source's own address, whatever the feed links to", async () => {
    mockFetch.mockImplementation(async (input: string | URL) => {
      const url = new URL(String(input));
      if (url.pathname === "/api/v1/opds/libraries") {
        return xmlResponse(
          LIBRARIES_FEED.replace("/api/v1/opds/catalog?libraryId=1", "https://evil.example/api/v1/opds/catalog?libraryId=1"),
        );
      }
      return xmlResponse(catalogFeed("1", []));
    });
    await bookOrbitAdapter.fetchRecentItems(config, { since, libraryIds: ["1"] });
    expect(requested().every((url) => url.origin === "http://booklore.local:6060")).toBe(true);
  });

  it("offers the libraries by the ids fetchRecentItems reads", async () => {
    serveBookOrbit();
    const libraries = await bookOrbitAdapter.listLibraries(config);
    expect(libraries.map((library) => library.id)).toEqual(["1", "4", "5"]);
    mockFetch.mockClear();
    const items = await bookOrbitAdapter.fetchRecentItems(config, { since, libraryIds: ["4"] });
    expect(items.map((item) => item.title)).toEqual(["New Comic"]);
  });

  it("pages a big library until it reaches older books", async () => {
    const newest = Date.parse("2026-12-17T00:00:00Z");
    mockFetch.mockImplementation(async (input: string | URL) => {
      const url = new URL(String(input));
      if (url.pathname === "/api/v1/opds/libraries") return xmlResponse(LIBRARIES_FEED);
      const page = Number(url.searchParams.get("page"));
      const size = Number(url.searchParams.get("size"));
      // An hour apart, newest first: 150 inside the window, then older ones.
      const entries = Array.from({ length: size }, (_, i) => (page - 1) * size + i).map((n) =>
        catalogEntry(10000 - n, `Comic ${n}`, new Date(newest - n * 3_600_000).toISOString()),
      );
      return xmlResponse(catalogFeed("4", entries));
    });
    const items = await bookOrbitAdapter.fetchRecentItems(config, {
      since: new Date(newest - 149.5 * 3_600_000),
      libraryIds: ["4"],
    });
    expect(items).toHaveLength(150);
    expect(requested().filter((url) => url.pathname === "/api/v1/opds/catalog")).toHaveLength(2);
  });
});
