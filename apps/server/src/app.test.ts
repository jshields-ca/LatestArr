import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { createDb, runMigrations, type Db } from "@latestarr/db";
import type { FastifyInstance } from "fastify";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { buildApp } from "./app.js";

let dbDir: string;
let db: Db;
let staticRoot: string;

beforeEach(() => {
  dbDir = mkdtempSync(path.join(tmpdir(), "latestarr-app-test-"));
  db = createDb(path.join(dbDir, "test.db"));
  runMigrations(db);

  staticRoot = mkdtempSync(path.join(tmpdir(), "latestarr-static-test-"));
  mkdirSync(path.join(staticRoot, "assets"));
  writeFileSync(path.join(staticRoot, "index.html"), "<html><body>the SPA shell</body></html>");
  writeFileSync(path.join(staticRoot, "assets", "app.js"), "console.log('hi');");
});

afterEach(() => {
  db.$client.close();
  if (existsSync(dbDir)) rmSync(dbDir, { recursive: true, force: true });
  if (existsSync(staticRoot)) rmSync(staticRoot, { recursive: true, force: true });
});

describe("without a staticRoot (default: tests and local dev)", () => {
  let app: FastifyInstance;

  beforeEach(async () => {
    app = await buildApp(db);
  });

  afterEach(async () => {
    await app.close();
  });

  it("returns a plain JSON 404 for an unmatched route", async () => {
    const response = await app.inject({ method: "GET", url: "/some-spa-route" });
    expect(response.statusCode).toBe(404);
    expect(response.json()).toMatchObject({ error: "Not Found" });
  });

  it("exposes the running version, unauthenticated, matching this package's own package.json", async () => {
    const response = await app.inject({ method: "GET", url: "/api/version" });
    expect(response.statusCode).toBe(200);

    const packageJson = JSON.parse(readFileSync(path.join(import.meta.dirname, "..", "package.json"), "utf8")) as {
      version: string;
    };
    expect(response.json()).toEqual({ version: packageJson.version });
  });
});

describe("with a staticRoot pointing at a built WebUI", () => {
  let app: FastifyInstance;

  beforeEach(async () => {
    app = await buildApp(db, undefined, { staticRoot });
  });

  afterEach(async () => {
    await app.close();
  });

  it("serves an existing static asset", async () => {
    const response = await app.inject({ method: "GET", url: "/assets/app.js" });
    expect(response.statusCode).toBe(200);
    expect(response.body).toBe("console.log('hi');");
  });

  it("serves the SPA shell for the root path", async () => {
    const response = await app.inject({ method: "GET", url: "/" });
    expect(response.statusCode).toBe(200);
    expect(response.headers["content-type"]).toContain("text/html");
    expect(response.body).toContain("the SPA shell");
  });

  it("serves the SPA shell for an unmatched client-side route", async () => {
    const response = await app.inject({ method: "GET", url: "/sources" });
    expect(response.statusCode).toBe(200);
    expect(response.body).toContain("the SPA shell");
  });

  it("the API route of the same name still works under /api, alongside the SPA page", async () => {
    // "/sources" (the admin page) and "/api/sources" (the endpoint) share a
    // name but not a path — this is what the /api prefix buys us once both
    // are served from one origin, where no dev-proxy bypass is possible.
    const response = await app.inject({ method: "GET", url: "/api/sources" });
    expect(response.statusCode).toBe(401);
    expect(response.json()).toEqual({ error: "Not authenticated" });
  });

  it("still returns a real API response for a defined route rather than the SPA shell", async () => {
    const response = await app.inject({ method: "GET", url: "/health" });
    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({ status: "ok" });
  });

  it("doesn't count the web app's own files toward the rate limit, only the API (#512)", async () => {
    // Well past the 300-a-minute limit, as a few quick reloads used to be.
    for (let i = 0; i < 320; i++) {
      const response = await app.inject({ method: "GET", url: i % 2 ? "/assets/app.js" : "/sources" });
      expect(response.statusCode).toBe(200);
    }
    const api = await app.inject({ method: "GET", url: "/api/version" });
    expect(api.statusCode).toBe(200);
    expect(api.headers["x-ratelimit-remaining"]).toBe("299");
    // Spelled another way, an API route still counts.
    const encoded = await app.inject({ method: "GET", url: "/%61pi/version" });
    expect(encoded.statusCode).toBe(200);
    expect(encoded.headers["x-ratelimit-remaining"]).toBe("298");
  });

  it("does not serve the SPA shell for a non-GET request to an unmatched path", async () => {
    const response = await app.inject({ method: "POST", url: "/some-spa-route" });
    expect(response.statusCode).toBe(404);
    expect(response.json()).toEqual({ error: "Not found" });
  });
});

describe("security headers and cross-origin protection", () => {
  let app: FastifyInstance;

  beforeEach(async () => {
    app = await buildApp(db);
  });

  afterEach(async () => {
    await app.close();
  });

  it("sends a Content-Security-Policy header", async () => {
    const response = await app.inject({ method: "GET", url: "/health" });
    expect(response.headers["content-security-policy"]).toContain("default-src 'self'");
  });

  it("sends baseline helmet security headers", async () => {
    const response = await app.inject({ method: "GET", url: "/health" });
    expect(response.headers["x-content-type-options"]).toBe("nosniff");
    expect(response.headers["x-frame-options"]).toBe("SAMEORIGIN");
  });

  it("does not send upgrade-insecure-requests, since this app has no TLS listener of its own", async () => {
    const response = await app.inject({ method: "GET", url: "/health" });
    expect(response.headers["content-security-policy"]).not.toContain("upgrade-insecure-requests");
  });

  it("allows a same-origin mutating request through", async () => {
    const response = await app.inject({
      method: "POST",
      url: "/api/auth/login",
      // A non-default port avoids the URL API silently stripping ":80"/":443"
      // when serializing `origin`, which would make this comparison
      // meaningless — matches how the app is actually deployed anyway.
      headers: { origin: "http://localhost:3000", host: "localhost:3000" },
      payload: { email: "nobody@example.com", password: "wrong" },
    });
    // 401 (wrong credentials), not 403 (blocked as cross-origin) — same
    // origin is allowed through to the route handler itself.
    expect(response.statusCode).toBe(401);
  });

  it("rejects a mutating request from a mismatched Origin", async () => {
    const response = await app.inject({
      method: "POST",
      url: "/api/auth/login",
      headers: { origin: "https://evil.example.com", host: "localhost:3000" },
      payload: { email: "nobody@example.com", password: "wrong" },
    });
    expect(response.statusCode).toBe(403);
    expect(response.json()).toEqual({ error: "Cross-origin request rejected" });
  });

  it("allows a request with no Origin or Referer through (e.g. non-browser clients)", async () => {
    const response = await app.inject({
      method: "POST",
      url: "/api/auth/login",
      payload: { email: "nobody@example.com", password: "wrong" },
    });
    expect(response.statusCode).toBe(401);
  });

  it("does not apply the cross-origin check to safe methods", async () => {
    const response = await app.inject({
      method: "GET",
      url: "/health",
      headers: { origin: "https://evil.example.com", host: "localhost:80" },
    });
    expect(response.statusCode).toBe(200);
  });

  it("rate-limits repeated login attempts", async () => {
    const attempt = () =>
      app.inject({
        method: "POST",
        url: "/api/auth/login",
        payload: { email: "nobody@example.com", password: "wrong" },
      });

    const responses = await Promise.all(Array.from({ length: 11 }, attempt));
    const statusCodes = responses.map((r) => r.statusCode);
    expect(statusCodes).toContain(429);
  });
});
