import type { SourceConnectionConfig } from "@latestarr/adapter-core";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { clearRefreshes, completeOAuthSignIn, pleyAdapter } from "./pley-adapter.js";
import { clearProofs, serverProof } from "./pley-client.js";

const mockFetch = vi.fn();
const proofKey = Buffer.alloc(32, 7).toString("base64url");

const config: SourceConnectionConfig = {
  baseUrl: "http://pley.lan:7539/",
  publicUrl: "https://pley.example.com",
  credentials: { token: "tok", username: "jo", serverId: "srv1", proofId: "s1", proofKey },
};

const since = new Date("2026-12-01T00:00:00Z");
const at = (iso: string) => Date.parse(iso) / 1000;

const libraries = [
  { id: 1, name: "Movies", kind: "movies" },
  { id: 2, name: "TV", kind: "shows" },
  { id: 3, name: "Music", kind: "music" },
  { id: 4, name: "Audiobooks", kind: "audiobooks" },
];

const movies = [
  {
    id: 10,
    library_id: 1,
    kind: "movie",
    title: "Heat",
    added_at: at("2026-12-10T00:00:00Z"),
    summary: "A heist.",
    release_date: "1995-12-15",
    duration_ms: 170 * 60_000,
    rating: 8.3,
    poster_url: "/api/items/10/images/poster?v=1",
  },
  { id: 11, library_id: 1, kind: "movie", title: "Old", added_at: at("2026-11-01T00:00:00Z") },
];

// Sorted as Pley sorts shows: by their newest episode.
const shows = [
  { id: 20, library_id: 2, kind: "show", title: "Night Shift", added_at: at("2024-01-01T00:00:00Z"), poster_url: "/api/items/20/images/poster?v=2" },
  { id: 30, library_id: 2, kind: "show", title: "Old Show", added_at: at("2020-01-01T00:00:00Z") },
  { id: 40, library_id: 2, kind: "show", title: "Never Read", added_at: at("2019-01-01T00:00:00Z") },
];

function episode(id: number, season: number, showId: number, index: number, added: string) {
  return {
    id,
    library_id: 2,
    kind: "episode",
    title: `Episode ${index}`,
    index,
    parent_id: season,
    parent_index: season === 21 ? 1 : 2,
    grandparent_id: showId,
    grandparent_title: showId === 20 ? "Night Shift" : "Old Show",
    added_at: at(added),
    duration_ms: 45 * 60_000,
    summary: `Summary ${index}`,
  };
}

const children: Record<number, unknown[]> = {
  20: [
    { id: 21, kind: "season", title: "Season 1", index: 1, added_at: 0 },
    { id: 22, kind: "season", title: "Season 2", index: 2, added_at: 0 },
  ],
  21: [episode(201, 21, 20, 1, "2024-01-01T00:00:00Z")],
  22: [episode(221, 22, 20, 1, "2026-12-05T00:00:00Z"), episode(222, 22, 20, 2, "2026-12-12T00:00:00Z")],
  30: [{ id: 31, kind: "season", title: "Season 1", index: 1, added_at: 0 }],
  31: [episode(311, 31, 30, 1, "2025-05-01T00:00:00Z")],
};

const albums = [
  {
    id: 50,
    library_id: 3,
    kind: "album",
    title: "Blue Hour",
    parent_id: 55,
    parent_title: "The Lanterns",
    leaf_count: 11,
    release_date: "2026-01-01",
    added_at: at("2026-12-08T00:00:00Z"),
  },
];

const books = [
  {
    id: 60,
    library_id: 4,
    kind: "audiobook",
    title: "The Long Road",
    authors: ["A. Writer", "B. Writer"],
    duration_ms: 3_600_000,
    added_at: at("2026-12-09T00:00:00Z"),
  },
];

function json(body: unknown, status = 200) {
  return { ok: status >= 200 && status < 300, status, json: async () => body, headers: new Headers() };
}

function route(url: URL) {
  const path = url.pathname;
  if (path === "/api/server" && url.searchParams.has("challenge")) {
    const address = "http://pley.lan:7539";
    return json({ id: "srv1", name: "Home", proof: serverProof(proofKey, "srv1", address, url.searchParams.get("challenge")!), address });
  }
  if (path === "/api/server") return json({ id: "srv1", name: "Home", version: "0.9.0" });
  if (path === "/api/auth/me") return json({ id: 1, username: "jo" });
  if (path === "/api/libraries") return json(libraries);
  if (path === "/api/users") return json([{ id: 1, username: "jo", disabled: false }, { id: 2, username: "gone", disabled: true }, { id: 3, username: "kid", managed: true, disabled: false }]);
  const list = /^\/api\/libraries\/(\d+)\/items$/.exec(path);
  if (list) {
    const offset = Number(url.searchParams.get("offset"));
    const limit = Number(url.searchParams.get("limit"));
    const all = { 1: movies, 2: shows, 3: albums, 4: books }[Number(list[1])] ?? [];
    return json({ total: all.length, items: all.slice(offset, offset + limit) });
  }
  const kids = /^\/api\/items\/(\d+)\/children$/.exec(path);
  if (kids) return json({ items: children[Number(kids[1])] ?? [] });
  if (path === "/api/items/20") return json({ id: 20, kind: "show", title: "Night Shift", tmdb_id: 1399, imdb_id: "tt0944947" });
  if (path === "/api/items/55") return json({ id: 55, kind: "artist", title: "The Lanterns", summary: "A band." });
  return json({ code: "not_found" }, 404);
}

beforeEach(() => {
  clearProofs();
  clearRefreshes();
  mockFetch.mockImplementation(async (url: URL | string) => route(new URL(String(url))));
  vi.stubGlobal("fetch", mockFetch);
});

afterEach(() => {
  vi.unstubAllGlobals();
  mockFetch.mockReset();
});

function paths(): string[] {
  return mockFetch.mock.calls.map(([url]) => {
    const parsed = new URL(String(url));
    return parsed.pathname;
  });
}

describe("pleyAdapter.prepareCredentials", () => {
  it("signs in and keeps the session in place of the password", async () => {
    mockFetch.mockImplementation(async (url: URL) => {
      if (url.pathname === "/api/auth/login") return json({ user: { id: 1, username: "jo" }, token: "tok" });
      return json({ server_id: "srv1", proof_id: "s1", proof_key: proofKey });
    });
    const stored = await pleyAdapter.prepareCredentials!({
      baseUrl: "http://pley.lan:7539",
      credentials: { username: " jo ", password: "pw", code: "123 456" },
    });
    expect(stored).toEqual({ token: "tok", username: "jo", serverId: "srv1", proofId: "s1", proofKey });
    expect(JSON.stringify(stored)).not.toContain("pw");
    expect(JSON.parse(String((mockFetch.mock.calls[0]![1] as RequestInit).body))).toMatchObject({ username: "jo", code: "123456" });
  });

  it("asks for a username and password", async () => {
    await expect(pleyAdapter.prepareCredentials!({ baseUrl: "http://pley.lan", credentials: { username: "jo" } })).rejects.toMatchObject({
      name: "SignInError",
    });
    expect(mockFetch).not.toHaveBeenCalled();
  });
});

describe("pleyAdapter", () => {
  it("tests the connection after the server proves itself", async () => {
    const result = await pleyAdapter.testConnection(config);
    expect(result).toEqual({ ok: true, message: "Signed in as jo", serverInfo: { name: "Home", version: "0.9.0" } });
    expect(paths()[0]).toBe("/api/server");
    const meCall = mockFetch.mock.calls.find(([url]) => new URL(String(url)).pathname === "/api/auth/me")!;
    expect((meCall[1] as RequestInit).headers).toMatchObject({ Authorization: "Bearer tok", "X-Pley-Features": "audiobooks" });
  });

  it("sends nothing with the token when another server answers", async () => {
    mockFetch.mockImplementation(async () => json({ id: "other", name: "Not mine", proof: "x", address: "http://pley.lan:7539" }));
    const result = await pleyAdapter.testConnection(config);
    expect(result.ok).toBe(false);
    expect(result.message).toMatch(/another server answers/);
    for (const [, init] of mockFetch.mock.calls) expect((init as RequestInit).headers).not.toHaveProperty("Authorization");
  });

  it("says a sign-in that ended has to be made again", async () => {
    mockFetch.mockImplementation(async (url: URL) =>
      url.pathname === "/api/auth/me" ? json({ code: "unauthorized" }, 401) : route(url),
    );
    expect((await pleyAdapter.testConnection(config)).message).toMatch(/sign in again/);
  });

  it("lists libraries by the kind of content each holds", async () => {
    expect(await pleyAdapter.listLibraries(config)).toEqual([
      { id: "1", name: "Movies", kind: "movie" },
      { id: "2", name: "TV", kind: "tv_episode" },
      { id: "3", name: "Music", kind: "album" },
      { id: "4", name: "Audiobooks", kind: "audiobook" },
    ]);
  });

  it("lists enabled accounts, which have no email", async () => {
    expect(await pleyAdapter.listUsers!(config)).toEqual([
      { externalId: "1", username: "jo" },
      { externalId: "3", username: "kid" },
    ]);
  });

  it("explains that listing users needs an administrator", async () => {
    mockFetch.mockImplementation(async (url: URL) => (url.pathname === "/api/users" ? json({ code: "forbidden" }, 403) : route(url)));
    await expect(pleyAdapter.listUsers!(config)).rejects.toThrow(/administrator/);
  });

  it("reads what's new in every library, newest first", async () => {
    const items = await pleyAdapter.fetchRecentItems(config, { since });
    expect(items.map((item) => [item.kind, item.title, item.subtitle])).toEqual([
      ["tv_episode", "Night Shift", "S02E02 - Episode 2"],
      ["movie", "Heat", undefined],
      ["audiobook", "The Long Road", "A. Writer, B. Writer"],
      ["album", "Blue Hour", "The Lanterns"],
      ["tv_episode", "Night Shift", "S02E01 - Episode 1"],
    ]);

    const heat = items.find((item) => item.title === "Heat")!;
    expect(heat).toMatchObject({
      id: "10",
      overview: "A heist.",
      releaseDate: new Date("1995-12-15"),
      runtimeMinutes: 170,
      rating: { source: "pley", value: 8.3, scale: 10 },
      posterUrl: "http://pley.lan:7539/api/items/10/images/poster?v=1&w=300",
      externalUrl: "https://pley.example.com/item/10",
    });

    const episode = items[0]!;
    expect(episode).toMatchObject({
      id: "222",
      overview: "Summary 2",
      runtimeMinutes: 45,
      posterUrl: "http://pley.lan:7539/api/items/20/images/poster?v=2&w=300",
      externalUrl: "https://pley.example.com/item/222",
      seasonId: "22",
      seasonUrl: "https://pley.example.com/item/22",
      seriesUrl: "https://pley.example.com/item/20",
    });
    expect(episode.show).toBeUndefined();

    // A year-only album date is left out; the artist's bio fills in.
    expect(items.find((item) => item.kind === "album")).toMatchObject({ trackCount: 11, releaseDate: undefined, overview: "A band." });
    expect(items.find((item) => item.kind === "audiobook")).toMatchObject({ durationSeconds: 3600 });
  });

  it("stops reading shows at the first whose newest episode is older than the window", async () => {
    await pleyAdapter.fetchRecentItems(config, { since, mediaKinds: ["tv_episode"] });
    const read = paths();
    expect(read).toContain("/api/items/31/children");
    expect(read).not.toContain("/api/items/40/children");
    // Movies, music and audiobooks weren't asked for.
    expect(read).not.toContain("/api/libraries/1/items");
  });

  it("reads only the libraries chosen", async () => {
    const items = await pleyAdapter.fetchRecentItems(config, { since, libraryIds: ["3"] });
    expect(items.map((item) => item.title)).toEqual(["Blue Hour"]);
    const albumCall = mockFetch.mock.calls.map(([url]) => new URL(String(url))).find((url) => url.pathname === "/api/libraries/3/items")!;
    expect(albumCall.searchParams.get("kind")).toBe("album");
    expect(albumCall.searchParams.get("sort")).toBe("added");
  });

  it("gives episodes their show's outside IDs when items are listed once across servers (#392)", async () => {
    const items = await pleyAdapter.fetchRecentItems(config, { since, mediaKinds: ["tv_episode"], outsideIds: true });
    expect(items[0]!.show).toEqual({ outsideIds: { imdb: "tt0944947", tmdb: "1399" }, season: 2, episode: 2 });
    // Never a movie's details: those start Pley reading the video ahead.
    expect(paths()).not.toContain("/api/items/10");
  });

  it("fetches a poster with the token", async () => {
    mockFetch.mockImplementation(async (input: URL | string) => {
      const url = new URL(String(input));
      return url.pathname.endsWith("/images/poster")
        ? new Response(new Uint8Array([9]), { headers: { "content-type": "image/jpeg" } })
        : route(url);
    });
    const image = await pleyAdapter.fetchImageBytes!(config, {
      id: "10",
      externalId: "10",
      kind: "movie",
      title: "Heat",
      addedAt: new Date(),
      posterUrl: "http://pley.lan:7539/api/items/10/images/poster?v=1&w=300",
    });
    expect(image).toEqual({ data: new Uint8Array([9]), contentType: "image/jpeg" });
  });

  it("signs out when the source is deleted, and never throws", async () => {
    await pleyAdapter.releaseCredentials!(config);
    const logout = mockFetch.mock.calls.find(([url]) => new URL(String(url)).pathname === "/api/auth/logout")!;
    expect((logout[1] as RequestInit).method).toBe("POST");
    mockFetch.mockRejectedValue(new Error("down"));
    clearProofs();
    await expect(pleyAdapter.releaseCredentials!(config)).resolves.toBeUndefined();
  });
});

// Signed in through Pley's own page (#526): a one-hour access token and a
// refresh token that works once.
describe("pleyAdapter with an OAuth sign-in", () => {
  const grant = (overrides: Record<string, string> = {}) => ({
    accessToken: "at1",
    refreshToken: "rt1",
    expiresAt: String(Date.now() + 30 * 60_000),
    clientId: "https://latestarr.example.com/api/pley/client.json",
    username: "jo",
    serverId: "srv1",
    proofId: "s1",
    proofKey,
    ...overrides,
  });

  // Pley's token endpoint: rt1 -> at2/rt2, rt2 -> at3/rt3, a token used twice ends it.
  function tokenServer(options: { refuseAccess?: string } = {}) {
    const used = new Set<string>();
    mockFetch.mockImplementation(async (input: URL | string, init: RequestInit = {}) => {
      const url = new URL(String(input));
      if (url.pathname === "/api/oauth/token") {
        const form = new URLSearchParams(String(init.body));
        const token = form.get("refresh_token")!;
        if (used.has(token)) return json({ error: "invalid_grant", error_description: "refresh token used again" }, 400);
        used.add(token);
        const n = Number(token.slice(2)) + 1;
        return json({ access_token: `at${n}`, refresh_token: `rt${n}`, expires_in: 3600, server_id: "srv1", proof_id: "s1", proof_key: proofKey });
      }
      if (url.pathname === "/api/oauth/revoke") return json({}, 200);
      const auth = (init.headers as Record<string, string> | undefined)?.Authorization;
      if (auth && auth === `Bearer ${options.refuseAccess}`) return json({ code: "unauthorized" }, 401);
      return route(url);
    });
    return used;
  }

  function tokenCalls() {
    return mockFetch.mock.calls.filter(([url]) => new URL(String(url)).pathname === "/api/oauth/token");
  }

  it("uses the access token while it lasts", async () => {
    tokenServer();
    const config = { baseUrl: "http://pley.lan:7539", credentials: grant() };
    await pleyAdapter.listLibraries(config);
    expect(tokenCalls()).toHaveLength(0);
    const call = mockFetch.mock.calls.find(([url]) => new URL(String(url)).pathname === "/api/libraries")!;
    expect((call[1] as RequestInit).headers).toMatchObject({ Authorization: "Bearer at1" });
  });

  it("renews an expired access token, keeps the new tokens and saves them", async () => {
    tokenServer();
    const saved: Record<string, string>[] = [];
    const config = {
      baseUrl: "http://pley.lan:7539",
      credentials: grant({ expiresAt: String(Date.now() - 1000) }),
      saveCredentials: async (credentials: Record<string, string>) => void saved.push(credentials),
    };
    await pleyAdapter.listLibraries(config);
    expect(new URLSearchParams(String((tokenCalls()[0]![1] as RequestInit).body)).get("client_id")).toBe(grant().clientId);
    expect(saved).toEqual([expect.objectContaining({ accessToken: "at2", refreshToken: "rt2", username: "jo", proofId: "s1" })]);
    expect(config.credentials).toMatchObject({ accessToken: "at2", refreshToken: "rt2" });
    // The refresh token went out only after a fresh proof.
    const paths = mockFetch.mock.calls.map(([url]) => new URL(String(url)).pathname);
    expect(paths.indexOf("/api/server")).toBeLessThan(paths.indexOf("/api/oauth/token"));
  });

  it("refreshes once when two uses hold the same expired token", async () => {
    tokenServer();
    const expired = grant({ expiresAt: String(Date.now() - 1000) });
    const first = { baseUrl: "http://pley.lan:7539", credentials: { ...expired } };
    const second = { baseUrl: "http://pley.lan:7539", credentials: { ...expired } };
    await Promise.all([pleyAdapter.listLibraries(first), pleyAdapter.listLibraries(second)]);
    // And a use that read the credentials before they were saved later.
    const stale = { baseUrl: "http://pley.lan:7539", credentials: { ...expired } };
    await pleyAdapter.listLibraries(stale);
    expect(tokenCalls()).toHaveLength(1);
    expect(stale.credentials.refreshToken).toBe("rt2");
  });

  it("renews and tries again when Pley refuses the access token", async () => {
    tokenServer({ refuseAccess: "at1" });
    const config = { baseUrl: "http://pley.lan:7539", credentials: grant() };
    expect(await pleyAdapter.listLibraries(config)).toHaveLength(4);
    expect(tokenCalls()).toHaveLength(1);
  });

  it("says the sign-in ended when Pley refuses the refresh token", async () => {
    const used = tokenServer();
    used.add("rt1");
    const result = await pleyAdapter.testConnection({ baseUrl: "http://pley.lan:7539", credentials: grant({ expiresAt: "0" }) });
    expect(result).toMatchObject({ ok: false, message: expect.stringMatching(/sign in again/) });
  });

  it("can't list Pley's users", async () => {
    tokenServer();
    await expect(pleyAdapter.listUsers!({ baseUrl: "http://pley.lan:7539", credentials: grant() })).rejects.toThrow(
      /username and password/,
    );
  });

  it("signs the app out when the source is deleted", async () => {
    tokenServer();
    await pleyAdapter.releaseCredentials!({ baseUrl: "http://pley.lan:7539", credentials: grant() });
    const revoke = mockFetch.mock.calls.find(([url]) => new URL(String(url)).pathname === "/api/oauth/revoke")!;
    expect(Object.fromEntries(new URLSearchParams(String((revoke[1] as RequestInit).body)))).toEqual({
      token: "rt1",
      client_id: grant().clientId,
    });
  });

  it("finishes a sign-in from the code Pley sends back", async () => {
    mockFetch.mockImplementation(async (input: URL | string, init: RequestInit = {}) => {
      const url = new URL(String(input));
      if (url.pathname === "/api/oauth/token") {
        expect(Object.fromEntries(new URLSearchParams(String(init.body)))).toEqual({
          grant_type: "authorization_code",
          code: "c0de",
          client_id: "https://latestarr.example.com/api/pley/client.json",
          code_verifier: "v".repeat(43),
          redirect_uri: "https://latestarr.example.com/api/pley/callback",
        });
        return json({ access_token: "at1", refresh_token: "rt1", expires_in: 3600, server_id: "srv1", proof_id: "s1", proof_key: proofKey });
      }
      return route(url);
    });
    const stored = await completeOAuthSignIn("http://pley.lan:7539", {
      code: "c0de",
      verifier: "v".repeat(43),
      clientId: "https://latestarr.example.com/api/pley/client.json",
      redirectUri: "https://latestarr.example.com/api/pley/callback",
    });
    expect(stored).toMatchObject({ accessToken: "at1", refreshToken: "rt1", username: "jo", serverId: "srv1", proofId: "s1" });
  });
});
