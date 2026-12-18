import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { createDb, runMigrations, type Db } from "@latestarr/db";
import { afterEach, describe, expect, it, vi } from "vitest";
import { buildApp } from "./app.js";
import { logger } from "./logger.js";
import {
  CHECK_INTERVAL_MS,
  MAX_RESPONSE_BYTES,
  isNewerVersion,
  SECURITY_MARKER,
  toLatestRelease,
  UpdateChecker,
  updateCheckEnabled,
} from "./update-check.js";

const release = (overrides: Record<string, unknown> = {}) => ({
  tag_name: "v0.13.2",
  draft: false,
  prerelease: false,
  published_at: "2026-12-10T18:00:00Z",
  html_url: "https://evil.example/phish",
  body: "## Patch Changes\n\n- Fixed things.",
  ...overrides,
});

function fakeFetch(answer: () => Response | Promise<Response>) {
  return vi.fn(async (..._args: Parameters<typeof fetch>) => answer());
}

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

describe("isNewerVersion", () => {
  it("compares X.Y.Z numerically, with or without a v", () => {
    expect(isNewerVersion("0.13.2", "0.13.1")).toBe(true);
    expect(isNewerVersion("v0.14.0", "0.13.9")).toBe(true);
    expect(isNewerVersion("0.13.10", "0.13.9")).toBe(true);
    expect(isNewerVersion("1.0.0", "0.99.99")).toBe(true);
    expect(isNewerVersion("0.13.1", "0.13.1")).toBe(false);
    expect(isNewerVersion("0.13.0", "0.13.1")).toBe(false);
  });

  it("treats anything that isn't X.Y.Z as not newer", () => {
    for (const odd of ["0.14.0-rc.1", "latest", "", "0.14", "99999.0.0", "1.0.0.0"]) {
      expect(isNewerVersion(odd, "0.13.1"), odd).toBe(false);
    }
    expect(isNewerVersion("0.14.0", "dev")).toBe(false);
  });
});

describe("updateCheckEnabled", () => {
  it("is on unless LATESTARR_UPDATE_CHECK says off", () => {
    expect(updateCheckEnabled({})).toBe(true);
    expect(updateCheckEnabled({ LATESTARR_UPDATE_CHECK: "true" })).toBe(true);
    expect(updateCheckEnabled({ LATESTARR_UPDATE_CHECK: "" })).toBe(true);
    for (const off of ["false", "FALSE", " 0 ", "off", "no"]) {
      expect(updateCheckEnabled({ LATESTARR_UPDATE_CHECK: off }), off).toBe(false);
    }
  });
});

describe("toLatestRelease", () => {
  it("keeps only the version, date, a fixed URL and the security flag", () => {
    expect(toLatestRelease(release())).toEqual({
      version: "0.13.2",
      publishedAt: "2026-12-10T18:00:00Z",
      url: "https://github.com/jshields-ca/LatestArr/releases/tag/v0.13.2",
      security: false,
    });
  });

  it("marks a security release only by the hidden marker", () => {
    expect(toLatestRelease(release({ body: `${SECURITY_MARKER}\n\n- Fixed a thing.` }))?.security).toBe(true);
    expect(toLatestRelease(release({ body: "- **Security:** a dev-only advisory" }))?.security).toBe(false);
    expect(toLatestRelease(release({ body: null }))?.security).toBe(false);
  });

  it("skips drafts, pre-releases and tags that aren't X.Y.Z", () => {
    expect(toLatestRelease(release({ draft: true }))).toBeNull();
    expect(toLatestRelease(release({ prerelease: true }))).toBeNull();
    expect(toLatestRelease(release({ tag_name: "v0.14.0-rc.1" }))).toBeNull();
    expect(toLatestRelease(release({ tag_name: '0.13.2"><script>' }))).toBeNull();
    expect(toLatestRelease(release({ tag_name: "../../evil" }))).toBeNull();
  });

  it("rejects an answer that isn't shaped like a release", () => {
    expect(toLatestRelease(null)).toBeNull();
    expect(toLatestRelease({ message: "Not Found" })).toBeNull();
    expect(toLatestRelease(release({ published_at: "yesterday" }))).toBeNull();
  });
});

describe("UpdateChecker", () => {
  afterEach(() => vi.useRealTimers());

  it("asks GitHub's fixed URL with a generic User-Agent and nothing identifying", async () => {
    const fetch = fakeFetch(() => json(release()));
    const checker = new UpdateChecker({ current: "0.13.1", enabled: true, logger, fetch });
    await checker.check();
    expect(fetch).toHaveBeenCalledTimes(1);
    const [url, init] = fetch.mock.calls[0]!;
    expect(url).toBe("https://api.github.com/repos/jshields-ca/LatestArr/releases/latest");
    const headers = init?.headers as Record<string, string>;
    expect(headers["User-Agent"]).toBe("LatestArr-update-check");
    expect(JSON.stringify(init)).not.toContain("0.13.1");
    expect(init?.redirect).toBe("error");
    expect(checker.status()).toMatchObject({
      enabled: true,
      current: "0.13.1",
      updateAvailable: true,
      latest: { version: "0.13.2", security: false },
    });
  });

  it("reports no update when the latest release is the running one, or older", async () => {
    const same = new UpdateChecker({ current: "0.13.2", enabled: true, logger, fetch: fakeFetch(() => json(release())) });
    await same.check();
    expect(same.status()).toMatchObject({ updateAvailable: false, latest: { version: "0.13.2" } });
    const newer = new UpdateChecker({ current: "0.14.0", enabled: true, logger, fetch: fakeFetch(() => json(release())) });
    await newer.check();
    expect(newer.status().updateAvailable).toBe(false);
  });

  it("keeps the last good answer when a check fails", async () => {
    let answer: () => Response = () => json(release());
    const checker = new UpdateChecker({ current: "0.13.1", enabled: true, logger, fetch: fakeFetch(() => answer()) });
    await checker.check();
    const before = checker.status();

    for (const failure of [
      () => json({ message: "API rate limit exceeded" }, 403),
      () => new Response("not json", { status: 200 }),
      () => json(release({ body: "x".repeat(MAX_RESPONSE_BYTES) })),
      () => json({ tag_name: "nonsense", draft: false, prerelease: false, published_at: null }),
      () => {
        throw new TypeError("fetch failed");
      },
    ]) {
      answer = failure;
      await expect(checker.check()).resolves.toBeUndefined();
      expect(checker.status()).toEqual(before);
    }
  });

  it("makes no request at all when the check is off", async () => {
    vi.useFakeTimers();
    const fetch = fakeFetch(() => json(release()));
    const checker = new UpdateChecker({ current: "0.13.1", enabled: false, logger, fetch });
    checker.start();
    await checker.check();
    await vi.advanceTimersByTimeAsync(CHECK_INTERVAL_MS * 2);
    expect(fetch).not.toHaveBeenCalled();
    expect(checker.status()).toEqual({ enabled: false, current: "0.13.1", latest: null, updateAvailable: false, checkedAt: null });
  });

  it("checks at start and then once a day", async () => {
    vi.useFakeTimers();
    const fetch = fakeFetch(() => json(release()));
    const checker = new UpdateChecker({ current: "0.13.1", enabled: true, logger, fetch });
    checker.start();
    checker.start();
    await vi.advanceTimersByTimeAsync(0);
    expect(fetch).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(CHECK_INTERVAL_MS - 1000);
    expect(fetch).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(1000);
    expect(fetch).toHaveBeenCalledTimes(2);
    checker.stop();
    await vi.advanceTimersByTimeAsync(CHECK_INTERVAL_MS);
    expect(fetch).toHaveBeenCalledTimes(2);
  });
});

describe("GET /api/update", () => {
  let dir: string;
  let db: Db;

  afterEach(() => {
    db?.$client.close();
    if (dir && existsSync(dir)) rmSync(dir, { recursive: true, force: true });
  });

  async function setup(updates?: UpdateChecker) {
    dir = mkdtempSync(path.join(tmpdir(), "latestarr-update-test-"));
    db = createDb(path.join(dir, "test.db"));
    runMigrations(db);
    const app = await buildApp(db, undefined, { updates });
    await app.inject({
      method: "POST",
      url: "/api/auth/bootstrap",
      payload: { email: "admin@example.com", password: "a-very-long-password", displayName: "Admin" },
    });
    const cookieOf = async (email: string, password: string) => {
      const response = await app.inject({ method: "POST", url: "/api/auth/login", payload: { email, password } });
      const raw = response.headers["set-cookie"];
      const header = Array.isArray(raw) ? raw[0] : raw;
      return decodeURIComponent(/latestarr_session=([^;]+)/.exec(String(header))![1]!);
    };
    return { app, admin: await cookieOf("admin@example.com", "a-very-long-password"), cookieOf };
  }

  it("is for signed-in admins only", async () => {
    const checker = new UpdateChecker({ current: "0.13.1", enabled: true, logger, fetch: fakeFetch(() => json(release())) });
    await checker.check();
    const { app, admin, cookieOf } = await setup(checker);

    expect((await app.inject({ method: "GET", url: "/api/update" })).statusCode).toBe(401);

    await app.inject({
      method: "POST",
      url: "/api/users",
      cookies: { latestarr_session: admin },
      payload: { email: "ed@example.com", displayName: "Ed", password: "temporary-password-1", role: "editor" },
    });
    const editor = await cookieOf("ed@example.com", "temporary-password-1");
    await app.inject({
      method: "PATCH",
      url: "/api/auth/me",
      cookies: { latestarr_session: editor },
      payload: { currentPassword: "temporary-password-1", newPassword: "eds-own-password" },
    });
    const refused = await app.inject({ method: "GET", url: "/api/update", cookies: { latestarr_session: editor } });
    expect(refused.statusCode).toBe(403);
    expect(refused.json()).toMatchObject({ code: "role_required", role: "admin" });

    const allowed = await app.inject({ method: "GET", url: "/api/update", cookies: { latestarr_session: admin } });
    expect(allowed.statusCode).toBe(200);
    expect(allowed.json()).toMatchObject({ updateAvailable: true, latest: { version: "0.13.2" } });
    // /api/version stays as it was: public, and the version only.
    expect((await app.inject({ method: "GET", url: "/api/version" })).json()).toEqual({ version: expect.any(String) });
    await app.close();
  });

  it("reports the check as off when the app isn't given one", async () => {
    const { app, admin } = await setup();
    const response = await app.inject({ method: "GET", url: "/api/update", cookies: { latestarr_session: admin } });
    expect(response.json()).toMatchObject({ enabled: false, latest: null, updateAvailable: false });
    await app.close();
  });
});

describe("turning the check on and off from App settings (#496)", () => {
  it("checks at once when turned on, and forgets the answer when turned off", async () => {
    const fetch = fakeFetch(() => json(release()));
    const checker = new UpdateChecker({ current: "0.13.1", enabled: false, logger, fetch });
    checker.start();
    expect(fetch).not.toHaveBeenCalled();

    checker.setEnabled(true);
    await vi.waitFor(() => expect(checker.status().latest?.version).toBe("0.13.2"));
    expect(checker.status()).toMatchObject({ enabled: true, updateAvailable: true });

    checker.setEnabled(false);
    expect(checker.status()).toMatchObject({ enabled: false, latest: null, updateAvailable: false });
    checker.stop();
  });
});
