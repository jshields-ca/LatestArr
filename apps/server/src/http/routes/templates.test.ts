import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { createDb, designImages, runMigrations, sourceConnections, type Db, users } from "@latestarr/db";
import type { FastifyInstance } from "fastify";
import sharp from "sharp";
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
  dir = mkdtempSync(path.join(tmpdir(), "latestarr-templates-test-"));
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
});

function authed(overrides: Record<string, unknown>) {
  return { cookies: { latestarr_session: sessionCookie }, ...overrides };
}

describe("POST /templates", () => {
  it("rejects a missing name", async () => {
    const response = await app.inject(
      authed({ method: "POST", url: "/api/templates", payload: {} }),
    );
    expect(response.statusCode).toBe(400);
  });

  it("creates an options design with the defaults when given only a name", async () => {
    const response = await app.inject(
      authed({ method: "POST", url: "/api/templates", payload: { name: "Weekly digest" } }),
    );
    expect(response.statusCode).toBe(201);
    expect(response.json().template).toMatchObject({ name: "Weekly digest", mode: "design", compiledMjml: null });
  });

  it("creates a code design from compiled MJML", async () => {
    const response = await app.inject(
      authed({
        method: "POST",
        url: "/api/templates",
        payload: { name: "Weekly digest", compiledMjml: "<mjml><mj-body></mj-body></mjml>" },
      }),
    );
    expect(response.statusCode).toBe(201);
    expect(response.json().template).toMatchObject({ mode: "code", compiledMjml: "<mjml><mj-body></mj-body></mjml>" });
  });
});

describe("template lifecycle", () => {
  async function createTemplate() {
    const response = await app.inject(
      authed({ method: "POST", url: "/api/templates", payload: { name: "Weekly digest" } }),
    );
    return response.json().template.id as string;
  }

  it("lists and fetches", async () => {
    const id = await createTemplate();

    const listResponse = await app.inject(authed({ method: "GET", url: "/api/templates" }));
    expect(listResponse.json().templates).toHaveLength(1);

    const getResponse = await app.inject(authed({ method: "GET", url: `/api/templates/${id}` }));
    expect(getResponse.json().template.id).toBe(id);
  });

  it("returns 404 for an unknown id on get/update", async () => {
    const getResponse = await app.inject(authed({ method: "GET", url: "/api/templates/nope" }));
    expect(getResponse.statusCode).toBe(404);

    const patchResponse = await app.inject(
      authed({ method: "PATCH", url: "/api/templates/nope", payload: { name: "x" } }),
    );
    expect(patchResponse.statusCode).toBe(404);
  });

  it("updates the name and settings independently", async () => {
    const id = await createTemplate();

    const restyled = await app.inject(
      authed({ method: "PATCH", url: `/api/templates/${id}`, payload: { settings: { layout: "grid" } } }),
    );
    const renamed = await app.inject(
      authed({ method: "PATCH", url: `/api/templates/${id}`, payload: { name: "Renamed" } }),
    );
    expect(restyled.json().template.settings.layout).toBe("grid");
    expect(renamed.json().template).toMatchObject({ name: "Renamed", settings: { layout: "grid" } });
  });

  it("updates compiledMjml", async () => {
    const id = await createTemplate();

    const response = await app.inject(
      authed({
        method: "PATCH",
        url: `/api/templates/${id}`,
        payload: { compiledMjml: "<mjml><mj-body></mj-body></mjml>" },
      }),
    );
    expect(response.json().template.compiledMjml).toBe("<mjml><mj-body></mj-body></mjml>");
  });

  it("deletes", async () => {
    const id = await createTemplate();
    const deleteResponse = await app.inject(authed({ method: "DELETE", url: `/api/templates/${id}` }));
    expect(deleteResponse.statusCode).toBe(204);

    const getResponse = await app.inject(authed({ method: "GET", url: `/api/templates/${id}` }));
    expect(getResponse.statusCode).toBe(404);
  });

  it("deletes a design a newsletter uses, switching that newsletter to Default", async () => {
    const id = await createTemplate();
    const created = await app.inject(
      authed({
        method: "POST",
        url: "/api/newsletters",
        payload: { name: "Weekly", scheduleCron: "0 9 * * 1", templateId: id },
      }),
    );
    const newsletterId = created.json().newsletter.id;

    const deleteResponse = await app.inject(authed({ method: "DELETE", url: `/api/templates/${id}` }));
    expect(deleteResponse.statusCode).toBe(204);

    const newsletter = await app.inject(authed({ method: "GET", url: `/api/newsletters/${newsletterId}` }));
    expect(newsletter.json().newsletter.templateId).toBeNull();
  });
});

describe("auth gating", () => {
  it("rejects unauthenticated requests", async () => {
    const response = await app.inject({ method: "GET", url: "/api/templates" });
    expect(response.statusCode).toBe(401);
  });
});

describe("designs", () => {
  it("creates a design from settings, filling in defaults for anything left out", async () => {
    const response = await app.inject(
      authed({ method: "POST", url: "/api/templates", payload: { name: "Dark", settings: { layout: "compact", colors: { background: "#101820" } } } }),
    );
    expect(response.statusCode).toBe(201);
    const { template } = response.json();
    expect(template.mode).toBe("design");
    expect(template.settings).toMatchObject({
      layout: "compact",
      colors: { background: "#101820", accent: "#c31d4c" },
      show: { poster: true },
    });
    expect(template.compiledMjml).toBeNull();
  });

  it("rejects invalid design settings", async () => {
    const badColour = await app.inject(
      authed({ method: "POST", url: "/api/templates", payload: { name: "Bad", settings: { colors: { accent: "red" } } } }),
    );
    expect(badColour.statusCode).toBe(400);
    const badEdge = await app.inject(
      authed({ method: "POST", url: "/api/templates", payload: { name: "Bad", settings: { topEdgeColors: { first: "#fff;x" } } } }),
    );
    expect(badEdge.statusCode).toBe(400);
    const badCount = await app.inject(
      authed({ method: "POST", url: "/api/templates", payload: { name: "Bad", settings: { colors: { countText: "#fff;x" } } } }),
    );
    expect(badCount.statusCode).toBe(400);
  });

  it("changes a design's mode only when asked to", async () => {
    const created = await app.inject(
      authed({ method: "POST", url: "/api/templates", payload: { name: "Code", compiledMjml: "<mjml><mj-body></mj-body></mjml>" } }),
    );
    const id = created.json().template.id;
    const textOnly = await app.inject(
      authed({ method: "PATCH", url: `/api/templates/${id}`, payload: { settings: { content: { intro: "Hi" } } } }),
    );
    expect(textOnly.json().template.mode).toBe("code");
    const back = await app.inject(
      authed({ method: "PATCH", url: `/api/templates/${id}`, payload: { mode: "design", settings: { layout: "grid" } } }),
    );
    expect(back.json().template).toMatchObject({ mode: "design", settings: { layout: "grid" } });
  });

  it("previews unsaved settings with sample content", async () => {
    const response = await app.inject(
      authed({ method: "POST", url: "/api/templates/preview", payload: { settings: { layout: "grid" } } }),
    );
    expect(response.statusCode).toBe(200);
    const body = response.json();
    expect(body.subject).toBe("Sample newsletter");
    expect(body.html).toContain("The Quiet Harbour");
    expect(body.html).toContain("display:inline-block;width:50%");
  });

  // #540: a source's Where to watch choice applies to the editor's sample too.
  it("leaves a source's button out of the sections its Where to watch choice turns off", async () => {
    await db.insert(sourceConnections).values([
      {
        name: "Jellyfin",
        kind: "jellyfin",
        baseUrl: "http://jf.local",
        publicUrl: "https://jf.example.com",
        watchKinds: ["movie", "tv_episode", "tv_season"],
        credentialsEncrypted: "x",
      },
      { name: "Books", kind: "bookorbit", baseUrl: "http://bookorbit.local", publicUrl: "https://books.example.com", credentialsEncrypted: "x" },
    ]);
    const settings = { sections: { groupByType: true }, content: { sourceButtons: { placement: "sections" } } };
    const html = (await app.inject(authed({ method: "POST", url: "/api/templates/preview", payload: { settings } }))).json()
      .html as string;
    expect(html).toContain("Watch on Jellyfin");
    expect(html).toContain("Read on BookOrbit");
    expect(html).not.toContain("Read on Jellyfin");
    expect(html).not.toContain("Listen on Jellyfin");
  });

  // #291: the sample always said "Read on BookLore", whatever was connected.
  it("labels the sample's source buttons after the connected sources", async () => {
    const neutral = await app.inject(
      authed({ method: "POST", url: "/api/templates/preview", payload: { settings: {} } }),
    );
    expect(neutral.json().html).toContain("Read now");
    expect(neutral.json().html).not.toContain("BookLore");

    await db.insert(sourceConnections).values([
      { name: "Books", kind: "bookorbit", baseUrl: "http://bookorbit.local", credentialsEncrypted: "x" },
      { name: "Plex", kind: "plex", baseUrl: "http://plex.local", publicUrl: "https://plex.example.com", credentialsEncrypted: "x" },
    ]);
    const preview = await app.inject(
      authed({ method: "POST", url: "/api/templates/preview", payload: { settings: {} } }),
    );
    const html = preview.json().html as string;
    expect(html).toContain("Read on BookOrbit");
    expect(html).toContain("Watch on Plex");
    expect(html).toContain('href="https://plex.example.com"');
    expect(html).not.toContain("BookLore");
    expect(html).not.toContain("Read now");
  });

  it("keeps a design's intro, footer note, and up to 4 buttons, and shows them in the preview", async () => {
    const ctas = [1, 2, 3, 4].map((n) => ({ label: `Link ${n}`, url: `https://example.com/${n}` }));
    const content = { intro: "Hey folks!", footerNote: "See you next week.", ctas };
    const created = await app.inject(
      authed({ method: "POST", url: "/api/templates", payload: { name: "Words", settings: { content } } }),
    );
    expect(created.statusCode).toBe(201);
    expect(created.json().template.settings.content).toMatchObject(content);

    const preview = await app.inject(
      authed({ method: "POST", url: "/api/templates/preview", payload: { settings: { content } } }),
    );
    expect(preview.json().html).toContain("Hey folks!");
    expect(preview.json().html).toContain("See you next week.");
    expect(preview.json().html).toContain("https://example.com/4");
  });

  it("rejects a 5th button and a button link that isn't http(s)", async () => {
    const ctas = [1, 2, 3, 4, 5].map((n) => ({ label: `Link ${n}`, url: `https://example.com/${n}` }));
    const tooMany = await app.inject(
      authed({ method: "POST", url: "/api/templates", payload: { name: "Words", settings: { content: { ctas } } } }),
    );
    expect(tooMany.statusCode).toBe(400);
    const badUrl = await app.inject(
      authed({
        method: "POST",
        url: "/api/templates",
        payload: { name: "Words", settings: { content: { ctas: [{ label: "Bad", url: "javascript:alert(1)" }] } } },
      }),
    );
    expect(badUrl.statusCode).toBe(400);
  });

  it("404s a preview against an unknown newsletter", async () => {
    const response = await app.inject(
      authed({ method: "POST", url: "/api/templates/preview", payload: { settings: {}, newsletterId: "nope" } }),
    );
    expect(response.statusCode).toBe(404);
  });
});

describe("code designs", () => {
  const CODE = `<mjml>
  <mj-body>
    <mj-section><mj-column>
      <mj-text>{{introText}}</mj-text>
      {{#each items}}<mj-text>{{title}}</mj-text>{{/each}}
    </mj-column></mj-section>
  </mj-body>
</mjml>`;

  it("previews code with the design's text, reporting MJML warnings by line", async () => {
    const withWarning = CODE.replace("<mj-text>{{introText}}", "<mj-text bogus=\"1\">{{introText}}");
    const response = await app.inject(
      authed({
        method: "POST",
        url: "/api/templates/preview",
        payload: { mjml: withWarning, settings: { content: { intro: "Hey folks!" } } },
      }),
    );
    expect(response.statusCode).toBe(200);
    const body = response.json();
    expect(body.html).toContain("Hey folks!");
    expect(body.html).toContain("The Quiet Harbour");
    expect(body.warnings).toEqual([{ line: 4, message: "Attribute bogus is illegal" }]);
  });

  // The web app previews a design by sending its markup, so viewers have to
  // be able to send a saved design's, but nothing else.
  it("previews only saved code for a viewer, and any code for an editor", async () => {
    await app.inject(authed({ method: "POST", url: "/api/templates", payload: { name: "Code", mode: "code", compiledMjml: CODE } }));
    const preview = (mjml: string) =>
      app.inject(authed({ method: "POST", url: "/api/templates/preview", payload: { mjml, settings: {} } }));
    const changed = CODE.replace("{{title}}", "{{title}}!");

    await db.update(users).set({ role: "viewer" });
    expect((await preview(CODE)).statusCode).toBe(200);
    const refused = await preview(changed);
    expect(refused.statusCode).toBe(403);
    expect(refused.json()).toMatchObject({ code: "role_required", role: "editor" });
    // Options designs aren't affected.
    const options = await app.inject(authed({ method: "POST", url: "/api/templates/preview", payload: { settings: { layout: "grid" } } }));
    expect(options.statusCode).toBe(200);

    await db.update(users).set({ role: "editor" });
    expect((await preview(changed)).statusCode).toBe(200);
  });

  it("refuses to preview or save code with a Handlebars error, saying which line", async () => {
    const broken = CODE.replace("{{/each}}", "{{/if}}");
    const preview = await app.inject(
      authed({ method: "POST", url: "/api/templates/preview", payload: { mjml: broken } }),
    );
    expect(preview.statusCode).toBe(422);
    expect(preview.json().issues.errors[0].line).toBe(5);

    const created = await app.inject(
      authed({ method: "POST", url: "/api/templates", payload: { name: "Code", mode: "code", compiledMjml: CODE } }),
    );
    expect(created.statusCode).toBe(201);
    const saved = await app.inject(
      authed({
        method: "PATCH",
        url: `/api/templates/${created.json().template.id}`,
        payload: { compiledMjml: broken },
      }),
    );
    expect(saved.statusCode).toBe(422);
    expect(saved.json().error).toMatch(/^Line 5: /);
  });

  it("saves code and its text together without turning it back into an options design", async () => {
    const created = await app.inject(
      authed({ method: "POST", url: "/api/templates", payload: { name: "Code", mode: "code", compiledMjml: CODE } }),
    );
    const id = created.json().template.id;
    const saved = await app.inject(
      authed({
        method: "PATCH",
        url: `/api/templates/${id}`,
        payload: { mode: "code", compiledMjml: CODE, settings: { content: { footerNote: "Bye" } } },
      }),
    );
    expect(saved.json().template).toMatchObject({ mode: "code", compiledMjml: CODE, settings: { content: { footerNote: "Bye" } } });
  });

  it("switches an options design to code, starting from the markup its options produce", async () => {
    const created = await app.inject(
      authed({
        method: "POST",
        url: "/api/templates",
        payload: { name: "Dark", settings: { layout: "grid", content: { intro: "Hi" } } },
      }),
    );
    const id = created.json().template.id;
    const converted = await app.inject(authed({ method: "POST", url: `/api/templates/${id}/convert-to-code` }));
    const { template } = converted.json();
    expect(template.mode).toBe("code");
    expect(template.compiledMjml.startsWith("<mjml>")).toBe(true);
    expect(template.compiledMjml).toContain("{{introText}}");
    expect(template.settings).toMatchObject({ layout: "grid", content: { intro: "Hi" } });

    const missing = await app.inject(authed({ method: "POST", url: "/api/templates/nope/convert-to-code" }));
    expect(missing.statusCode).toBe(404);
  });

  it("switches a code design back to its options, keeping them as they were", async () => {
    const created = await app.inject(
      authed({ method: "POST", url: "/api/templates", payload: { name: "Grid", settings: { layout: "grid" } } }),
    );
    const id = created.json().template.id;
    await app.inject(authed({ method: "POST", url: `/api/templates/${id}/convert-to-code` }));

    const back = await app.inject(authed({ method: "POST", url: `/api/templates/${id}/convert-to-options` }));
    expect(back.statusCode).toBe(200);
    expect(back.json().template).toMatchObject({ mode: "design", compiledMjml: null, settings: { layout: "grid" } });

    const again = await app.inject(authed({ method: "POST", url: `/api/templates/${id}/convert-to-options` }));
    expect(again.json().template.mode).toBe("design");
    const missing = await app.inject(authed({ method: "POST", url: "/api/templates/nope/convert-to-options" }));
    expect(missing.statusCode).toBe(404);
  });

  it("keeps a converted design's dark-mode styles behind one marker line, added back when rendered", async () => {
    const created = await app.inject(authed({ method: "POST", url: "/api/templates", payload: { name: "Plain", settings: {} } }));
    const id = created.json().template.id;
    const { template } = (
      await app.inject(authed({ method: "POST", url: `/api/templates/${id}/convert-to-code` }))
    ).json();
    expect(template.compiledMjml).toContain("<!-- latestarr:dark-mode");
    expect(template.compiledMjml).not.toContain("prefers-color-scheme");

    const preview = (mjml: string) =>
      app.inject(authed({ method: "POST", url: "/api/templates/preview", payload: { mjml, settings: template.settings } }));
    expect((await preview(template.compiledMjml)).json().html).toContain("prefers-color-scheme: dark");
    const withoutMarker = template.compiledMjml.replace(/<!-- latestarr:dark-mode[^>]*-->/, "");
    expect((await preview(withoutMarker)).json().html).not.toContain("prefers-color-scheme");
  });
});

describe("design images", () => {
  async function upload(bytes: Buffer) {
    return app.inject(authed({ method: "POST", url: "/api/templates/images", payload: { data: bytes.toString("base64") } }));
  }
  const png = () =>
    sharp({ create: { width: 64, height: 32, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0.5 } } }).png().toBuffer();

  it("stores an uploaded logo and serves it back", async () => {
    const response = await upload(await png());
    expect(response.statusCode).toBe(201);
    const { image } = response.json();
    expect(image).toMatchObject({ contentType: "image/png", width: 64, height: 32 });

    const served = await app.inject(authed({ method: "GET", url: `/api/templates/images/${image.id}` }));
    expect(served.statusCode).toBe(200);
    expect(served.headers["content-type"]).toBe("image/png");
    expect(served.headers["cache-control"]).toContain("immutable");
    expect((await sharp(served.rawPayload).metadata()).width).toBe(64);
  });

  it("refuses SVG and files that aren't images", async () => {
    const svg = await upload(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"/>'));
    expect(svg.statusCode).toBe(422);
    expect(svg.json().error).toMatch(/SVG/);
    expect((await upload(Buffer.from("hello"))).statusCode).toBe(422);
  });

  it("refuses an image over 1 MB", async () => {
    const response = await upload(Buffer.alloc(1024 * 1024 + 1, 1));
    expect(response.statusCode).toBe(413);
    expect(response.json().error).toMatch(/up to 1 MB/);
  });

  it("shows the logo in the design preview, inline", async () => {
    const { image } = (await upload(await png())).json();
    const response = await app.inject(
      authed({
        method: "POST",
        url: "/api/templates/preview",
        payload: { settings: { logo: { source: "upload", imageId: image.id, link: "https://plex.example.com" } } },
      }),
    );
    expect(response.statusCode).toBe(200);
    expect(response.json().html).toMatch(/<a href="https:\/\/plex\.example\.com"[^>]*><img class="latestarr-logo" src="data:image\/png;base64,/);
  });

  it("removes a deleted design's old logo", async () => {
    const { image } = (await upload(await png())).json();
    const { template } = (
      await app.inject(
        authed({ method: "POST", url: "/api/templates", payload: { name: "Logo", settings: { logo: { source: "upload", imageId: image.id } } } }),
      )
    ).json();
    await db.update(designImages).set({ createdAt: new Date(Date.now() - 2 * 24 * 60 * 60 * 1000) });

    await app.inject(authed({ method: "PATCH", url: `/api/templates/${template.id}`, payload: { name: "Renamed" } }));
    expect(await db.select({ id: designImages.id }).from(designImages)).toHaveLength(1);

    await app.inject(authed({ method: "DELETE", url: `/api/templates/${template.id}` }));
    expect(await db.select({ id: designImages.id }).from(designImages)).toHaveLength(0);
  });
});
