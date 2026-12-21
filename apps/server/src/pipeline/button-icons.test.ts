import sharp from "sharp";
import { describe, expect, it, vi } from "vitest";
import { logger } from "../logger.js";
import { BUTTON_ICON_NAMES, designSettingsSchema, parseDesignSettings } from "../render/design.js";
import { renderDesignSample, sampleSourceButtons } from "../render/design-sample.js";
import type { SourceButton } from "../render/source-buttons.js";
import { resolveButtonIcons } from "./button-icons.js";
import { inlineAttachments } from "./run-newsletter.js";

const log = logger.child({});

const plexButton: SourceButton = { label: "Watch on Plex", url: "https://plex.example.com", kinds: ["movie"], iconName: "plex" };

function respondWith(body: Buffer | string, init: ResponseInit) {
  return vi.fn(async () => new Response(body, init));
}

function png(width: number, height: number): Promise<Buffer> {
  return sharp({ create: { width, height, channels: 4, background: { r: 20, g: 120, b: 220, alpha: 1 } } })
    .png()
    .toBuffer();
}

function withButtons(ctas: { label: string; url: string; icon?: string | null }[], content: Record<string, unknown> = {}) {
  return parseDesignSettings({ content: { ctas, ...content } });
}

describe("button icon settings", () => {
  it("takes a built-in icon's name or an image address, and nothing else", () => {
    const parse = (icon: unknown) =>
      designSettingsSchema.safeParse({ content: { ctas: [{ label: "Go", url: "https://example.com", icon }] } }).success;
    expect(parse("play")).toBe(true);
    expect(parse("plex")).toBe(true);
    expect(parse("https://cdn.example.com/icons/seerr.png")).toBe(true);
    expect(parse(null)).toBe(true);
    expect(parse("not-an-icon")).toBe(false);
    expect(parse("javascript:alert(1)")).toBe(false);
    expect(parse("file:///etc/passwd")).toBe(false);
  });

  it("starts with no icons, so existing designs look the same", () => {
    const settings = withButtons([{ label: "Go", url: "https://example.com" }]);
    expect(settings.content.ctas[0]!.icon).toBeNull();
    expect(settings.content.sourceButtons.icons).toBe(false);
  });

  it("offers every symbol and app icon by name", () => {
    expect(BUTTON_ICON_NAMES).toEqual(expect.arrayContaining(["play", "book", "gamepad", "link", "plex", "jellyfin", "bookorbit"]));
  });
});

describe("resolveButtonIcons", () => {
  it("embeds a built-in icon as a PNG, 16px tall", async () => {
    const settings = withButtons([{ label: "Request a film", url: "https://example.com", icon: "film" }]);
    const { ctas, attachments } = await resolveButtonIcons(settings, [], { fetchUrls: false, log });

    expect(attachments).toHaveLength(1);
    expect(attachments[0]).toMatchObject({ contentType: "image/png" });
    expect(ctas[0]).toEqual({
      label: "Request a film",
      url: "https://example.com",
      icon: { src: `cid:${attachments[0]!.cid}`, width: 16 },
    });
    const meta = await sharp(attachments[0]!.content).metadata();
    expect([meta.format, meta.height]).toEqual(["png", 32]);
  });

  it("embeds one copy of an icon used twice", async () => {
    const settings = withButtons([
      { label: "One", url: "https://example.com/1", icon: "play" },
      { label: "Two", url: "https://example.com/2", icon: "play" },
      { label: "Three", url: "https://example.com/3" },
    ]);
    const { ctas, attachments } = await resolveButtonIcons(settings, [], { fetchUrls: false, log });
    expect(attachments).toHaveLength(1);
    expect(ctas[0]!.icon).toEqual(ctas[1]!.icon);
    expect(ctas[2]).not.toHaveProperty("icon");
  });

  it("draws a symbol in the button's text colour", async () => {
    const filled = withButtons([{ label: "Go", url: "https://example.com", icon: "play" }]);
    const outlined = parseDesignSettings({ ...filled, buttons: { style: "outline" } });
    const [a, b] = await Promise.all([
      resolveButtonIcons(filled, [], { fetchUrls: false, log }),
      resolveButtonIcons(outlined, [], { fetchUrls: false, log }),
    ]);
    // White on a filled button, the button colour on an outlined one.
    expect(a.attachments[0]!.cid).not.toBe(b.attachments[0]!.cid);
  });

  it("gives Where to watch buttons their app's icon only when the design asks", async () => {
    const off = await resolveButtonIcons(withButtons([]), [plexButton], { fetchUrls: false, log });
    expect(off.sourceButtons[0]).not.toHaveProperty("icon");
    expect(off.attachments).toEqual([]);

    const on = await resolveButtonIcons(withButtons([], { sourceButtons: { icons: true } }), [plexButton], { fetchUrls: false, log });
    expect(on.sourceButtons[0]).toMatchObject({ label: "Watch on Plex", icon: { src: `cid:${on.attachments[0]!.cid}` } });
  });

  it("leaves out an app icon for a source that has none", async () => {
    const pley: SourceButton = { label: "Watch on Pley", url: "https://pley.example.com", kinds: ["movie"] };
    const { sourceButtons } = await resolveButtonIcons(withButtons([], { sourceButtons: { icons: true } }), [pley], {
      fetchUrls: false,
      log,
    });
    expect(sourceButtons[0]).not.toHaveProperty("icon");
  });

  it("links to an image address in a preview, without fetching it", async () => {
    const get = respondWith(await png(64, 64), { status: 200, headers: { "content-type": "image/png" } });
    const settings = withButtons([{ label: "Requests", url: "https://example.com", icon: "https://cdn.example.com/seerr.png" }]);
    const { ctas, attachments } = await resolveButtonIcons(settings, [], { fetchUrls: false, log, get });
    expect(ctas[0]!.icon).toEqual({ src: "https://cdn.example.com/seerr.png", width: 16 });
    expect(attachments).toEqual([]);
    expect(get).not.toHaveBeenCalled();
  });

  it("embeds an image address when sending, keeping its shape", async () => {
    const get = respondWith(await png(128, 64), { status: 200, headers: { "content-type": "image/png" } });
    const settings = withButtons([
      { label: "Requests", url: "https://example.com", icon: "https://cdn.example.com/wide.png" },
      { label: "Again", url: "https://example.com/2", icon: "https://cdn.example.com/wide.png" },
    ]);
    const { ctas, attachments } = await resolveButtonIcons(settings, [], { fetchUrls: true, log, get });
    expect(get).toHaveBeenCalledTimes(1);
    expect(attachments).toHaveLength(1);
    expect(ctas[0]!.icon).toEqual({ src: `cid:${attachments[0]!.cid}`, width: 32 });
  });

  it("links to an image address it couldn't embed, rather than failing the send", async () => {
    const get = respondWith("nope", { status: 404 });
    const settings = withButtons([{ label: "Requests", url: "https://example.com", icon: "https://cdn.example.com/gone.png" }]);
    const { ctas, attachments } = await resolveButtonIcons(settings, [], { fetchUrls: true, log, get });
    expect(ctas[0]!.icon?.src).toBe("https://cdn.example.com/gone.png");
    expect(attachments).toEqual([]);
  });
});

describe("button icons in the email", () => {
  it("shows the icon before the label, and nothing for a button without one", async () => {
    const settings = withButtons([
      { label: "Request a film", url: "https://example.com/request", icon: "film" },
      { label: "Plain button", url: "https://example.com/plain" },
    ]);
    const buttons = await resolveButtonIcons(settings, [], { fetchUrls: false, log });
    const html = inlineAttachments(await renderDesignSample(settings, undefined, [], undefined, buttons), buttons.attachments);

    expect(html).toMatch(/<img src="data:image\/png;base64,[^"]+" width="16" height="16" alt=""[^>]*>Request a film/);
    expect(html).not.toMatch(/<img[^>]*>\s*Plain button/);
  });

  it("shows app icons on Where to watch buttons when chosen", async () => {
    const settings = withButtons([], { sourceButtons: { icons: true } });
    const sources = [{ kind: "plex", name: "Home", publicUrl: "https://plex.example.com", kinds: ["movie"] }];
    const buttons = await resolveButtonIcons(settings, sampleSourceButtons(sources), { fetchUrls: false, log });
    const html = await renderDesignSample(settings, undefined, sources, undefined, buttons);
    expect(html).toMatch(/<img src="cid:button-icon-[0-9a-f]+@latestarr"[^>]*>Watch on Plex/);
  });
});
