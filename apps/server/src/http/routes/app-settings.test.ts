import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { auditEvents, createDb, newsletters, runMigrations, sendRuns, sessions, type Db } from "@latestarr/db";
import type { FastifyInstance } from "fastify";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { buildApp } from "../../app.js";
import { pruneSendHistory, saveAppSettings, DEFAULT_APP_SETTINGS } from "../../app-settings.js";
import { logger } from "../../logger.js";
import { UpdateChecker } from "../../update-check.js";

let dir: string;
let db: Db;
let app: FastifyInstance;
let admin: string;
let updates: UpdateChecker;

function cookieFrom(response: { headers: Record<string, unknown> }): string {
  const raw = response.headers["set-cookie"];
  const header = Array.isArray(raw) ? raw[0] : raw;
  const match = typeof header === "string" ? header.match(/latestarr_session=([^;]+)/) : null;
  if (!match) throw new Error("no session cookie");
  return decodeURIComponent(match[1]!);
}

const as = (cookie: string, request: Record<string, unknown>) =>
  app.inject({ cookies: { latestarr_session: cookie }, ...request });

beforeEach(async () => {
  dir = mkdtempSync(path.join(tmpdir(), "latestarr-app-settings-test-"));
  db = createDb(path.join(dir, "test.db"));
  runMigrations(db);
  updates = new UpdateChecker({ current: "0.14.0", enabled: true, logger, fetch: vi.fn(async () => new Response("{}")) });
  app = await buildApp(db, undefined, { updates });
  await app.inject({
    method: "POST",
    url: "/api/auth/bootstrap",
    payload: { email: "admin@example.com", password: "a-very-long-password", displayName: "Admin" },
  });
  admin = cookieFrom(
    await app.inject({ method: "POST", url: "/api/auth/login", payload: { email: "admin@example.com", password: "a-very-long-password" } }),
  );
});

afterEach(async () => {
  updates.stop();
  vi.unstubAllEnvs();
  await app.close();
  db.$client.close();
  if (existsSync(dir)) rmSync(dir, { recursive: true, force: true });
});

describe("App settings (#496)", () => {
  it("starts from the defaults: update check on, 30-day sign-ins, send history kept forever", async () => {
    const response = await as(admin, { method: "GET", url: "/api/settings/app" });
    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({
      settings: { updateCheck: true, sessionDays: 30, sendHistoryDays: null },
      locked: {},
    });
  });

  it("saves a change, applies it, and records who made it in the audit log", async () => {
    const response = await as(admin, {
      method: "PATCH",
      url: "/api/settings/app",
      payload: { updateCheck: false, sessionDays: 7 },
    });
    expect(response.statusCode).toBe(200);
    expect(response.json().settings).toEqual({ updateCheck: false, sessionDays: 7, sendHistoryDays: null });
    expect(updates.status().enabled).toBe(false);

    const [event] = await db.select().from(auditEvents);
    expect(event!.message).toBe("admin@example.com changed app settings: update check off, sign-in length 7 days");
    expect(event!.detail).toMatchObject({ changes: { sessionDays: { from: 30, to: 7 } } });

    // New sign-ins last the new length.
    await app.inject({ method: "POST", url: "/api/auth/login", payload: { email: "admin@example.com", password: "a-very-long-password" } });
    const newest = (await db.select().from(sessions)).sort((a, b) => b.expiresAt.getTime() - a.expiresAt.getTime());
    const days = (newest.at(-1)!.expiresAt.getTime() - Date.now()) / 86_400_000;
    expect(Math.round(days)).toBe(7);
  });

  it("only takes the settings it knows, in range", async () => {
    for (const payload of [
      { sessionDays: 0 },
      { sessionDays: 400 },
      { sessionDays: 1.5 },
      { sendHistoryDays: 7 },
      { updateCheck: "yes" },
      { appVersion: "9.9.9" },
      { backupStatus: {} },
    ]) {
      const response = await as(admin, { method: "PATCH", url: "/api/settings/app", payload });
      expect(response.statusCode, JSON.stringify(payload)).toBe(400);
    }
    expect((await as(admin, { method: "GET", url: "/api/settings/app" })).json().settings).toEqual(DEFAULT_APP_SETTINGS);
  });

  it("leaves a setting the environment decides locked", async () => {
    vi.stubEnv("LATESTARR_UPDATE_CHECK", "false");
    const view = (await as(admin, { method: "GET", url: "/api/settings/app" })).json();
    expect(view.settings.updateCheck).toBe(false);
    expect(view.locked).toEqual({ updateCheck: "LATESTARR_UPDATE_CHECK" });

    const response = await as(admin, { method: "PATCH", url: "/api/settings/app", payload: { updateCheck: true } });
    expect(response.statusCode).toBe(400);
    expect(response.json().error).toMatch(/set by LATESTARR_UPDATE_CHECK/);
  });
});

describe("pruneSendHistory (#496)", () => {
  async function newsletter(name: string) {
    const [row] = await db.insert(newsletters).values({ name, scheduleCron: "0 9 * * 1" }).returning();
    return row!.id;
  }
  const daysAgo = (days: number) => new Date(Date.now() - days * 86_400_000);

  it("keeps everything by default", async () => {
    const id = await newsletter("Weekly");
    await db.insert(sendRuns).values({ newsletterId: id, status: "success", startedAt: daysAgo(900), finishedAt: daysAgo(900) });
    await db.insert(sendRuns).values({ newsletterId: id, status: "success", startedAt: daysAgo(1), finishedAt: daysAgo(1) });
    expect(pruneSendHistory(db)).toBe(0);
    expect(await db.select().from(sendRuns)).toHaveLength(2);
  });

  it("deletes finished sends past the limit, but never a newsletter's latest", async () => {
    saveAppSettings(db, { ...DEFAULT_APP_SETTINGS, sendHistoryDays: 30 });
    const weekly = await newsletter("Weekly");
    const yearly = await newsletter("Yearly");
    await db.insert(sendRuns).values([
      { newsletterId: weekly, status: "success", startedAt: daysAgo(60), finishedAt: daysAgo(60) },
      { newsletterId: weekly, status: "failed", startedAt: daysAgo(40), finishedAt: daysAgo(40) },
      { newsletterId: weekly, status: "success", startedAt: daysAgo(3), finishedAt: daysAgo(3) },
      // Its only send, long ago: still the latest, so kept.
      { newsletterId: yearly, status: "success", startedAt: daysAgo(300), finishedAt: daysAgo(300) },
    ]);

    expect(pruneSendHistory(db)).toBe(2);
    const left = await db.select().from(sendRuns);
    expect(left.map((run) => run.newsletterId).sort()).toEqual([weekly, yearly].sort());
  });

  it("trims history as soon as the setting is lowered", async () => {
    const id = await newsletter("Weekly");
    await db.insert(sendRuns).values([
      { newsletterId: id, status: "success", startedAt: daysAgo(100), finishedAt: daysAgo(100) },
      { newsletterId: id, status: "success", startedAt: daysAgo(2), finishedAt: daysAgo(2) },
    ]);
    const response = await as(admin, { method: "PATCH", url: "/api/settings/app", payload: { sendHistoryDays: 90 } });
    expect(response.statusCode).toBe(200);
    expect(await db.select().from(sendRuns)).toHaveLength(1);
  });
});

describe("for admins only", () => {
  it("refuses editors", async () => {
    await as(admin, {
      method: "POST",
      url: "/api/users",
      payload: { email: "ed@example.com", displayName: "Ed", password: "temporary-password-1", role: "editor" },
    });
    const editor = cookieFrom(
      await app.inject({ method: "POST", url: "/api/auth/login", payload: { email: "ed@example.com", password: "temporary-password-1" } }),
    );
    await as(editor, {
      method: "PATCH",
      url: "/api/auth/me",
      payload: { currentPassword: "temporary-password-1", newPassword: "eds-own-password" },
    });
    expect((await as(editor, { method: "GET", url: "/api/settings/app" })).statusCode).toBe(403);
    expect((await as(editor, { method: "PATCH", url: "/api/settings/app", payload: { sessionDays: 365 } })).statusCode).toBe(403);
  });
});
