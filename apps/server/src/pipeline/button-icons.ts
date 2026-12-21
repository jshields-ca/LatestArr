import { createHash } from "node:crypto";
import sharp from "sharp";
import type { Logger } from "../logger.js";
import type { EmailAttachment } from "../mailer/send.js";
import { APP_ICONS, SYMBOL_ICONS } from "../render/button-icon-art.js";
import { buttonIconColours, type DesignSettings } from "../render/design.js";
import type { SourceButton } from "../render/source-buttons.js";
import { fetchLogoImage } from "./design-logo.js";
import type { fetchPublic } from "./public-fetch.js";

// Icons on a design's buttons (#403): a built-in one (an app's icon, or a
// symbol in the button's text colour), or an image from an address. Email
// clients don't show SVG reliably (Gmail drops it), so every icon goes out
// as a PNG embedded in the email, like the logo.

/** What a button's icon renders as (BUTTON_ICON_MARKUP in design.ts). */
export interface ButtonIconContext {
  /** A cid: reference to one of the attachments, or an image's address. */
  src: string;
  /** Shown width in pixels, at 16px tall. */
  width: number;
}

export interface CtaContext {
  label: string;
  url: string;
  icon?: ButtonIconContext;
}

export interface ResolvedButtonIcons {
  ctas: CtaContext[];
  sourceButtons: (SourceButton & { icon?: ButtonIconContext })[];
  /** The icons' inline attachments, one per distinct image. */
  attachments: EmailAttachment[];
}

const SHOWN_HEIGHT = 16;
// Drawn at twice the size shown, so icons stay sharp on high-density screens.
const DRAWN_HEIGHT = SHOWN_HEIGHT * 2;

interface DrawnIcon {
  content: Buffer;
  width: number;
}

const isSymbol = (name: string): name is keyof typeof SYMBOL_ICONS => Object.hasOwn(SYMBOL_ICONS, name);
const isApp = (name: string): name is keyof typeof APP_ICONS => Object.hasOwn(APP_ICONS, name);

// Built-in icons are drawn once per colour and kept: there are only a few.
const drawn = new Map<string, Promise<DrawnIcon>>();

async function toPng(input: Buffer, plate?: string): Promise<DrawnIcon> {
  // A high density so an SVG is rasterised large and scaled down, not up.
  let image = sharp(input, { density: 384 }).resize({ height: DRAWN_HEIGHT });
  if (plate) {
    const icon = await image.png().toBuffer({ resolveWithObject: true });
    image = sharp(
      Buffer.from(
        `<svg xmlns="http://www.w3.org/2000/svg" width="${icon.info.width}" height="${DRAWN_HEIGHT}"><rect width="100%" height="100%" rx="${DRAWN_HEIGHT / 2}" fill="${plate}"/></svg>`,
      ),
    ).composite([{ input: icon.data }]);
  }
  const { data, info } = await image.png().toBuffer({ resolveWithObject: true });
  return { content: data, width: Math.max(1, Math.round(info.width / 2)) };
}

// Grimmory's icon is white on nothing, so it vanishes on a light button.
// It gets the same dark round plate the Sources page gives it.
const NEEDS_PLATE: Record<string, string> = { grimmory: "#171717" };

function drawBuiltIn(name: string, colour: string): Promise<DrawnIcon> | undefined {
  let key: string;
  let input: () => Buffer;
  if (isSymbol(name)) {
    key = `${name}:${colour}`;
    input = () =>
      Buffer.from(
        `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="${colour}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${SYMBOL_ICONS[name]}</svg>`,
      );
  } else if (isApp(name)) {
    key = name;
    const art: { svg: string } | { webp: string } = APP_ICONS[name];
    input = () => ("svg" in art ? Buffer.from(art.svg) : Buffer.from(art.webp, "base64"));
  } else {
    return undefined;
  }
  let icon = drawn.get(key);
  if (!icon) {
    icon = toPng(input(), NEEDS_PLATE[name]);
    // A failure isn't kept, so the next send tries again.
    icon.catch(() => drawn.delete(key));
    drawn.set(key, icon);
  }
  return icon;
}

const isAddress = (icon: string) => /^https?:\/\//i.test(icon);

/**
 * Turns a design's button icons into what the template renders. Built-in
 * icons are always embedded. An image address is fetched and embedded when
 * `fetchUrls` is set (a real send); otherwise (a preview, which anyone
 * signed in can run) the email links to it, so the server never fetches an
 * address on a viewer's behalf. An icon that can't be loaded is left out
 * (or linked, for an address), never failing the send.
 */
export async function resolveButtonIcons(
  settings: DesignSettings,
  sourceButtons: SourceButton[],
  options: { fetchUrls: boolean; log: Logger; get?: typeof fetchPublic },
): Promise<ResolvedButtonIcons> {
  const colours = buttonIconColours(settings);
  const attachments = new Map<string, EmailAttachment>();
  const fetched = new Map<string, Promise<ButtonIconContext | undefined>>();

  const embed = ({ content, width }: DrawnIcon): ButtonIconContext => {
    const id = createHash("sha256").update(content).digest("hex").slice(0, 16);
    const cid = `button-icon-${id}@latestarr`;
    if (!attachments.has(cid)) {
      attachments.set(cid, { filename: `button-icon-${id}.png`, content, cid, contentType: "image/png" });
    }
    return { src: `cid:${cid}`, width };
  };

  const fromAddress = async (url: string): Promise<ButtonIconContext | undefined> => {
    // Linked, it's shown 16px square: its real shape isn't known without
    // fetching it. Square icons look right either way.
    const linked = { src: url, width: SHOWN_HEIGHT };
    if (!options.fetchUrls) return linked;
    try {
      const image = await fetchLogoImage(url, options.get);
      return embed(await toPng(image.content));
    } catch (err) {
      const reason = err instanceof Error ? err.message : String(err);
      options.log.warn({ err }, `Couldn't embed the button icon from ${url} (${reason}), so the email links to it instead`);
      return linked;
    }
  };

  const resolve = async (icon: string | null | undefined, colour: string): Promise<ButtonIconContext | undefined> => {
    if (!icon) return undefined;
    if (isAddress(icon)) {
      let result = fetched.get(icon);
      if (!result) {
        result = fromAddress(icon);
        fetched.set(icon, result);
      }
      return result;
    }
    const drawing = drawBuiltIn(icon, colour);
    if (!drawing) return undefined;
    try {
      return embed(await drawing);
    } catch (err) {
      options.log.warn({ err }, `Couldn't draw the "${icon}" button icon, so the button has none`);
      return undefined;
    }
  };

  const showAppIcons = settings.content.sourceButtons.icons;
  const [ctas, withIcons] = await Promise.all([
    Promise.all(
      settings.content.ctas.map(async ({ label, url, icon }) => {
        const resolved = await resolve(icon, colours.own);
        return { label, url, ...(resolved && { icon: resolved }) };
      }),
    ),
    Promise.all(
      sourceButtons.map(async (button) => {
        const resolved = showAppIcons ? await resolve(button.iconName, colours.source) : undefined;
        return { ...button, ...(resolved && { icon: resolved }) };
      }),
    ),
  ]);
  return { ctas, sourceButtons: withIcons, attachments: [...attachments.values()] };
}
