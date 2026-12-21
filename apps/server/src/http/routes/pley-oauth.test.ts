import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { decrypt, encrypt } from "@latestarr/crypto";
import { createDb, runMigrations, sourceConnections, type Db } from "@latestarr/db";
import type { FastifyInstance } from "fastify";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { buildApp } from "../../app.js";
import { getEncryptionKey } from "../../secrets.js";
import { clearPleyFlows, oauthOrigin } from "./pley-oauth.js";

let dir: string;
let db: Db;
let app: FastifyInstance;
let admin: string;
const mockFetch = vi.fn();
const HOST = "latestarr.example.com";
const proofKey = Buffer.alloc(32, 3).toString("base64url");

function json(body: unknown, status = 200) {
  return { ok: status >= 200 && status < 300, status, json: async () => body, headers: new Headers() };
}

// A Pley that allows apps by other publishers (or not), and answers a code.
function pley(options: { thirdParty?: boolean; tokenError?: string; issuer?: string; authorizationEndpoint?: string } = {}) {
  const calls: { path: string; body?: string; auth?: string }[] = [];
  mockFetch.mockImplementation(async (input: URL | string, init: RequestInit = {}) => {
    const url = new URL(String(input));
    calls.push({ path: url.pathname, body: init.body ? String(init.body) : undefined, auth: (init.headers as Record<string, string>)?.Authorization });
    if (url.pathname === "/.well-known/oauth-authorization-server") {
      return json({
        issuer: options.issuer ?? "http://pley.lan:7539",
        authorization_endpoint: options.authorizationEndpoint ?? "http://pley.lan:7539/oauth/authorize",
        client_id_metadata_document_supported: options.thirdParty ?? true,
      });
    }
    if (url.pathname === "/api/oauth/token") {
      if (options.tokenError) return json({ error: options.tokenError, error_description: "nope" }, 400);
      return json({ access_token: "at1", refresh_token: "rt1", expires_in: 3600, server_id: "srv1", proof_id: "s1", proof_key: proofKey });
    }
    if (url.pathname === "/api/auth/me") return json({ id: 1, username: "jo" });
    if (url.pathname === "/api/server") {
      const challenge = url.searchParams.get("challenge");
      const { createHmac } = await import("node:crypto");
      const address = "http://pley.lan:7539";
      const proof = challenge
        ? createHmac("sha256", Buffer.from(proofKey, "base64url")).update(`pley-server-proof\nsrv1\n${address}\n${challenge}`).digest("base64url")
        : undefined;
      return json({ id: "srv1", name: "Home", proof, address });
    }
    return json({}, 200);
  });
  return calls;
}

beforeEach(async () => {
  process.env.ENCRYPTION_KEY = "MDEyMzQ1Njc4OTAxMjM0NTY3ODkwMTIzNDU2Nzg5MDE=";
  process.env.WEB_ORIGIN = `https://${HOST}`;
  vi.stubGlobal("fetch", mockFetch);
  clearPleyFlows();
  dir = mkdtempSync(path.join(tmpdir(), "latestarr-pley-oauth-test-"));
  db = createDb(path.join(dir, "test.db"));
  runMigrations(db);
  app = await buildApp(db);
  await app.inject({
    method: "POST",
    url: "/api/auth/bootstrap",
    payload: { email: "admin@example.com", password: "a-very-long-password", displayName: "Admin" },
  });
  const login = await app.inject({
    method: "POST",
    url: "/api/auth/login",
    payload: { email: "admin@example.com", password: "a-very-long-password" },
  });
  admin = /latestarr_session=([^;]+)/.exec(String(login.headers["set-cookie"]))![1]!;
});

afterEach(async () => {
  await app.close();
  db.$client.close();
  if (existsSync(dir)) rmSync(dir, { recursive: true, force: true });
  vi.unstubAllGlobals();
  mockFetch.mockReset();
  delete process.env.ENCRYPTION_KEY;
  delete process.env.WEB_ORIGIN;
});

async function authorize(payload: Record<string, string>, host = HOST) {
  return app.inject({ method: "POST", url: "/api/pley/authorize", headers: { host }, cookies: { latestarr_session: admin }, payload });
}

async function callback(query: Record<string, string>, cookie: string | null = admin) {
  return app.inject({
    method: "GET",
    url: `/api/pley/callback?${new URLSearchParams(query)}`,
    headers: { host: HOST },
    ...(cookie && { cookies: { latestarr_session: cookie } }),
  });
}

function storedSources() {
  return (db.$client.prepare("SELECT id, name, kind, base_url AS baseUrl, credentials_encrypted AS c FROM source_connections").all() as {
    id: string;
    name: string;
    kind: string;
    baseUrl: string;
    c: string;
  }[]).map((row) => ({ ...row, credentials: JSON.parse(decrypt(row.c, getEncryptionKey())) as Record<string, string> }));
}

describe("oauthOrigin", () => {
  it("needs a public https address on a domain name, with no port", () => {
    expect(oauthOrigin("https://latestarr.example.com/")).toEqual({ origin: "https://latestarr.example.com" });
    for (const origin of [
      "",
      "http://latestarr.example.com",
      "https://latestarr.example.com:8443",
      "https://192.168.1.20",
      "https://localhost",
      "https://latestarr.lan",
      "https://nas.home.arpa",
    ]) {
      expect(oauthOrigin(origin)).toHaveProperty("reason");
    }
  });
});

describe("Pley's page sign-in (#526)", () => {
  it("serves LatestArr's description to Pley, and nothing without a public address", async () => {
    const response = await app.inject({ method: "GET", url: "/api/pley/client.json" });
    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({
      client_id: `https://${HOST}/api/pley/client.json`,
      client_name: "LatestArr",
      redirect_uris: [`https://${HOST}/api/pley/callback`],
      grant_types: ["authorization_code", "refresh_token"],
      response_types: ["code"],
      token_endpoint_auth_method: "none",
      scope: "library",
    });

    process.env.WEB_ORIGIN = "http://localhost:3000";
    expect((await app.inject({ method: "GET", url: "/api/pley/client.json" })).statusCode).toBe(404);
    const status = await app.inject({ method: "GET", url: "/api/pley/oauth", cookies: { latestarr_session: admin } });
    expect(status.json()).toMatchObject({ available: false, reason: expect.stringContaining("WEB_ORIGIN") });
  });

  it("sends the browser to Pley's page at its public address, then adds the source from the code", async () => {
    const calls = pley();
    const start = await authorize({ name: "Home Pley", baseUrl: "http://pley.lan:7539", publicUrl: "https://pley.example.com" });
    expect(start.statusCode).toBe(200);
    const url = new URL(start.json().url as string);
    expect(url.origin + url.pathname).toBe("https://pley.example.com/oauth/authorize");
    expect(Object.fromEntries(url.searchParams)).toMatchObject({
      response_type: "code",
      client_id: `https://${HOST}/api/pley/client.json`,
      redirect_uri: `https://${HOST}/api/pley/callback`,
      code_challenge_method: "S256",
      scope: "library",
    });
    expect(url.searchParams.get("code_challenge")).toMatch(/^[\w-]{43}$/);

    const back = await callback({ code: "c0de", state: url.searchParams.get("state")!, iss: "https://pley.example.com" });
    expect(back.statusCode).toBe(302);
    expect(back.headers.location).toBe(`https://${HOST}/sources?pley=added`);

    const [source] = storedSources();
    expect(source).toMatchObject({ name: "Home Pley", kind: "pley", baseUrl: "http://pley.lan:7539" });
    expect(source!.credentials).toMatchObject({ accessToken: "at1", refreshToken: "rt1", username: "jo", serverId: "srv1", proofId: "s1" });
    // The code went to the Base URL, with the verifier that matches the challenge.
    const token = new URLSearchParams(calls.find((call) => call.path === "/api/oauth/token")!.body);
    const { createHash } = await import("node:crypto");
    expect(createHash("sha256").update(token.get("code_verifier")!).digest("base64url")).toBe(url.searchParams.get("code_challenge"));

    // A state works once.
    expect((await callback({ code: "c0de", state: url.searchParams.get("state")! })).headers.location).toMatch(/pley=expired$/);
  });

  it("starts only on the address Pley sends the browser back to", async () => {
    pley();
    const response = await authorize({ name: "Home Pley", baseUrl: "http://pley.lan:7539" }, "192.168.1.5:3000");
    expect(response.statusCode).toBe(409);
    expect(response.json().error).toContain(`Open LatestArr at https://${HOST}`);
  });

  it("sends the browser only to the address the admin typed, whatever Pley's answer names", async () => {
    // Without a Public URL, Pley's page is on the Base URL.
    pley();
    const plain = new URL((await authorize({ name: "P", baseUrl: "http://pley.lan:7539" })).json().url as string);
    expect(plain.origin + plain.pathname).toBe("http://pley.lan:7539/oauth/authorize");

    // A path that looks like another host stays a path.
    pley({ authorizationEndpoint: "http://pley.lan:7539//evil.example/oauth/authorize" });
    const tricky = new URL((await authorize({ name: "P", baseUrl: "http://pley.lan:7539", publicUrl: "https://pley.example.com" })).json().url as string);
    expect(tricky.origin).toBe("https://pley.example.com");

    for (const [options, message] of [
      [{ authorizationEndpoint: "https://evil.example/oauth/authorize" }, "another address (https://evil.example)"],
      [{ authorizationEndpoint: "javascript:alert(1)//" }, "another address"],
      [{ issuer: "https://evil.example" }, "says it's https://evil.example"],
    ] as const) {
      pley(options);
      const refused = await authorize({ name: "P", baseUrl: "http://pley.lan:7539" });
      expect(refused.statusCode).toBe(502);
      expect(refused.json().error).toContain(message);
    }
  });

  it("only takes a web address as the Base URL", async () => {
    pley();
    for (const baseUrl of ["file:///etc/passwd", "ftp://pley.lan/"]) {
      const response = await authorize({ name: "P", baseUrl });
      expect(response.statusCode).toBe(400);
    }
    expect(mockFetch).not.toHaveBeenCalled();
  });

  it("asks for apps by other publishers to be turned on in Pley", async () => {
    pley({ thirdParty: false });
    const response = await authorize({ name: "Home Pley", baseUrl: "http://pley.lan:7539" });
    expect(response.statusCode).toBe(409);
    expect(response.json().error).toMatch(/Settings, Server, Apps/);
  });

  it("goes back to Sources saying what happened when the sign-in doesn't finish", async () => {
    pley();
    const state = async () => new URL((await authorize({ name: "P", baseUrl: "http://pley.lan:7539" })).json().url as string).searchParams.get("state")!;
    expect((await callback({ error: "access_denied", state: await state() })).headers.location).toMatch(/pley=denied$/);
    expect((await callback({ code: "c", state: await state(), iss: "http://evil.example" })).headers.location).toMatch(/pley=failed$/);
    expect((await callback({ code: "c", state: "unknown" })).headers.location).toMatch(/pley=expired$/);
    // Finished in a browser without the admin's session.
    expect((await callback({ code: "c", state: await state() }, null)).headers.location).toMatch(/pley=expired$/);
    pley({ tokenError: "invalid_grant" });
    expect((await callback({ code: "c", state: await state() })).headers.location).toMatch(/pley=failed$/);
    expect(storedSources()).toEqual([]);
  });

  it("signs an existing source in again and signs the old sign-in out", async () => {
    const calls = pley();
    await db.insert(sourceConnections).values({
      id: "s-1",
      name: "Home Pley",
      kind: "pley",
      baseUrl: "http://pley.lan:7539",
      credentialsEncrypted: encrypt(JSON.stringify({ token: "old-session", username: "jo", serverId: "srv1" }), getEncryptionKey()),
    });

    const start = await authorize({ sourceId: "s-1" });
    const state = new URL(start.json().url as string).searchParams.get("state")!;
    expect((await callback({ code: "c0de", state })).headers.location).toMatch(/pley=signed-in$/);
    expect(storedSources()[0]!.credentials).toMatchObject({ refreshToken: "rt1" });
    expect(calls.find((call) => call.path === "/api/auth/logout")).toMatchObject({ auth: "Bearer old-session" });
  });
});
