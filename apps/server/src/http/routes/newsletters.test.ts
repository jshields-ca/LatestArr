import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { createDb, runMigrations, type Db } from "@latestarr/db";
import type { FastifyInstance } from "fastify";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { buildApp } from "../../app.js";

let dir: string;
let db: Db;
let app: FastifyInstance;
let sessionCookie: string;

function extractSessionCookie(response: { headers: Record<string, unknown> }): string {
  const raw = response.headers["set-cookie"];
  const cookieHeader = Array.isArray(raw) ? raw[0] : raw;
  const match = typeof cookieHeader === "string" ? cookieHeader.match(/latestarr_session=([^;]+)/) : null;
  if (!match) throw new Error("session cookie not found in response");
  return decodeURIComponent(match[1]!);
}

beforeEach(async () => {
  process.env.ENCRYPTION_KEY = "MDEyMzQ1Njc4OTAxMjM0NTY3ODkwMTIzNDU2Nzg5MDE=";

  dir = mkdtempSync(path.join(tmpdir(), "latestarr-newsletters-test-"));
  db = createDb(path.join(dir, "test.db"));
  runMigrations(db);
  app = await buildApp(db);

  await app.inject({
    method: "POST",
    url: "/api/auth/bootstrap",
    payload: { email: "admin@example.com", password: "a-very-long-password", displayName: "Admin" },
  });
  const loginResponse = await app.inject({
    method: "POST",
    url: "/api/auth/login",
    payload: { email: "admin@example.com", password: "a-very-long-password" },
  });
  sessionCookie = extractSessionCookie(loginResponse);
});

afterEach(async () => {
  await app.close();
  db.$client.close();
  if (existsSync(dir)) rmSync(dir, { recursive: true, force: true });
  delete process.env.ENCRYPTION_KEY;
});

function authed(overrides: Record<string, unknown>) {
  return { cookies: { latestarr_session: sessionCookie }, ...overrides };
}

async function createSourceConnection() {
  const response = await app.inject(
    authed({
      method: "POST",
      url: "/api/sources",
      payload: {
        name: "Tautulli",
        kind: "tautulli",
        baseUrl: "http://tautulli.local:8181",
        credentials: { apiKey: "key" },
      },
    }),
  );
  return response.json().source.id as string;
}

async function createRecipientGroup() {
  const response = await app.inject(
    authed({ method: "POST", url: "/api/recipient-groups", payload: { name: "Household" } }),
  );
  return response.json().group.id as string;
}

async function createTemplate() {
  const response = await app.inject(
    authed({ method: "POST", url: "/api/templates", payload: { name: "Weekly Layout" } }),
  );
  return response.json().template.id as string;
}

describe("POST /newsletters", () => {
  it("rejects missing required fields", async () => {
    const response = await app.inject(
      authed({ method: "POST", url: "/api/newsletters", payload: { name: "x" } }),
    );
    expect(response.statusCode).toBe(400);
  });

  it("rejects a lookbackDays of the wrong type instead of coercing it", async () => {
    const response = await app.inject(
      authed({
        method: "POST",
        url: "/api/newsletters",
        payload: { name: "Weekly Digest", scheduleCron: "0 9 * * 1", lookbackDays: "seven" },
      }),
    );
    expect(response.statusCode).toBe(400);
  });

  it("says plainly what's wrong with a lookback under a day or not whole", async () => {
    for (const lookbackDays of [0, 1.5]) {
      const response = await app.inject(
        authed({
          method: "POST",
          url: "/api/newsletters",
          payload: { name: "Weekly Digest", scheduleCron: "0 9 * * 1", lookbackDays },
        }),
      );
      expect(response.statusCode).toBe(400);
      expect(response.json().error).toBe("Lookback must be a whole number of days, 1 or more.");
    }
  });

  // #267: a typo in a subject variable is refused, not sent.
  it("refuses a subject with a variable that doesn't exist", async () => {
    const response = await app.inject(
      authed({
        method: "POST",
        url: "/api/newsletters",
        payload: { name: "Weekly Digest", scheduleCron: "0 9 * * 1", subjectTemplate: "The latest from {dat}" },
      }),
    );
    expect(response.statusCode).toBe(400);
    expect(response.json().error).toMatch(/^{dat} isn't a variable. Use {newsletter}, {date}/);
  });

  it("creates a newsletter with defaults applied", async () => {
    const response = await app.inject(
      authed({
        method: "POST",
        url: "/api/newsletters",
        payload: { name: "Weekly Digest", scheduleCron: "0 9 * * 1" },
      }),
    );
    expect(response.statusCode).toBe(201);
    const { newsletter } = response.json();
    expect(newsletter.timezone).toBe("UTC");
    expect(newsletter.lookbackDays).toBe(7);
    expect(newsletter.isEnabled).toBe(true);
  });
  it("clears introText and footerNote by setting them to null on update", async () => {
    const createResponse = await app.inject(
      authed({
        method: "POST",
        url: "/api/newsletters",
        payload: {
          name: "Weekly Digest",
          scheduleCron: "0 9 * * 1",
          introText: "Hey folks!",
          footerNote: "See you next week.",
        },
      }),
    );
    const id = createResponse.json().newsletter.id as string;

    const response = await app.inject(
      authed({
        method: "PATCH",
        url: `/api/newsletters/${id}`,
        payload: { introText: null, footerNote: null },
      }),
    );
    expect(response.statusCode).toBe(200);
    expect(response.json().newsletter.introText).toBeNull();
    expect(response.json().newsletter.footerNote).toBeNull();
  });
});

describe("newsletter lifecycle", () => {
  async function createNewsletter() {
    const response = await app.inject(
      authed({
        method: "POST",
        url: "/api/newsletters",
        payload: { name: "Weekly Digest", scheduleCron: "0 9 * * 1" },
      }),
    );
    return response.json().newsletter.id as string;
  }

  it("lists, fetches (with empty sources/groups), updates, and deletes", async () => {
    const id = await createNewsletter();

    const listResponse = await app.inject(authed({ method: "GET", url: "/api/newsletters" }));
    expect(listResponse.json().newsletters).toHaveLength(1);

    const getResponse = await app.inject(authed({ method: "GET", url: `/api/newsletters/${id}` }));
    expect(getResponse.json().sources).toEqual([]);
    expect(getResponse.json().recipientGroups).toEqual([]);

    const patchResponse = await app.inject(
      authed({ method: "PATCH", url: `/api/newsletters/${id}`, payload: { isEnabled: false } }),
    );
    expect(patchResponse.json().newsletter.isEnabled).toBe(false);

    const deleteResponse = await app.inject(authed({ method: "DELETE", url: `/api/newsletters/${id}` }));
    expect(deleteResponse.statusCode).toBe(204);

    const afterDelete = await app.inject(authed({ method: "GET", url: `/api/newsletters/${id}` }));
    expect(afterDelete.statusCode).toBe(404);
  });

  it("sets, changes and clears From name and Reply-to (#489)", async () => {
    const id = await createNewsletter();
    const patch = async (senderIdentity: unknown) =>
      (
        await app.inject(authed({ method: "PATCH", url: `/api/newsletters/${id}`, payload: { senderIdentity } }))
      ).json().newsletter.senderIdentity;

    expect(await patch({ fromName: "Movie Night", replyTo: "alex@example.com" })).toEqual({
      fromName: "Movie Night",
      replyTo: "alex@example.com",
    });
    expect(await patch({ fromName: "Movie Night" })).toEqual({ fromName: "Movie Night" });
    // Every field cleared leaves no identity at all.
    expect(await patch({})).toBeNull();

    const empty = await app.inject(
      authed({ method: "PATCH", url: `/api/newsletters/${id}`, payload: { senderIdentity: { replyTo: "" } } }),
    );
    expect(empty.statusCode).toBe(400);
  });

  it("links a source and a recipient group, then unlinks them", async () => {
    const newsletterId = await createNewsletter();
    const sourceId = await createSourceConnection();
    const groupId = await createRecipientGroup();

    const addSourceResponse = await app.inject(
      authed({
        method: "POST",
        url: `/api/newsletters/${newsletterId}/sources`,
        payload: { sourceConnectionId: sourceId, mediaTypeFilter: ["movie"] },
      }),
    );
    expect(addSourceResponse.statusCode).toBe(204);

    const addGroupResponse = await app.inject(
      authed({
        method: "POST",
        url: `/api/newsletters/${newsletterId}/recipient-groups`,
        payload: { groupId },
      }),
    );
    expect(addGroupResponse.statusCode).toBe(204);

    const getResponse = await app.inject(
      authed({ method: "GET", url: `/api/newsletters/${newsletterId}` }),
    );
    expect(getResponse.json().sources).toHaveLength(1);
    expect(getResponse.json().sources[0].mediaTypeFilter).toEqual(["movie"]);
    // A linked source's credentials never reach the browser, even encrypted.
    expect(getResponse.json().sources[0]).not.toHaveProperty("credentialsEncrypted");
    expect(getResponse.json().sources[0].name).toBeTruthy();
    expect(getResponse.json().recipientGroups).toHaveLength(1);

    await app.inject(
      authed({ method: "DELETE", url: `/api/newsletters/${newsletterId}/sources/${sourceId}` }),
    );
    await app.inject(
      authed({ method: "DELETE", url: `/api/newsletters/${newsletterId}/recipient-groups/${groupId}` }),
    );

    const afterUnlink = await app.inject(
      authed({ method: "GET", url: `/api/newsletters/${newsletterId}` }),
    );
    expect(afterUnlink.json().sources).toEqual([]);
    expect(afterUnlink.json().recipientGroups).toEqual([]);
  });

  it("404s linking a source to a nonexistent newsletter", async () => {
    const sourceId = await createSourceConnection();
    const response = await app.inject(
      authed({
        method: "POST",
        url: "/api/newsletters/does-not-exist/sources",
        payload: { sourceConnectionId: sourceId },
      }),
    );
    expect(response.statusCode).toBe(404);
  });

  it("404s linking a nonexistent source to a newsletter", async () => {
    const newsletterId = await createNewsletter();
    const response = await app.inject(
      authed({
        method: "POST",
        url: `/api/newsletters/${newsletterId}/sources`,
        payload: { sourceConnectionId: "does-not-exist" },
      }),
    );
    expect(response.statusCode).toBe(404);
  });

  it("rejects linking the same source twice", async () => {
    const newsletterId = await createNewsletter();
    const sourceId = await createSourceConnection();

    await app.inject(
      authed({
        method: "POST",
        url: `/api/newsletters/${newsletterId}/sources`,
        payload: { sourceConnectionId: sourceId },
      }),
    );
    const response = await app.inject(
      authed({
        method: "POST",
        url: `/api/newsletters/${newsletterId}/sources`,
        payload: { sourceConnectionId: sourceId },
      }),
    );
    expect(response.statusCode).toBe(409);
  });

  it("links a template at creation, then swaps and unsets it via PATCH", async () => {
    const templateId = await createTemplate();
    const createResponse = await app.inject(
      authed({
        method: "POST",
        url: "/api/newsletters",
        payload: { name: "Weekly Digest", scheduleCron: "0 9 * * 1", templateId },
      }),
    );
    expect(createResponse.json().newsletter.templateId).toBe(templateId);
    const newsletterId = createResponse.json().newsletter.id as string;

    const otherTemplateId = await createTemplate();
    const swapResponse = await app.inject(
      authed({
        method: "PATCH",
        url: `/api/newsletters/${newsletterId}`,
        payload: { templateId: otherTemplateId },
      }),
    );
    expect(swapResponse.json().newsletter.templateId).toBe(otherTemplateId);

    const unsetResponse = await app.inject(
      authed({ method: "PATCH", url: `/api/newsletters/${newsletterId}`, payload: { templateId: null } }),
    );
    expect(unsetResponse.json().newsletter.templateId).toBeNull();
  });
});

describe("auth gating", () => {
  it("rejects unauthenticated requests", async () => {
    const response = await app.inject({ method: "GET", url: "/api/newsletters" });
    expect(response.statusCode).toBe(401);
  });
});

describe("newsletters list summary (#512)", () => {
  it("counts sources and the people a send would reach, and gives the next and last send", async () => {
    const { newsletterSources, newsletterRecipientGroups, recipientGroupMembers, recipients, sendRuns } = await import(
      "@latestarr/db"
    );
    const created = await app.inject(
      authed({ method: "POST", url: "/api/newsletters", payload: { name: "Weekly", scheduleCron: "0 9 * * 1" } }),
    );
    const id = created.json().newsletter.id as string;
    const idle = await app.inject(
      authed({ method: "POST", url: "/api/newsletters", payload: { name: "Idle", scheduleCron: "0 9 * * 1" } }),
    );
    const idleId = idle.json().newsletter.id as string;
    await app.inject(authed({ method: "PATCH", url: `/api/newsletters/${idleId}`, payload: { isEnabled: false } }));

    const sourceId = await createSourceConnection();
    const family = await createRecipientGroup();
    const friends = (
      await app.inject(authed({ method: "POST", url: "/api/recipient-groups", payload: { name: "Friends" } }))
    ).json().group.id as string;
    await db.insert(newsletterSources).values({ newsletterId: id, sourceConnectionId: sourceId });
    await db.insert(newsletterRecipientGroups).values([
      { newsletterId: id, groupId: family },
      { newsletterId: id, groupId: friends },
    ]);
    const people = await db
      .insert(recipients)
      .values([
        { email: "both@example.com" },
        { email: "one@example.com" },
        { email: "paused@example.com", isActive: false },
        { email: "gone@example.com", unsubscribedAt: new Date() },
      ])
      .returning();
    await db.insert(recipientGroupMembers).values([
      // In both groups, counted once.
      { recipientId: people[0]!.id, groupId: family },
      { recipientId: people[0]!.id, groupId: friends },
      { recipientId: people[1]!.id, groupId: friends },
      { recipientId: people[2]!.id, groupId: family },
      { recipientId: people[3]!.id, groupId: family },
    ]);
    await db.insert(sendRuns).values([
      { newsletterId: id, status: "success", startedAt: new Date("2026-12-01T09:00:00Z"), recipientCount: 2, itemCountIncluded: 3 },
      { newsletterId: id, status: "failed", startedAt: new Date("2026-12-08T09:00:00Z"), recipientCount: 2, itemCountIncluded: 3 },
    ]);

    const response = await app.inject(authed({ method: "GET", url: "/api/newsletters" }));
    const byName = Object.fromEntries(
      (response.json().newsletters as { name: string; summary: Record<string, unknown> }[]).map((n) => [n.name, n.summary]),
    );

    expect(byName.Weekly).toMatchObject({
      sourceCount: 1,
      recipientCount: 2,
      lastRun: { status: "failed", startedAt: "2026-12-08T09:00:00.000Z", recipientCount: 2, itemCountIncluded: 3 },
    });
    const next = new Date(byName.Weekly!.nextSendAt as string);
    expect(next.getTime()).toBeGreaterThan(Date.now());
    expect(next.getUTCDay()).toBe(1);
    expect(next.getUTCHours()).toBe(9);

    // Paused: no next send. Nothing linked, never sent.
    expect(byName.Idle).toEqual({ sourceCount: 0, recipientCount: 0, nextSendAt: null, lastRun: null });
  });
});

describe("a newsletter's From address (#491)", () => {
  async function createServer(overrides: Record<string, unknown> = {}) {
    const response = await app.inject(
      authed({
        method: "POST",
        url: "/api/smtp-profiles",
        payload: {
          name: "Primary",
          host: "smtp.example.com",
          port: 587,
          defaultFromName: "LatestArr",
          defaultFromEmail: "noreply@example.com",
          ...overrides,
        },
      }),
    );
    return response.json().smtpProfile as { id: string; allowAnyFrom: boolean };
  }

  async function signInAsEditor(): Promise<string> {
    await app.inject(
      authed({
        method: "POST",
        url: "/api/users",
        payload: { email: "ed@example.com", displayName: "Ed", password: "temporary-password-1", role: "editor" },
      }),
    );
    const cookie = extractSessionCookie(
      await app.inject({ method: "POST", url: "/api/auth/login", payload: { email: "ed@example.com", password: "temporary-password-1" } }),
    );
    await app.inject({
      method: "PATCH",
      url: "/api/auth/me",
      cookies: { latestarr_session: cookie },
      payload: { currentPassword: "temporary-password-1", newPassword: "eds-own-password" },
    });
    return cookie;
  }

  const create = (smtpProfileId: string, fromEmail: string) =>
    app.inject(
      authed({
        method: "POST",
        url: "/api/newsletters",
        payload: { name: "Weekly", scheduleCron: "0 9 * * 1", smtpProfileId, senderIdentity: { fromEmail } },
      }),
    );

  it("takes an address at the email server's domain, and refuses another domain unless the server allows any", async () => {
    const server = await createServer();
    expect(server.allowAnyFrom).toBe(false);

    const same = await create(server.id, "Films@Example.com");
    expect(same.statusCode).toBe(201);

    const other = await create(server.id, "films@elsewhere.example");
    expect(other.statusCode).toBe(400);
    expect(other.json().error).toMatch(/Use an address at example.com/);
    expect(other.json().error).toMatch(/Allow any From address/);

    const open = await app.inject(
      authed({ method: "PATCH", url: `/api/smtp-profiles/${server.id}`, payload: { allowAnyFrom: true } }),
    );
    expect(open.json().smtpProfile.allowAnyFrom).toBe(true);
    expect((await create(server.id, "films@elsewhere.example")).statusCode).toBe(201);
  });

  it("needs an email server to check against", async () => {
    const response = await app.inject(
      authed({
        method: "POST",
        url: "/api/newsletters",
        payload: { name: "Weekly", scheduleCron: "0 9 * * 1", senderIdentity: { fromEmail: "films@example.com" } },
      }),
    );
    expect(response.statusCode).toBe(400);
    expect(response.json().error).toMatch(/Choose an email server/);
  });

  it("is for admins to change, but editors can still save the rest and clear it", async () => {
    const server = await createServer({ allowAnyFrom: true });
    // Saved before the rule, at another domain: it keeps sending.
    const id = (await create(server.id, "films@elsewhere.example")).json().newsletter.id as string;
    const editor = await signInAsEditor();
    const asEditor = (payload: Record<string, unknown>) =>
      app.inject({ method: "PATCH", url: `/api/newsletters/${id}`, cookies: { latestarr_session: editor }, payload });

    const change = await asEditor({ senderIdentity: { fromEmail: "news@example.com" } });
    expect(change.statusCode).toBe(403);
    expect(change.json().error).toMatch(/Only admins/);

    // Unchanged, alongside other edits: fine, even though another domain.
    await app.inject(authed({ method: "PATCH", url: `/api/smtp-profiles/${server.id}`, payload: { allowAnyFrom: false } }));
    const keep = await asEditor({ name: "Renamed", senderIdentity: { fromName: "Films", fromEmail: "films@elsewhere.example" } });
    expect(keep.statusCode).toBe(200);
    expect(keep.json().newsletter.senderIdentity).toEqual({ fromName: "Films", fromEmail: "films@elsewhere.example" });

    // Back to the email server's own address.
    const cleared = await asEditor({ senderIdentity: { fromName: "Films" } });
    expect(cleared.statusCode).toBe(200);
    expect(cleared.json().newsletter.senderIdentity).toEqual({ fromName: "Films" });
  });
});
