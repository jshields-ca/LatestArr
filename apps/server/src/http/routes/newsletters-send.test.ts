import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import {
  createDb,
  recipients as recipientsTable,
  newsletters,
  runMigrations,
  sendRunRecipientResults,
  sendRuns,
  sourceConnections,
  templates,
  type Db,
} from "@latestarr/db";
import { eq } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mockFetch = vi.fn();
const mockSendMail = vi.fn();
const mockCreateTransport = vi.fn(() => ({ verify: vi.fn(), sendMail: mockSendMail }));

vi.mock("nodemailer", () => ({
  default: { createTransport: mockCreateTransport },
}));

const { buildApp } = await import("../../app.js");
const { clearLogBuffer, getRecentLogs } = await import("../../log-buffer.js");
const { runNewsletter } = await import("../../pipeline/run-newsletter.js");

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

function jsonResponse(body: unknown, ok = true, status = 200) {
  return { ok, status, json: async () => body };
}

beforeEach(async () => {
  process.env.ENCRYPTION_KEY = "MDEyMzQ1Njc4OTAxMjM0NTY3ODkwMTIzNDU2Nzg5MDE=";
  vi.stubGlobal("fetch", mockFetch);

  dir = mkdtempSync(path.join(tmpdir(), "latestarr-newsletter-send-test-"));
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
  vi.unstubAllGlobals();
  mockFetch.mockReset();
  mockSendMail.mockReset();
  mockCreateTransport.mockClear();
  delete process.env.ENCRYPTION_KEY;
});

function authed(overrides: Record<string, unknown>) {
  return { cookies: { latestarr_session: sessionCookie }, ...overrides };
}

async function createSmtpProfile() {
  const response = await app.inject(
    authed({
      method: "POST",
      url: "/api/smtp-profiles",
      payload: {
        name: "Primary",
        host: "smtp.example.com",
        port: 587,
        secure: false,
        defaultFromName: "LatestArr",
        defaultFromEmail: "noreply@example.com",
      },
    }),
  );
  return response.json().smtpProfile.id as string;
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

async function createRecipientAndGroup(...emails: string[]) {
  const groupResponse = await app.inject(
    authed({ method: "POST", url: "/api/recipient-groups", payload: { name: "Household" } }),
  );
  const groupId = groupResponse.json().group.id as string;

  const recipientIds: string[] = [];
  for (const email of emails) {
    const recipientResponse = await app.inject(
      authed({ method: "POST", url: "/api/recipients", payload: { email } }),
    );
    const recipientId = recipientResponse.json().recipient.id as string;
    recipientIds.push(recipientId);

    await app.inject(
      authed({
        method: "POST",
        url: `/api/recipient-groups/${groupId}/members`,
        payload: { recipientId },
      }),
    );
  }

  return { recipientId: recipientIds[0]!, recipientIds, groupId };
}

async function createNewsletter(smtpProfileId?: string) {
  const response = await app.inject(
    authed({
      method: "POST",
      url: "/api/newsletters",
      payload: {
        name: "Weekly Digest",
        scheduleCron: "0 9 * * 1",
        ...(smtpProfileId && { smtpProfileId }),
      },
    }),
  );
  return response.json().newsletter.id as string;
}

// The Tautulli adapter's fetchRecentItems/fetchPopularItems each fetch
// get_server_info once (to build a per-item Plex deep link) before their own
// item request, but only when the source connection has a publicUrl
// configured (Tautulli's own baseUrl is its API host, never a page a
// recipient should be sent to, so without a publicUrl there's no link to
// build and the lookup is skipped entirely) — createSourceConnection()
// below never sets one, so none of the mock sequences in this file need
// to queue a get_server_info response.
function mockRecentlyAdded() {
  mockFetch.mockResolvedValueOnce(
    jsonResponse({
      response: {
        result: "success",
        message: null,
        data: {
          recently_added: [
            {
              rating_key: "1",
              title: "Some Movie",
              full_title: "Some Movie",
              media_type: "movie",
              added_at: String(Math.floor(Date.now() / 1000)),
              summary: "A great movie.",
            },
          ],
        },
      },
    }),
  );
}

const CUSTOM_MJML = `
<mjml>
  <mj-body>
    <mj-section>
      <mj-column>
        <mj-text font-size="24px">{{newsletterName}} — Custom Template</mj-text>
        {{#each items}}
        <mj-text>{{title}}</mj-text>
        {{/each}}
      </mj-column>
    </mj-section>
  </mj-body>
</mjml>
`;

async function createTemplateWithMjml(compiledMjml: string): Promise<string> {
  const [template] = await db.insert(templates).values({ name: "Custom", compiledMjml }).returning();
  return template!.id;
}

async function linkTemplate(newsletterId: string, templateId: string | null): Promise<void> {
  await db.update(newsletters).set({ templateId }).where(eq(newsletters.id, newsletterId));
}

describe("POST /newsletters/:id/send-now", () => {
  it("404s for an unknown newsletter", async () => {
    const response = await app.inject(
      authed({ method: "POST", url: "/api/newsletters/does-not-exist/send-now" }),
    );
    expect(response.statusCode).toBe(404);
  });

  it("400s when the newsletter has no email server configured", async () => {
    const newsletterId = await createNewsletter();
    const response = await app.inject(
      authed({ method: "POST", url: `/api/newsletters/${newsletterId}/send-now` }),
    );
    expect(response.statusCode).toBe(400);
  });

  it("409s when a send is already running for this newsletter", async () => {
    const smtpProfileId = await createSmtpProfile();
    const newsletterId = await createNewsletter(smtpProfileId);
    await db.insert(sendRuns).values({ newsletterId, status: "running", startedAt: new Date() });

    const response = await app.inject(
      authed({ method: "POST", url: `/api/newsletters/${newsletterId}/send-now` }),
    );
    expect(response.statusCode).toBe(409);
  });

  it("succeeds with zero recipients when no group is linked", async () => {
    const smtpProfileId = await createSmtpProfile();
    const newsletterId = await createNewsletter(smtpProfileId);

    const response = await app.inject(
      authed({ method: "POST", url: `/api/newsletters/${newsletterId}/send-now` }),
    );
    expect(response.statusCode).toBe(200);
    expect(mockSendMail).not.toHaveBeenCalled();

    const runsResponse = await app.inject(
      authed({ method: "GET", url: `/api/newsletters/${newsletterId}/send-runs` }),
    );
    const [run] = runsResponse.json().sendRuns;
    expect(run.status).toBe("success");
    expect(run.recipientCount).toBe(0);
  });

  it("fetches items, renders, sends to every recipient, and records the run", async () => {
    const smtpProfileId = await createSmtpProfile();
    const sourceId = await createSourceConnection();
    const { recipientId, groupId } = await createRecipientAndGroup("person@example.com");
    const newsletterId = await createNewsletter(smtpProfileId);

    await app.inject(
      authed({
        method: "POST",
        url: `/api/newsletters/${newsletterId}/sources`,
        payload: { sourceConnectionId: sourceId },
      }),
    );
    await app.inject(
      authed({
        method: "POST",
        url: `/api/newsletters/${newsletterId}/recipient-groups`,
        payload: { groupId },
      }),
    );

    mockRecentlyAdded();
    mockSendMail.mockResolvedValueOnce({ messageId: "msg-1" });

    const response = await app.inject(
      authed({ method: "POST", url: `/api/newsletters/${newsletterId}/send-now` }),
    );
    expect(response.statusCode).toBe(200);
    const { sendRunId } = response.json();
    expect(sendRunId).toBeTruthy();

    expect(mockSendMail).toHaveBeenCalledTimes(1);
    const sentMessage = mockSendMail.mock.calls[0]![0];
    expect(sentMessage.to).toBe("person@example.com");
    expect(sentMessage.from).toEqual({ name: "LatestArr", address: "noreply@example.com" });
    expect(sentMessage.html).toContain("Some Movie");
    // A plain-text part goes with the HTML, without image alt text.
    expect(sentMessage.text).toContain("Some Movie");
    expect(sentMessage.text).not.toContain("cover art");

    const [run] = await db.select().from(sendRuns).where(eq(sendRuns.id, sendRunId));
    expect(run?.status).toBe("success");
    expect(run?.itemCountIncluded).toBe(1);
    expect(run?.recipientCount).toBe(1);
    expect(run?.itemsSnapshot).toEqual([{ title: "Some Movie", kind: "movie" }]);
    expect(run?.renderedHtml).toContain("Some Movie");

    const results = await db
      .select()
      .from(sendRunRecipientResults)
      .where(eq(sendRunRecipientResults.sendRunId, sendRunId));
    expect(results).toHaveLength(1);
    expect(results[0]?.recipientId).toBe(recipientId);
    expect(results[0]?.status).toBe("sent");
    expect(results[0]?.providerMessageId).toBe("msg-1");

    // GET .../send-runs/:runId/recipients joins in the recipient's own
    // email/displayName rather than just the bare recipientId.
    const recipientsResponse = await app.inject(
      authed({
        method: "GET",
        url: `/api/newsletters/${newsletterId}/send-runs/${sendRunId}/recipients`,
      }),
    );
    expect(recipientsResponse.statusCode).toBe(200);
    expect(recipientsResponse.json().recipients).toEqual([
      {
        recipientId,
        email: "person@example.com",
        displayName: null,
        status: "sent",
        error: null,
      },
    ]);

    // GET .../send-runs/:runId/html returns the actual sent copy as raw
    // HTML, not JSON.
    const htmlResponse = await app.inject(
      authed({ method: "GET", url: `/api/newsletters/${newsletterId}/send-runs/${sendRunId}/html` }),
    );
    expect(htmlResponse.statusCode).toBe(200);
    expect(htmlResponse.headers["content-type"]).toContain("text/html");
    expect(htmlResponse.body).toContain("Some Movie");

    // The send-runs list itself doesn't carry the (potentially large)
    // renderedHtml column.
    const listResponse = await app.inject(
      authed({ method: "GET", url: `/api/newsletters/${newsletterId}/send-runs` }),
    );
    expect(listResponse.json().sendRuns[0]).not.toHaveProperty("renderedHtml");
  });

  it("marks the run partial_failure when some sends succeed and others fail", async () => {
    const smtpProfileId = await createSmtpProfile();
    const sourceId = await createSourceConnection();
    const { groupId } = await createRecipientAndGroup("ok@example.com", "bad@example.com");
    const newsletterId = await createNewsletter(smtpProfileId);

    await app.inject(
      authed({
        method: "POST",
        url: `/api/newsletters/${newsletterId}/sources`,
        payload: { sourceConnectionId: sourceId },
      }),
    );
    await app.inject(
      authed({
        method: "POST",
        url: `/api/newsletters/${newsletterId}/recipient-groups`,
        payload: { groupId },
      }),
    );

    mockRecentlyAdded();
    mockSendMail
      .mockResolvedValueOnce({ messageId: "msg-1" })
      .mockRejectedValueOnce(new Error("relay refused"));

    const response = await app.inject(
      authed({ method: "POST", url: `/api/newsletters/${newsletterId}/send-now` }),
    );
    const { sendRunId } = response.json();

    const [run] = await db.select().from(sendRuns).where(eq(sendRuns.id, sendRunId));
    expect(run?.status).toBe("partial_failure");
    expect(run?.recipientCount).toBe(2);

    const results = await db
      .select()
      .from(sendRunRecipientResults)
      .where(eq(sendRunRecipientResults.sendRunId, sendRunId));
    expect(results).toHaveLength(2);
    expect(results.filter((r) => r.status === "sent")).toHaveLength(1);
    const failed = results.find((r) => r.status === "failed");
    expect(failed?.error).toBe("relay refused");
  });

  it("marks the run failed when every send fails", async () => {
    const smtpProfileId = await createSmtpProfile();
    const sourceId = await createSourceConnection();
    const { groupId } = await createRecipientAndGroup("person@example.com");
    const newsletterId = await createNewsletter(smtpProfileId);

    await app.inject(
      authed({
        method: "POST",
        url: `/api/newsletters/${newsletterId}/sources`,
        payload: { sourceConnectionId: sourceId },
      }),
    );
    await app.inject(
      authed({
        method: "POST",
        url: `/api/newsletters/${newsletterId}/recipient-groups`,
        payload: { groupId },
      }),
    );

    mockRecentlyAdded();
    mockSendMail.mockRejectedValueOnce(new Error("relay refused"));

    const response = await app.inject(
      authed({ method: "POST", url: `/api/newsletters/${newsletterId}/send-now` }),
    );
    const { sendRunId } = response.json();

    const [run] = await db.select().from(sendRuns).where(eq(sendRuns.id, sendRunId));
    expect(run?.status).toBe("failed");

    const results = await db
      .select()
      .from(sendRunRecipientResults)
      .where(eq(sendRunRecipientResults.sendRunId, sendRunId));
    expect(results[0]?.status).toBe("failed");
    expect(results[0]?.error).toBe("relay refused");
  });

  it("returns a structured error instead of a bare 500 when a source is unreachable", async () => {
    const smtpProfileId = await createSmtpProfile();
    const sourceId = await createSourceConnection();
    const { groupId } = await createRecipientAndGroup("person@example.com");
    const newsletterId = await createNewsletter(smtpProfileId);

    await app.inject(
      authed({
        method: "POST",
        url: `/api/newsletters/${newsletterId}/sources`,
        payload: { sourceConnectionId: sourceId },
      }),
    );
    await app.inject(
      authed({
        method: "POST",
        url: `/api/newsletters/${newsletterId}/recipient-groups`,
        payload: { groupId },
      }),
    );

    // Simulates the real "fetch failed" (ECONNREFUSED-style) error a
    // genuinely unreachable source produces.
    mockFetch.mockRejectedValue(new TypeError("fetch failed"));

    const response = await app.inject(
      authed({ method: "POST", url: `/api/newsletters/${newsletterId}/send-now` }),
    );
    expect(response.statusCode).toBe(502);
    const body = response.json();
    expect(body.error).not.toBe("Internal Server Error");
    expect(body.error).toContain("Could not reach one of this newsletter's connected sources");
    expect(mockSendMail).not.toHaveBeenCalled();

    const runsResponse = await app.inject(
      authed({ method: "GET", url: `/api/newsletters/${newsletterId}/send-runs` }),
    );
    const [run] = runsResponse.json().sendRuns;
    expect(run.status).toBe("failed");
    expect(run.error).toContain("fetch failed");
  });

  it("renders with the linked template's compiled MJML instead of the default template", async () => {
    const smtpProfileId = await createSmtpProfile();
    const sourceId = await createSourceConnection();
    const { groupId } = await createRecipientAndGroup("person@example.com");
    const newsletterId = await createNewsletter(smtpProfileId);
    const templateId = await createTemplateWithMjml(CUSTOM_MJML);
    await linkTemplate(newsletterId, templateId);

    await app.inject(
      authed({
        method: "POST",
        url: `/api/newsletters/${newsletterId}/sources`,
        payload: { sourceConnectionId: sourceId },
      }),
    );
    await app.inject(
      authed({
        method: "POST",
        url: `/api/newsletters/${newsletterId}/recipient-groups`,
        payload: { groupId },
      }),
    );

    mockRecentlyAdded();
    mockSendMail.mockResolvedValueOnce({ messageId: "msg-1" });

    const response = await app.inject(
      authed({ method: "POST", url: `/api/newsletters/${newsletterId}/send-now` }),
    );
    expect(response.statusCode).toBe(200);

    const sentMessage = mockSendMail.mock.calls[0]![0];
    expect(sentMessage.html).toContain("Weekly Digest — Custom Template");
    expect(sentMessage.html).toContain("Some Movie");
    expect(sentMessage.html).not.toContain("Sent by LatestArr on");
  });

  it("falls back to the default template when the linked template has no compiled MJML yet", async () => {
    const smtpProfileId = await createSmtpProfile();
    const sourceId = await createSourceConnection();
    const { groupId } = await createRecipientAndGroup("person@example.com");
    const newsletterId = await createNewsletter(smtpProfileId);
    const templateId = await createTemplateWithMjml("");
    await linkTemplate(newsletterId, templateId);

    await app.inject(
      authed({
        method: "POST",
        url: `/api/newsletters/${newsletterId}/sources`,
        payload: { sourceConnectionId: sourceId },
      }),
    );
    await app.inject(
      authed({
        method: "POST",
        url: `/api/newsletters/${newsletterId}/recipient-groups`,
        payload: { groupId },
      }),
    );

    mockRecentlyAdded();
    mockSendMail.mockResolvedValueOnce({ messageId: "msg-1" });

    const response = await app.inject(
      authed({ method: "POST", url: `/api/newsletters/${newsletterId}/send-now` }),
    );
    expect(response.statusCode).toBe(200);

    const sentMessage = mockSendMail.mock.calls[0]![0];
    expect(sentMessage.html).toContain("Sent by LatestArr on");
  });

  it("renders a Media List block's sort=\"mostWatched\" pool from the source's fetchPopularItems capability", async () => {
    const MEDIA_LIST_MJML = `
<mjml>
  <mj-body>
    <mj-section>
      <mj-column>
        {{#mediaList contentType="movie" sort="mostWatched" count="5"}}
        <mj-text>{{title}}</mj-text>
        {{/mediaList}}
      </mj-column>
    </mj-section>
  </mj-body>
</mjml>
`;

    const smtpProfileId = await createSmtpProfile();
    const sourceId = await createSourceConnection();
    const { groupId } = await createRecipientAndGroup("person@example.com");
    const newsletterId = await createNewsletter(smtpProfileId);
    const templateId = await createTemplateWithMjml(MEDIA_LIST_MJML);
    await linkTemplate(newsletterId, templateId);

    await app.inject(
      authed({
        method: "POST",
        url: `/api/newsletters/${newsletterId}/sources`,
        payload: { sourceConnectionId: sourceId },
      }),
    );
    await app.inject(
      authed({
        method: "POST",
        url: `/api/newsletters/${newsletterId}/recipient-groups`,
        payload: { groupId },
      }),
    );

    mockRecentlyAdded();
    // No publicUrl on this newsletter's source connection, so
    // fetchPopularItems skips its own get_server_info lookup too — just
    // top_movies and top_tv.
    mockFetch.mockResolvedValueOnce(
      jsonResponse({
        response: {
          result: "success",
          message: null,
          // Tautulli returns a single block, not an array, for one stat_id (#284).
          data: {
            stat_id: "top_movies",
            rows: [{ rating_key: "9", title: "Most Watched Movie", media_type: "movie", total_plays: 42 }],
          },
        },
      }),
    );
    mockFetch.mockResolvedValueOnce(
      jsonResponse({ response: { result: "success", message: null, data: { stat_id: "top_tv", rows: [] } } }),
    );
    mockSendMail.mockResolvedValueOnce({ messageId: "msg-1" });

    const response = await app.inject(
      authed({ method: "POST", url: `/api/newsletters/${newsletterId}/send-now` }),
    );
    expect(response.statusCode).toBe(200);

    const sentMessage = mockSendMail.mock.calls[0]![0];
    expect(sentMessage.html).toContain("Most Watched Movie");
    expect(sentMessage.html).not.toContain("Some Movie");
  });
});

describe("activity logging", () => {
  function logsMatching(text: string) {
    return getRecentLogs(500).filter((entry) => entry.msg.includes(text));
  }

  async function newsletterWithSourceAndGroup(...emails: string[]) {
    const smtpProfileId = await createSmtpProfile();
    const sourceId = await createSourceConnection();
    const { groupId } = await createRecipientAndGroup(...emails);
    const newsletterId = await createNewsletter(smtpProfileId);
    await app.inject(
      authed({ method: "POST", url: `/api/newsletters/${newsletterId}/sources`, payload: { sourceConnectionId: sourceId } }),
    );
    await app.inject(
      authed({ method: "POST", url: `/api/newsletters/${newsletterId}/recipient-groups`, payload: { groupId } }),
    );
    return newsletterId;
  }

  beforeEach(() => clearLogBuffer());

  it("logs settings changes with the admin who made them", async () => {
    await newsletterWithSourceAndGroup("person@example.com");

    for (const message of [
      'Added tautulli source "Tautulli"',
      'Added email server "Primary"',
      'Created group "Household"',
      "Added recipient person@example.com",
      'Added person@example.com to group "Household"',
      'Created newsletter "Weekly Digest"',
      'Linked source "Tautulli" to newsletter "Weekly Digest"',
      'Linked group "Household" to newsletter "Weekly Digest"',
    ]) {
      const [entry] = logsMatching(message);
      expect(entry, message).toBeDefined();
      expect(entry!.level).toBe(30);
      expect(entry!.user).toBe("admin@example.com");
    }
    expect(logsMatching("Scheduler updated")).toHaveLength(0);
  });

  it("logs a successful manual send once, with its counts and who triggered it", async () => {
    const newsletterId = await newsletterWithSourceAndGroup("person@example.com");
    mockRecentlyAdded();
    mockSendMail.mockResolvedValueOnce({ messageId: "msg-1" });

    await app.inject(authed({ method: "POST", url: `/api/newsletters/${newsletterId}/send-now` }));

    expect(logsMatching('Sending newsletter "Weekly Digest"')).toHaveLength(1);
    const [done] = logsMatching('Sent "Weekly Digest" to 1 recipient (1 item)');
    expect(done).toMatchObject({
      level: 30,
      trigger: "manual",
      user: "admin@example.com",
      newsletterId,
      status: "success",
      sent: 1,
      failed: 0,
    });
  });

  it("warns about each undeliverable recipient and the partial send", async () => {
    const newsletterId = await newsletterWithSourceAndGroup("ok@example.com", "bad@example.com");
    mockRecentlyAdded();
    mockSendMail.mockResolvedValueOnce({ messageId: "msg-1" }).mockRejectedValueOnce(new Error("relay refused"));

    await app.inject(authed({ method: "POST", url: `/api/newsletters/${newsletterId}/send-now` }));

    const [recipient] = logsMatching('Couldn\'t deliver "Weekly Digest" to bad@example.com');
    expect(recipient?.level).toBe(40);
    expect(recipient?.err?.message).toBe("relay refused");
    const [summary] = logsMatching('Sent "Weekly Digest" to 1 of 2 recipients; 1 failed');
    expect(summary?.level).toBe(40);
  });

  it("names the unreachable source and logs the failed send exactly once", async () => {
    const newsletterId = await newsletterWithSourceAndGroup("person@example.com");
    mockFetch.mockRejectedValue(new TypeError("fetch failed"));

    await app.inject(authed({ method: "POST", url: `/api/newsletters/${newsletterId}/send-now` }));

    expect(logsMatching('Couldn\'t fetch from source "Tautulli"')[0]?.level).toBe(40);
    const errors = getRecentLogs(500).filter((entry) => entry.level >= 50);
    expect(errors).toHaveLength(1);
    expect(errors[0]!.msg).toContain('Newsletter "Weekly Digest" failed to send');
  });

  it("warns, rather than errors, when a newsletter can't be sent as configured", async () => {
    const newsletterId = await createNewsletter();
    await app.inject(authed({ method: "POST", url: `/api/newsletters/${newsletterId}/send-now` }));

    const [entry] = logsMatching('Didn\'t send newsletter "Weekly Digest": Newsletter has no email server configured');
    expect(entry?.level).toBe(40);
    expect(getRecentLogs(500).filter((e) => e.level >= 50)).toHaveLength(0);
  });

  it("logs sign-ins and failed sign-in attempts", async () => {
    await app.inject({
      method: "POST",
      url: "/api/auth/login",
      payload: { email: "admin@example.com", password: "wrong-password-here" },
    });
    await app.inject({
      method: "POST",
      url: "/api/auth/login",
      payload: { email: "admin@example.com", password: "a-very-long-password" },
    });

    expect(logsMatching("Failed sign-in attempt for admin@example.com")[0]?.level).toBe(40);
    expect(logsMatching("admin@example.com signed in")[0]?.level).toBe(30);
    expect(JSON.stringify(getRecentLogs(500))).not.toContain("a-very-long-password");
  });
});

describe("preview and test send", () => {
  beforeEach(() => clearLogBuffer());

  async function linkedNewsletter(smtp = true) {
    const smtpProfileId = smtp ? await createSmtpProfile() : undefined;
    const sourceId = await createSourceConnection();
    const { groupId } = await createRecipientAndGroup("person@example.com");
    const newsletterId = await createNewsletter(smtpProfileId);
    await app.inject(
      authed({ method: "POST", url: `/api/newsletters/${newsletterId}/sources`, payload: { sourceConnectionId: sourceId } }),
    );
    await app.inject(
      authed({ method: "POST", url: `/api/newsletters/${newsletterId}/recipient-groups`, payload: { groupId } }),
    );
    return newsletterId;
  }

  function mockRecentlyAddedWithPoster() {
    mockFetch.mockResolvedValueOnce(
      jsonResponse({
        response: {
          result: "success",
          message: null,
          data: {
            recently_added: [
              {
                rating_key: "1",
                title: "Some Movie",
                full_title: "Some Movie",
                media_type: "movie",
                added_at: String(Math.floor(Date.now() / 1000)),
                thumb: "/library/metadata/1/thumb/1",
              },
            ],
          },
        },
      }),
    );
  }

  it("previews the next issue without sending or recording a send-run, with posters inlined", async () => {
    const newsletterId = await linkedNewsletter(false);
    mockRecentlyAddedWithPoster();
    const { default: sharp } = await import("sharp");
    const png = await sharp({ create: { width: 4, height: 6, channels: 3, background: "#ef5d86" } }).png().toBuffer();
    mockFetch.mockResolvedValueOnce({
      ok: true,
      status: 200,
      headers: new Headers({ "content-type": "image/png" }),
      arrayBuffer: async () => png.buffer.slice(png.byteOffset, png.byteOffset + png.byteLength),
    });

    const response = await app.inject(authed({ method: "POST", url: `/api/newsletters/${newsletterId}/preview` }));

    expect(response.statusCode).toBe(200);
    const body = response.json();
    expect(body.subject).toBe("Weekly Digest");
    expect(body.items).toEqual([{ title: "Some Movie", kind: "movie" }]);
    expect(body.html).toContain("Some Movie");
    expect(body.html).toContain("data:image/");
    expect(body.html).not.toContain("cid:");
    expect(mockSendMail).not.toHaveBeenCalled();
    expect(await db.select().from(sendRuns)).toHaveLength(0);
  });

  it("marks a source that a preview read as working, so it stops reading as untested (#512)", async () => {
    const newsletterId = await linkedNewsletter(false);
    const [before] = await db.select().from(sourceConnections);
    expect(before!.status).toBe("unconfigured");
    mockRecentlyAdded();

    const response = await app.inject(authed({ method: "POST", url: `/api/newsletters/${newsletterId}/preview` }));

    expect(response.statusCode).toBe(200);
    const [after] = await db.select().from(sourceConnections);
    expect(after!.status).toBe("ok");
    expect(after!.lastCheckedAt).toBeInstanceOf(Date);
    expect(after!.lastError).toBeNull();
  });

  it("previews without an email server, but 502s with a readable reason when a source is unreachable", async () => {
    const newsletterId = await linkedNewsletter(false);
    mockFetch.mockRejectedValue(new TypeError("fetch failed"));

    const response = await app.inject(authed({ method: "POST", url: `/api/newsletters/${newsletterId}/preview` }));

    expect(response.statusCode).toBe(502);
    expect(response.json().error).toContain("Could not reach one of this newsletter's connected sources");
    expect(logsMatchingPreview(`Couldn't preview newsletter "Weekly Digest"`)).toHaveLength(1);
  });

  it("sends a test copy to one address only, marked [Test], without a send-run", async () => {
    const newsletterId = await linkedNewsletter();
    mockRecentlyAdded();
    mockSendMail.mockResolvedValueOnce({ messageId: "test-1" });

    const response = await app.inject(
      authed({ method: "POST", url: `/api/newsletters/${newsletterId}/send-test`, payload: { to: "me@example.com" } }),
    );

    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({ messageId: "test-1" });
    expect(mockSendMail).toHaveBeenCalledTimes(1);
    const message = mockSendMail.mock.calls[0]![0];
    expect(message.to).toBe("me@example.com");
    expect(message.subject).toBe("[Test] Weekly Digest");
    expect(message.html).toContain("Some Movie");
    expect(await db.select().from(sendRuns)).toHaveLength(0);
    const [entry] = logsMatchingPreview(`Sent a test of "Weekly Digest" to me@example.com`);
    expect(entry).toMatchObject({ level: 30, trigger: "test", user: "admin@example.com" });
  });

  it("rejects a test send with no email server or an invalid address", async () => {
    const withoutSmtp = await linkedNewsletter(false);
    const noSmtp = await app.inject(
      authed({ method: "POST", url: `/api/newsletters/${withoutSmtp}/send-test`, payload: { to: "me@example.com" } }),
    );
    expect(noSmtp.statusCode).toBe(400);

    const badAddress = await app.inject(
      authed({ method: "POST", url: `/api/newsletters/${withoutSmtp}/send-test`, payload: { to: "not-an-email" } }),
    );
    expect(badAddress.statusCode).toBe(400);
    expect(mockSendMail).not.toHaveBeenCalled();
  });

  it("404s both for an unknown newsletter", async () => {
    const preview = await app.inject(authed({ method: "POST", url: "/api/newsletters/nope/preview" }));
    const test = await app.inject(
      authed({ method: "POST", url: "/api/newsletters/nope/send-test", payload: { to: "me@example.com" } }),
    );
    expect(preview.statusCode).toBe(404);
    expect(test.statusCode).toBe(404);
  });

  function logsMatchingPreview(text: string) {
    return getRecentLogs(500).filter((entry) => entry.msg.includes(text));
  }
});

describe("skip when there's nothing new", () => {
  beforeEach(() => clearLogBuffer());

  async function emptyNewsletter(skipWhenEmpty?: boolean) {
    const smtpProfileId = await createSmtpProfile();
    const sourceId = await createSourceConnection();
    const { groupId } = await createRecipientAndGroup("person@example.com");
    const newsletterId = await createNewsletter(smtpProfileId);
    if (skipWhenEmpty !== undefined) {
      await app.inject(authed({ method: "PATCH", url: `/api/newsletters/${newsletterId}`, payload: { skipWhenEmpty } }));
    }
    await app.inject(
      authed({ method: "POST", url: `/api/newsletters/${newsletterId}/sources`, payload: { sourceConnectionId: sourceId } }),
    );
    await app.inject(
      authed({ method: "POST", url: `/api/newsletters/${newsletterId}/recipient-groups`, payload: { groupId } }),
    );
    return newsletterId;
  }

  function mockNothingAdded() {
    mockFetch.mockResolvedValueOnce(
      jsonResponse({ response: { result: "success", message: null, data: { recently_added: [] } } }),
    );
  }

  it("turns the option on for newly created newsletters", async () => {
    const newsletterId = await createNewsletter();
    const [row] = await db.select().from(newsletters).where(eq(newsletters.id, newsletterId));
    expect(row?.skipWhenEmpty).toBe(true);
  });

  it("records a scheduled send with nothing new as skipped, without emailing anyone", async () => {
    const newsletterId = await emptyNewsletter();
    mockNothingAdded();

    const { sendRunId } = await runNewsletter(db, newsletterId, { trigger: "scheduled" });

    const [run] = await db.select().from(sendRuns).where(eq(sendRuns.id, sendRunId));
    expect(run?.status).toBe("skipped");
    expect(run?.startedAt).toBeInstanceOf(Date);
    expect(run?.renderedHtml).toBeNull();
    expect(mockSendMail).not.toHaveBeenCalled();
    const [entry] = getRecentLogs(500).filter((e) => e.msg.includes(`Skipped "Weekly Digest": nothing new in the last 7 days`));
    expect(entry).toMatchObject({ level: 30, trigger: "scheduled" });
  });

  it("still sends when Send now is pressed, even with nothing new", async () => {
    const newsletterId = await emptyNewsletter();
    mockNothingAdded();
    mockSendMail.mockResolvedValueOnce({ messageId: "msg-1" });

    const response = await app.inject(authed({ method: "POST", url: `/api/newsletters/${newsletterId}/send-now` }));

    const [run] = await db.select().from(sendRuns).where(eq(sendRuns.id, response.json().sendRunId));
    expect(run?.status).toBe("success");
    expect(mockSendMail).toHaveBeenCalledTimes(1);
  });

  it("sends an empty scheduled issue when the option is turned off", async () => {
    const newsletterId = await emptyNewsletter(false);
    mockNothingAdded();
    mockSendMail.mockResolvedValueOnce({ messageId: "msg-1" });

    const { sendRunId } = await runNewsletter(db, newsletterId, { trigger: "scheduled" });

    const [run] = await db.select().from(sendRuns).where(eq(sendRuns.id, sendRunId));
    expect(run?.status).toBe("success");
    expect(mockSendMail).toHaveBeenCalledTimes(1);
  });
});

describe("designs in the send pipeline", () => {
  async function newsletterWithSource() {
    const sourceId = await createSourceConnection();
    const newsletterId = await createNewsletter();
    await app.inject(
      authed({ method: "POST", url: `/api/newsletters/${newsletterId}/sources`, payload: { sourceConnectionId: sourceId } }),
    );
    return newsletterId;
  }

  it("renders a newsletter with its linked design", async () => {
    const newsletterId = await newsletterWithSource();
    const created = await app.inject(
      authed({
        method: "POST",
        url: "/api/templates",
        payload: {
          name: "Compact",
          settings: { layout: "compact", content: { intro: "Hey folks!", ctas: [{ label: "Open Plex", url: "https://app.plex.tv/" }] } },
        },
      }),
    );
    await app.inject(
      authed({ method: "PATCH", url: `/api/newsletters/${newsletterId}`, payload: { templateId: created.json().template.id } }),
    );
    mockRecentlyAdded();

    const response = await app.inject(authed({ method: "POST", url: `/api/newsletters/${newsletterId}/preview` }));

    expect(response.statusCode).toBe(200);
    expect(response.json().html).toContain("padding:9px 0;border-top:1px solid");
    expect(response.json().html).toContain("Some Movie");
    // The intro and buttons come from the design, not the newsletter.
    expect(response.json().html).toContain("Hey folks!");
    expect(response.json().html).toContain("https://app.plex.tv/");
  });

  it("previews unsaved design settings against the newsletter's real items without saving them", async () => {
    const newsletterId = await newsletterWithSource();
    mockRecentlyAdded();

    const response = await app.inject(
      authed({ method: "POST", url: `/api/newsletters/${newsletterId}/preview`, payload: { design: { layout: "grid" } } }),
    );

    expect(response.json().html).toContain("display:inline-block;width:50%");
    expect(response.json().html).toContain("Some Movie");
    const [row] = await db.select().from(newsletters).where(eq(newsletters.id, newsletterId));
    expect(row?.templateId).toBeNull();
  });
});

// #391: a Plex server and the Tautulli watching it return the same new
// items. Linked to one newsletter, each item used to be listed twice.
describe("a Plex server and its Tautulli linked to one newsletter", () => {
  const now = Math.floor(Date.now() / 1000);

  // Answers both apps by address, as a real pair would. `plexItems` and
  // `tautulliItems` are each app's newest films, as [rating key, title];
  // `plexRows` and `tautulliRows` replace them with rows as given.
  function mockPlexAndTautulli(options: {
    plexServer: string;
    tautulliServer: string | null;
    plexItems: [string, string][];
    tautulliItems: [string, string][];
    plexRows?: Record<string, unknown>[];
    tautulliRows?: Record<string, unknown>[];
  }) {
    mockFetch.mockImplementation((input: unknown) => {
      const url = new URL(String(input));
      if (url.host === "plex.local:32400") {
        if (url.pathname === "/identity")
          return Promise.resolve(jsonResponse({ MediaContainer: { machineIdentifier: options.plexServer } }));
        // One library, read on its own (#466).
        if (url.pathname === "/library/sections") {
          return Promise.resolve(jsonResponse({ MediaContainer: { Directory: [{ key: "1", title: "Library", type: options.plexRows ? "show" : "movie" }] } }));
        }
        if (url.pathname === "/library/sections/1/recentlyAdded") {
          const first = url.searchParams.get("X-Plex-Container-Start") === "0";
          const Metadata = first
            ? (options.plexRows ??
              options.plexItems.map(([ratingKey, title]) => ({ ratingKey, type: "movie", title, summary: "From Plex.", addedAt: now })))
            : [];
          return Promise.resolve(jsonResponse({ MediaContainer: { Metadata } }));
        }
      }
      if (url.host === "tautulli.local:8181") {
        const cmd = url.searchParams.get("cmd");
        // As a real Tautulli answers (#459): get_server_id gives no server.
        if (cmd === "get_server_id") {
          return Promise.resolve(jsonResponse({ response: { result: "success", message: null, data: { identifier: null } } }));
        }
        if (cmd === "get_server_info") {
          if (options.tautulliServer === null) return Promise.resolve(jsonResponse({}, false, 500));
          return Promise.resolve(
            jsonResponse({ response: { result: "success", message: null, data: { pms_identifier: options.tautulliServer } } }),
          );
        }
        if (cmd === "get_recently_added") {
          const first = url.searchParams.get("start") === "0";
          const recently_added = first
            ? (options.tautulliRows ?? options.tautulliItems.map(([rating_key, title]) => ({
                rating_key,
                title,
                full_title: title,
                media_type: "movie",
                added_at: String(now),
                summary: "From Tautulli.",
                genres: ["Science fiction"],
              })))
            : [];
          return Promise.resolve(jsonResponse({ response: { result: "success", message: null, data: { recently_added } } }));
        }
      }
      return Promise.reject(new Error(`Unexpected request to ${url.host}${url.pathname}`));
    });
  }

  async function newsletterWithBoth() {
    const tautulliId = await createSourceConnection();
    const plex = await app.inject(
      authed({
        method: "POST",
        url: "/api/sources",
        payload: { name: "Home Plex", kind: "plex", baseUrl: "http://plex.local:32400", credentials: { token: "tok" } },
      }),
    );
    const newsletterId = await createNewsletter();
    for (const sourceConnectionId of [tautulliId, plex.json().source.id as string]) {
      await app.inject(
        authed({ method: "POST", url: `/api/newsletters/${newsletterId}/sources`, payload: { sourceConnectionId } }),
      );
    }
    return newsletterId;
  }

  async function previewTitles(newsletterId: string): Promise<string[]> {
    const response = await app.inject(authed({ method: "POST", url: `/api/newsletters/${newsletterId}/preview` }));
    expect(response.statusCode).toBe(200);
    return (response.json().items as { title: string }[]).map((item) => item.title).sort();
  }

  it("lists each item once, keeping what only one of them returned", async () => {
    const newsletterId = await newsletterWithBoth();
    mockPlexAndTautulli({
      plexServer: "srv-home",
      tautulliServer: "srv-home",
      plexItems: [["1", "Dune"], ["2", "Heat"]],
      tautulliItems: [["1", "Dune"], ["2", "Heat"], ["3", "Alien"]],
    });

    expect(await previewTitles(newsletterId)).toEqual(["Alien", "Dune", "Heat"]);
  });

  it("uses Plex's copy of an item both return", async () => {
    const newsletterId = await newsletterWithBoth();
    mockPlexAndTautulli({
      plexServer: "srv-home",
      tautulliServer: "srv-home",
      plexItems: [["1", "Dune"]],
      tautulliItems: [["1", "Dune"]],
    });

    const response = await app.inject(authed({ method: "POST", url: `/api/newsletters/${newsletterId}/preview` }));
    expect(response.json().html).toContain("From Plex.");
    expect(response.json().html).not.toContain("From Tautulli.");
  });

  it("doesn't merge two different servers whose rating keys match", async () => {
    const newsletterId = await newsletterWithBoth();
    mockPlexAndTautulli({
      plexServer: "srv-home",
      tautulliServer: "srv-cabin",
      plexItems: [["1", "Dune"]],
      tautulliItems: [["1", "Heat"]],
    });

    expect(await previewTitles(newsletterId)).toEqual(["Dune", "Heat"]);
  });

  // #466: Tautulli lists a new episode as its season, Plex as the episode.
  it("lists a new episode once, as the episode, when Tautulli lists its season", async () => {
    const newsletterId = await newsletterWithBoth();
    mockPlexAndTautulli({
      plexServer: "srv-home",
      tautulliServer: "srv-home",
      plexItems: [],
      tautulliItems: [],
      plexRows: [
        {
          ratingKey: "88",
          parentRatingKey: "80",
          type: "episode",
          title: "Judith & Michael",
          grandparentTitle: "Cupertino",
          parentIndex: 1,
          index: 8,
          addedAt: now,
        },
      ],
      tautulliRows: [
        { rating_key: "80", media_type: "season", title: "Season 1", parent_title: "Cupertino", full_title: "Season 1", added_at: String(now) },
      ],
    });

    const response = await app.inject(authed({ method: "POST", url: `/api/newsletters/${newsletterId}/preview` }));
    const items = response.json().items as { title: string; kind: string }[];
    expect(items.map((item) => [item.kind, item.title])).toEqual([["tv_episode", "Cupertino"]]);
    expect(response.json().html).toContain("S01E08 - Judith &amp; Michael");
  });

  it("lists both copies, rather than guess, when Tautulli can't say which server it watches", async () => {
    const newsletterId = await newsletterWithBoth();
    mockPlexAndTautulli({
      plexServer: "srv-home",
      tautulliServer: null,
      plexItems: [["1", "Dune"]],
      tautulliItems: [["1", "Dune"]],
    });

    expect(await previewTitles(newsletterId)).toEqual(["Dune", "Dune"]);
  });
});

// #383: each copy carries its recipient's own unsubscribe link and the
// one-click headers; anyone who unsubscribed is skipped and recorded.
describe("unsubscribing", () => {
  const ORIGIN = "https://news.example.com";

  async function newsletterFor(...emails: string[]) {
    const smtpProfileId = await createSmtpProfile();
    const sourceId = await createSourceConnection();
    const { groupId } = await createRecipientAndGroup(...emails);
    const newsletterId = await createNewsletter(smtpProfileId);
    await app.inject(
      authed({ method: "POST", url: `/api/newsletters/${newsletterId}/sources`, payload: { sourceConnectionId: sourceId } }),
    );
    await app.inject(
      authed({ method: "POST", url: `/api/newsletters/${newsletterId}/recipient-groups`, payload: { groupId } }),
    );
    return newsletterId;
  }

  async function tokenOf(email: string): Promise<string> {
    const [row] = await db.select().from(recipientsTable).where(eq(recipientsTable.email, email));
    return row!.unsubscribeToken;
  }

  beforeEach(() => {
    process.env.WEB_ORIGIN = ORIGIN;
  });
  afterEach(() => {
    delete process.env.WEB_ORIGIN;
  });

  it("gives each copy its own link and one-click headers, and stores none of them", async () => {
    const newsletterId = await newsletterFor("a@example.com", "b@example.com");
    mockRecentlyAdded();
    mockSendMail.mockResolvedValue({ messageId: "msg" });

    const response = await app.inject(authed({ method: "POST", url: `/api/newsletters/${newsletterId}/send-now` }));
    expect(response.statusCode).toBe(200);

    const sent = mockSendMail.mock.calls.map(([message]) => message);
    expect(sent).toHaveLength(2);
    for (const message of sent) {
      const token = await tokenOf(message.to);
      expect(message.html).toContain(`${ORIGIN}/unsubscribe#${token}`);
      expect(message.text).toContain(`${ORIGIN}/unsubscribe#${token}`);
      expect(message.headers).toEqual({
        "List-Unsubscribe": `<${ORIGIN}/api/unsubscribe/${token}>`,
        "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
      });
    }
    expect(sent[0].html).not.toContain(await tokenOf(sent[1].to));
    // What's kept with the send has no one's token.
    const [run] = await db.select().from(sendRuns).where(eq(sendRuns.id, response.json().sendRunId));
    expect(run?.renderedHtml).toContain("/unsubscribe#latestarr-unsubscribe-token");
    expect(run?.renderedHtml).not.toContain(await tokenOf("a@example.com"));
  });

  it("skips someone who unsubscribed, and says so in the send's results", async () => {
    const newsletterId = await newsletterFor("a@example.com", "gone@example.com");
    const unsubscribe = await app.inject({
      method: "POST",
      url: `/api/unsubscribe/${await tokenOf("gone@example.com")}`,
      headers: { "content-type": "application/x-www-form-urlencoded" },
      payload: "List-Unsubscribe=One-Click",
    });
    expect(unsubscribe.statusCode).toBe(200);
    mockRecentlyAdded();
    mockSendMail.mockResolvedValue({ messageId: "msg" });

    const response = await app.inject(authed({ method: "POST", url: `/api/newsletters/${newsletterId}/send-now` }));
    expect(mockSendMail.mock.calls.map(([message]) => message.to)).toEqual(["a@example.com"]);
    const results = await db
      .select({ status: sendRunRecipientResults.status })
      .from(sendRunRecipientResults)
      .where(eq(sendRunRecipientResults.sendRunId, response.json().sendRunId));
    expect(results.map((r) => r.status).sort()).toEqual(["sent", "skipped_unsubscribed"]);
    const [run] = await db.select().from(sendRuns).where(eq(sendRuns.id, response.json().sendRunId));
    expect(run?.recipientCount).toBe(1);
  });

  it("goes without a link or headers when WEB_ORIGIN isn't set, and says so", async () => {
    delete process.env.WEB_ORIGIN;
    clearLogBuffer();
    const newsletterId = await newsletterFor("a@example.com");
    mockRecentlyAdded();
    mockSendMail.mockResolvedValue({ messageId: "msg" });

    await app.inject(authed({ method: "POST", url: `/api/newsletters/${newsletterId}/send-now` }));
    const [message] = mockSendMail.mock.calls[0]!;
    expect(message.html).not.toContain("Unsubscribe");
    expect(message.headers).toBeUndefined();
    expect(getRecentLogs(500).some((entry) => entry.msg.includes("without an unsubscribe link"))).toBe(true);
  });

  // An install nobody outside can reach.
  it("without a reachable address, offers unsubscribing by reply to an address someone reads", async () => {
    delete process.env.WEB_ORIGIN;
    clearLogBuffer();
    const newsletterId = await newsletterFor("a@example.com");
    await db
      .update(newsletters)
      .set({ senderIdentity: { fromEmail: "news@example.com", replyTo: "me@example.com" } })
      .where(eq(newsletters.id, newsletterId));
    mockRecentlyAdded();
    mockSendMail.mockResolvedValue({ messageId: "msg" });

    await app.inject(authed({ method: "POST", url: `/api/newsletters/${newsletterId}/send-now` }));
    const [message] = mockSendMail.mock.calls[0]!;
    expect(message.replyTo).toBe("me@example.com");
    expect(message.headers).toEqual({ "List-Unsubscribe": "<mailto:me@example.com?subject=Unsubscribe>" });
    expect(message.html).toContain("Reply and ask to unsubscribe.");
    expect(
      getRecentLogs(500).some((entry) => entry.msg.includes("They can still unsubscribe by replying to me@example.com")),
    ).toBe(true);
  });

  it("warns when the link only works on your own network", async () => {
    process.env.WEB_ORIGIN = "http://192.168.1.10:3000";
    clearLogBuffer();
    const newsletterId = await newsletterFor("a@example.com");
    mockRecentlyAdded();
    mockSendMail.mockResolvedValue({ messageId: "msg" });

    await app.inject(authed({ method: "POST", url: `/api/newsletters/${newsletterId}/send-now` }));
    const [message] = mockSendMail.mock.calls[0]!;
    expect(message.html).toContain("http://192.168.1.10:3000/unsubscribe#");
    expect(
      getRecentLogs(500).some((entry) => entry.msg.includes("only work on your own network (http://192.168.1.10:3000)")),
    ).toBe(true);
  });

  it("gives a preview and a test send a link that isn't anyone's", async () => {
    const newsletterId = await newsletterFor("a@example.com");
    mockRecentlyAdded();
    const preview = await app.inject(authed({ method: "POST", url: `/api/newsletters/${newsletterId}/preview` }));
    expect(preview.json().html).toContain(`${ORIGIN}/unsubscribe#preview`);
    expect(preview.json().html).not.toContain(await tokenOf("a@example.com"));

    mockRecentlyAdded();
    mockSendMail.mockResolvedValueOnce({ messageId: "msg" });
    await app.inject(
      authed({ method: "POST", url: `/api/newsletters/${newsletterId}/send-test`, payload: { to: "me@example.com" } }),
    );
    const [message] = mockSendMail.mock.calls[0]!;
    expect(message.html).toContain(`${ORIGIN}/unsubscribe#preview`);
    expect(message.headers).toBeUndefined();
  });
});

// #392: two different servers over the same files, Plex and Jellyfin.
describe("Plex and Jellyfin over the same films, linked to one newsletter", () => {
  const now = new Date();

  function mockPlexAndJellyfin() {
    mockFetch.mockImplementation((input: unknown) => {
      const url = new URL(String(input));
      if (url.host === "plex.local:32400") {
        if (url.pathname === "/identity") return Promise.resolve(jsonResponse({ MediaContainer: { machineIdentifier: "srv-plex" } }));
        if (url.pathname === "/library/sections") {
          return Promise.resolve(jsonResponse({ MediaContainer: { Directory: [{ key: "1", title: "Films", type: "movie" }] } }));
        }
        if (url.pathname === "/library/sections/1/recentlyAdded") {
          const first = url.searchParams.get("X-Plex-Container-Start") === "0";
          const Metadata = first
            ? [
                { ratingKey: "1", type: "movie", title: "Dune", addedAt: Math.floor(now.getTime() / 1000), Guid: [{ id: "imdb://tt1160419" }] },
                { ratingKey: "2", type: "movie", title: "Heat", addedAt: Math.floor(now.getTime() / 1000), Guid: [{ id: "tmdb://949" }] },
              ]
            : [];
          return Promise.resolve(jsonResponse({ MediaContainer: { Metadata } }));
        }
      }
      if (url.host === "jellyfin.local:8096") {
        if (url.pathname === "/System/Info") return Promise.resolve(jsonResponse({ Id: "srv-jf", ServerName: "Jellyfin" }));
        if (url.pathname === "/Items") {
          const first = url.searchParams.get("StartIndex") === "0";
          const Items = first
            ? [
                { Id: "a", Name: "Dune", Type: "Movie", DateCreated: now.toISOString(), ProviderIds: { Imdb: "tt1160419", Tmdb: "438631" } },
                { Id: "b", Name: "Heat", Type: "Movie", DateCreated: now.toISOString(), ProviderIds: { Tmdb: "949" } },
                { Id: "c", Name: "Alien", Type: "Movie", DateCreated: now.toISOString(), ProviderIds: { Imdb: "tt0078748" } },
              ]
            : [];
          return Promise.resolve(jsonResponse({ Items }));
        }
      }
      return Promise.reject(new Error(`Unexpected request to ${url.host}${url.pathname}`));
    });
  }

  async function newsletterWithBoth() {
    const newsletterId = await createNewsletter();
    for (const payload of [
      { name: "Plex", kind: "plex", baseUrl: "http://plex.local:32400", credentials: { token: "tok" } },
      { name: "Jellyfin", kind: "jellyfin", baseUrl: "http://jellyfin.local:8096", credentials: { apiKey: "key" } },
    ]) {
      const source = await app.inject(authed({ method: "POST", url: "/api/sources", payload }));
      await app.inject(
        authed({ method: "POST", url: `/api/newsletters/${newsletterId}/sources`, payload: { sourceConnectionId: source.json().source.id } }),
      );
    }
    return newsletterId;
  }

  async function previewTitles(newsletterId: string): Promise<string[]> {
    const response = await app.inject(authed({ method: "POST", url: `/api/newsletters/${newsletterId}/preview` }));
    expect(response.statusCode).toBe(200);
    return (response.json().items as { title: string }[]).map((item) => item.title).sort();
  }

  it("lists each film twice until the newsletter is set to show it once", async () => {
    const newsletterId = await newsletterWithBoth();
    mockPlexAndJellyfin();
    expect(await previewTitles(newsletterId)).toEqual(["Alien", "Dune", "Dune", "Heat", "Heat"]);

    const saved = await app.inject(
      authed({ method: "PATCH", url: `/api/newsletters/${newsletterId}`, payload: { showOnceAcrossServers: true } }),
    );
    expect(saved.json().newsletter.showOnceAcrossServers).toBe(true);
    expect(await previewTitles(newsletterId)).toEqual(["Alien", "Dune", "Heat"]);
  });
});
