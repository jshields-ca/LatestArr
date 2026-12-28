import { z } from "zod";
import { APP_ICONS, SYMBOL_ICONS } from "./button-icon-art.js";
import { EMAIL_FONTS, type EmailFont } from "./email-fonts.js";
import { buildWording, SECTION_NAME_KEYS, type SectionNameKey } from "./wording.js";

// The most items a section (or the whole list) shows: the default with no
// "Most items per section" set, and that setting's maximum, so the two can't
// drift apart. Sources are read in full (up to 1,000 each), so this is
// what keeps an email a sensible length. The design editor's field
// (apps/web design-editor-page.tsx) uses the same number.
export const MAX_SHOWN_ITEMS = 100;

// A "design" is a set of options (colours, font, layout, what each item
// shows, how items are grouped) that the renderer turns into MJML. Unlike a
// hand-authored template it can't produce a broken email. The default
// settings' output is recorded in default-design.snapshot.test.ts, so any
// change to it is deliberate.

export const DESIGN_KINDS = [
  "movie",
  "tv_episode",
  "tv_season",
  "book",
  "audiobook",
  "game",
  "album",
  "podcast_episode",
] as const;
export type DesignKind = (typeof DESIGN_KINDS)[number];

const hexColor = z.string().regex(/^#[0-9a-fA-F]{6}$/, "Colours must be 6-digit hex values like #c31d4c");
const httpUrl = z.url({ protocol: /^https?$/ }).max(2000);

// A logo's width in the email, in px. The card's content is about 550 px wide.
export const LOGO_MIN_WIDTH = 40;
export const LOGO_MAX_WIDTH = 550;

// A button's icon (#403): a built-in one by name (an app's icon, or a
// symbol drawn in the button's text colour), or the address of an image.
export const BUTTON_ICON_NAMES = [...Object.keys(APP_ICONS), ...Object.keys(SYMBOL_ICONS)] as [string, ...string[]];
const buttonIcon = z
  .union([z.enum(BUTTON_ICON_NAMES), z.url({ protocol: /^https?$/ }).max(2000)], {
    error: "Pick one of the icons, or give the address of a PNG, JPEG or GIF image",
  })
  .nullable()
  .default(null);

// A section's own name (#390). Free text that ends up in the email, so
// it's escaped there like any other value; blank keeps the default.
const sectionName = z
  .object({
    plural: z.string().trim().max(40).default(""),
    singular: z.string().trim().max(40).default(""),
  })
  .prefault({});

// Every field has a default, so a design saved by an older version (or a
// partial one) still parses, and new options can be added later without a
// data migration. prefault (not default) so nested defaults are applied.
export const designSettingsSchema = z.object({
  font: z.enum(Object.keys(EMAIL_FONTS) as [EmailFont, ...EmailFont[]]).default("ubuntu"),
  colors: z
    .object({
      accent: hexColor.default("#c31d4c"),
      background: hexColor.default("#ffffff"),
      text: hexColor.default("#241521"),
      muted: hexColor.default("#7c5a68"),
      // Advanced (#293): null follows the accent, as every design did before.
      labelText: hexColor.nullable().default(null),
      labelBackground: hexColor.nullable().default(null),
      buttonBackground: hexColor.nullable().default(null),
      buttonText: hexColor.nullable().default(null),
      link: hexColor.nullable().default(null),
      // The count bubbles under the date range (#518): null follows
      // Secondary text and the page tint, as every design did before.
      countText: hexColor.nullable().default(null),
      countBackground: hexColor.nullable().default(null),
    })
    .prefault({}),
  // Button shape and size (#293). `style` is for the design's own buttons;
  // `sourceStyle` is for "Where to watch" source buttons and the library
  // link, outlined by default as they always were before it existed.
  buttons: z
    .object({
      shape: z.enum(["square", "rounded", "pill"]).default("rounded"),
      style: z.enum(["filled", "outline"]).default("filled"),
      sourceStyle: z.enum(["filled", "outline"]).default("outline"),
      size: z.enum(["regular", "small"]).default("regular"),
    })
    .prefault({}),
  // A logo at the top (#302): an uploaded image (design_images, embedded in
  // each email) or an image URL, either embedded when sending or linked.
  // A second image can stand in for it in dark mode.
  logo: z
    .object({
      source: z.enum(["none", "upload", "url"]).default("none"),
      imageId: z.string().min(1).max(64).nullable().default(null),
      darkImageId: z.string().min(1).max(64).nullable().default(null),
      url: httpUrl.nullable().default(null),
      darkUrl: httpUrl.nullable().default(null),
      urlMode: z.enum(["embed", "link"]).default("embed"),
      link: httpUrl.nullable().default(null),
      // Above the newsletter's name, or in its place (the name becomes the
      // image's alt text, for when images are off).
      placement: z.enum(["above", "replace"]).default("above"),
      align: z.enum(["left", "center", "right"]).default("left"),
      maxWidth: z.number().int().min(LOGO_MIN_WIDTH).max(LOGO_MAX_WIDTH).default(180),
      // Empty uses the newsletter's name.
      alt: z.string().trim().max(120).default(""),
    })
    .prefault({}),
  showLookbackLine: z.boolean().default(true),
  // The card's top edge: a line in the accent, or rose-and-blue airmail
  // dashes like LatestArr's own (#332). Solid keeps every older design as
  // it was.
  topEdge: z.enum(["solid", "airmail"]).default("solid"),
  // The top edge's colours (#497): the solid line uses `first`, airmail's
  // dashes use both. null keeps the default (the accent, then airmail blue
  // or rose), so older designs look as they did. Kept through a change of
  // style. Strict hex, as these reach the email's style and bgcolor.
  topEdgeColors: z
    .object({
      first: hexColor.nullable().default(null),
      second: hexColor.nullable().default(null),
    })
    .prefault({}),
  // How much of each summary to show: about 30, 60 or 100 words (#359).
  summaryLength: z.enum(["short", "medium", "long"]).default("short"),
  layout: z.enum(["cards", "compact", "grid"]).default("cards"),
  show: z
    .object({
      poster: z.boolean().default(true),
      badge: z.boolean().default(true),
      subtitle: z.boolean().default(true),
      details: z.boolean().default(true),
      overview: z.boolean().default(true),
      dates: z.boolean().default(true),
    })
    .prefault({}),
  sections: z
    .object({
      groupByType: z.boolean().default(true),
      // Several new episodes of one series (or podcast, #511) share a row.
      groupEpisodes: z.boolean().default(true),
      order: z.array(z.enum(DESIGN_KINDS)).default([...DESIGN_KINDS]),
      limit: z.number().int().min(1).max(MAX_SHOWN_ITEMS).nullable().default(null),
      // What an empty section (or, ungrouped, an empty issue) shows: nothing,
      // a "nothing new" line, a link to browse the library (grouped only),
      // or a few random picks from the whole library.
      empty: z.enum(["hide", "message", "link", "random"]).default("message"),
      // "+ 76 more books" under a section cut short by the limit (#362).
      showMore: z.boolean().default(true),
      mostWatched: z
        .object({ enabled: z.boolean().default(false), count: z.number().int().min(1).max(20).default(5) })
        .prefault({}),
    })
    .prefault({}),
  // The words around the item list. Rendered through Handlebars variables
  // ({{introText}}, {{footerNote}}, {{#each ctas}}), so code-mode designs
  // use them too, and they are escaped like any other value.
  content: z
    .object({
      // Markdown (bold, italic, links, lists; see notes.ts), each with
      // its own alignment.
      intro: z.string().trim().max(2000).default(""),
      introAlign: z.enum(["left", "center", "right"]).default("left"),
      footerNote: z.string().trim().max(2000).default(""),
      footerAlign: z.enum(["left", "center", "right"]).default("left"),
      // A handful of quick links (Plex app, "browse the library"), not a
      // general-purpose link list.
      ctas: z
        .array(
          z.object({
            label: z.string().trim().min(1).max(40),
            url: z.url({ protocol: /^https?$/ }),
            icon: buttonIcon,
          }),
        )
        .max(4)
        .default([]),
      // Where those buttons go: above or below the intro, or at the end.
      ctaPlacement: z.enum(["beforeIntro", "afterIntro", "end"]).default("afterIntro"),
      // A highlighted notice (#402): a title and a short Markdown note, as
      // Info, Warning or Alert. Shown when either has text.
      notice: z
        .object({
          type: z.enum(["info", "warning", "alert"]).default("info"),
          title: z.string().trim().max(100).default(""),
          body: z.string().trim().max(1000).default(""),
          placement: z.enum(["afterIntro", "beforeFooter"]).default("afterIntro"),
        })
        .prefault({}),
      // "Watch on Plex"-style buttons for linked sources with a public URL:
      // near the top, under each section (grouped designs), or after the items.
      sourceButtons: z
        .object({
          enabled: z.boolean().default(true),
          placement: z.enum(["top", "sections", "end"]).default("end"),
          // Each app's icon on its button (#403). Off unless chosen, so
          // existing emails don't change on upgrade.
          icons: z.boolean().default(false),
        })
        .prefault({}),
    })
    .prefault({}),
  // Section names and date order (#390).
  wording: z
    .object({
      dateOrder: z.enum(["monthFirst", "dayFirst"]).default("monthFirst"),
      sectionNames: z
        .object(Object.fromEntries(SECTION_NAME_KEYS.map((key) => [key, sectionName])) as Record<
          SectionNameKey,
          typeof sectionName
        >)
        .prefault({}),
    })
    .prefault({}),
  customCss: z.string().max(10_000).default(""),
});

export type DesignSettings = z.infer<typeof designSettingsSchema>;

export const DEFAULT_DESIGN_SETTINGS: DesignSettings = designSettingsSchema.parse({});

// Parses stored or submitted settings, falling back to the defaults for
// anything missing or invalid rather than failing a send over a bad value.
export function parseDesignSettings(value: unknown): DesignSettings {
  const result = designSettingsSchema.safeParse(value ?? {});
  return result.success ? result.data : DEFAULT_DESIGN_SETTINGS;
}

// A design's words, as the template variables every design (and code
// template) reads.
export function designContentVariables(settings: DesignSettings) {
  const { intro, footerNote, ctas, notice } = settings.content;
  return {
    introText: intro || undefined,
    footerNote: footerNote || undefined,
    // Without icons: pipeline/button-icons.ts turns a button's icon into
    // the image the template shows, and replaces these.
    ctas: ctas.map(({ label, url }) => ({ label, url })),
    notice: notice.title || notice.body ? { type: notice.type, title: notice.title, body: notice.body } : undefined,
    noteLinkColor: settings.colors.link ?? settings.colors.accent,
    noticeLinkColor: notice.title || notice.body ? noticeColours(notice.type, paletteFor(settings)).link : undefined,
    wording: buildWording(settings.wording.sectionNames, settings.wording.dateOrder),
  };
}

// The original palette's hand-tuned tint and border. A custom palette
// derives them by mixing instead.
const DEFAULT_ACCENT_TINT = "#fbe4ea";
const DEFAULT_BORDER = "#e9dbe0";

function mix(a: string, b: string, amount: number): string {
  const channel = (hex: string, i: number) => parseInt(hex.slice(1 + i * 2, 3 + i * 2), 16);
  const out = [0, 1, 2].map((i) => Math.round(channel(a, i) * (1 - amount) + channel(b, i) * amount));
  return `#${out.map((value) => value.toString(16).padStart(2, "0")).join("")}`;
}

interface Palette {
  /** Behind the email's card. */
  page: string;
  accent: string;
  /** Type badges ("Movie", "3 new episodes"). */
  labelText: string;
  labelBackground: string;
  labelBorder: string;
  buttonBackground: string;
  buttonText: string;
  /** Links in the intro and footer note. */
  link: string;
  /** Keeps a badge visible when a client drops its background. */
  badgeBorder: string;
  /** The count bubbles under the date range ("23 episodes"). */
  countText: string;
  countBackground: string;
  countBorder: string;
  accentTint: string;
  background: string;
  text: string;
  muted: string;
  subtle: string;
  border: string;
}

// The faintest text (dates, the footer, "and 3 more") is Secondary text
// faded towards the background, but only while it still reads at 4.5:1 on
// both the card and the page behind it (WCAG AA). Otherwise it's Secondary
// text itself, set apart by size. The Default design's faded shade
// (#9c8290) was 3.5:1, so Default now uses Secondary text here (#499).
const MIN_TEXT_CONTRAST = 4.5;
function subtleFor(muted: string, background: string, page: string): string {
  const faded = mix(muted, background, 0.3);
  return contrast(faded, background) >= MIN_TEXT_CONTRAST && contrast(faded, page) >= MIN_TEXT_CONTRAST ? faded : muted;
}

function paletteFor(settings: DesignSettings): Palette {
  // Lower-cased so the dark-mode rules below can match them in inline styles.
  const [accent, background, text, muted] = [
    settings.colors.accent,
    settings.colors.background,
    settings.colors.text,
    settings.colors.muted,
  ].map((colour) => colour.toLowerCase()) as [string, string, string, string];
  const defaults = DEFAULT_DESIGN_SETTINGS.colors;
  const neutralDefault = muted === defaults.muted && background === defaults.background;
  const accentTint =
    accent === defaults.accent && background === defaults.background ? DEFAULT_ACCENT_TINT : mix(accent, background, 0.85);
  const badgeBorder = mix(accent, background, 0.6);
  const own = (colour: string | null) => colour?.toLowerCase();
  const labelText = own(settings.colors.labelText) ?? accent;
  const page = mix(background, accent, 0.045);
  const border = neutralDefault ? DEFAULT_BORDER : mix(muted, background, 0.8);
  const countText = own(settings.colors.countText) ?? muted;
  return {
    page,
    accent,
    badgeBorder,
    background,
    text,
    muted,
    accentTint,
    subtle: subtleFor(muted, background, page),
    border,
    labelText,
    labelBackground: own(settings.colors.labelBackground) ?? accentTint,
    labelBorder: settings.colors.labelText ? mix(labelText, background, 0.6) : badgeBorder,
    buttonBackground: own(settings.colors.buttonBackground) ?? accent,
    buttonText: own(settings.colors.buttonText) ?? "#ffffff",
    link: own(settings.colors.link) ?? accent,
    countText,
    countBackground: own(settings.colors.countBackground) ?? page,
    // Like the default border, which is Secondary text faded into the
    // background, but from the bubbles' own text colour.
    countBorder: settings.colors.countText ? mix(countText, background, 0.8) : border,
  };
}

/** The colour a symbol icon is drawn in on each kind of button: the
 *  button's text colour, which is the button colour on an outlined one. */
export function buttonIconColours(settings: DesignSettings): { own: string; source: string } {
  const p = paletteFor(settings);
  const textOn = (style: DesignSettings["buttons"]["style"]) => (style === "outline" ? p.buttonBackground : p.buttonText);
  return { own: textOn(settings.buttons.style), source: textOn(settings.buttons.sourceStyle) };
}

function isLight(hex: string): boolean {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.5;
}

/** A design with a dark background, which dark mode leaves as it is. */
export function isDarkDesign(settings: DesignSettings): boolean {
  return !isLight(settings.colors.background);
}

// A logo with a dark-mode version (#302) shows that one instead in dark
// mode. mjml-template.ts's logo markup uses these classes.
const logoSwapCss = (prefix: string) =>
  `${prefix}.latestarr-logo-light { display:none !important; } ${prefix}.latestarr-logo-dark { display:inline-block !important; }`;

// The design's colours for dark mode, derived from its light ones.
function darkPaletteFor(p: Palette): Palette {
  const background = mix(p.text, "#000000", 0.35);
  const text = mix(p.background, p.text, 0.1);
  return {
    page: mix(background, "#000000", 0.45),
    background,
    text,
    accent: mix(p.accent, "#ffffff", 0.35),
    accentTint: mix(p.accent, background, 0.75),
    badgeBorder: mix(mix(p.accent, "#ffffff", 0.35), background, 0.5),
    muted: mix(p.muted, "#ffffff", 0.45),
    subtle: mix(p.subtle, "#ffffff", 0.3),
    border: mix(text, background, 0.85),
    labelText: mix(p.labelText, "#ffffff", 0.35),
    labelBackground: mix(p.labelBackground, background, 0.75),
    labelBorder: mix(mix(p.labelText, "#ffffff", 0.35), background, 0.5),
    // Buttons keep their colours in dark mode, as they always have.
    buttonBackground: p.buttonBackground,
    buttonText: p.buttonText,
    link: mix(p.link, "#ffffff", 0.35),
    countText: mix(p.countText, "#ffffff", 0.45),
    countBackground: mix(p.countBackground, background, 0.75),
    countBorder: mix(mix(p.countText, "#ffffff", 0.45), background, 0.8),
  };
}

// A notice's colours (#402): a bar and an icon in the type's colour on a
// tint of it, like a status email. Fixed rather than taken from the palette,
// so a warning reads as one whatever the design's accent. Each clears 4.5:1
// on its tint. The icon's glyph is #fffffe, not #ffffff, so dark mode can
// recolour it without touching a button's white text.
type NoticeType = DesignSettings["content"]["notice"]["type"];
const NOTICE_COLOURS: Record<NoticeType, { light: [string, string]; dark: [string, string]; glyph: string }> = {
  info: { light: ["#1f55b8", "#e8eefa"], dark: ["#7fb0ff", "#18233a"], glyph: "i" },
  warning: { light: ["#a15c00", "#fbf0dc"], dark: ["#f2b45c", "#33261a"], glyph: "!" },
  alert: { light: ["#b3261e", "#fbe5e3"], dark: ["#ff8a80", "#3a1d1d"], glyph: "×" },
};
const NOTICE_GLYPH = "#fffffe";
// The notice's text when the design's own text colour can't be read on the
// tint (white text on a dark design used to land on the light tint). Not
// any palette colour, so dark mode can recolour it on its own.
const NOTICE_INK = { dark: "#1c1a1b", light: "#f4f1f2" };

// WCAG contrast ratio between two hex colours.
function contrast(a: string, b: string): number {
  const luminance = (hex: string) => {
    const [r, g, b] = [1, 3, 5].map((i) => {
      const c = parseInt(hex.slice(i, i + 2), 16) / 255;
      return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    }) as [number, number, number];
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
}

/**
 * A notice's colours on this design: the light set on a light design and
 * the dark set on a dark one. The text and links keep the design's colours
 * when they can be read on the tint (4.5:1), and otherwise fall back to an
 * ink that can, or for links, the type's colour.
 */
function noticeColours(type: NoticeType, p: Palette) {
  const lightDesign = isLight(p.background);
  const [bar, tint] = NOTICE_COLOURS[type][lightDesign ? "light" : "dark"];
  const readable = (colour: string) => contrast(colour, tint) >= 4.5;
  return {
    bar,
    tint,
    text: readable(p.text) ? p.text : isLight(tint) ? NOTICE_INK.dark : NOTICE_INK.light,
    link: readable(p.link) ? p.link : bar,
    // White on the light design's bar; on a dark design's lighter bar, the tint.
    glyph: lightDesign ? NOTICE_GLYPH : tint,
  };
}

function noticeMarkup(type: NoticeType, p: Palette, font: string): string {
  const { glyph } = NOTICE_COLOURS[type];
  const { bar: colour, tint, text, glyph: glyphColour } = noticeColours(type, p);
  return [
    `    {{#if notice}}`,
    `    <mj-section padding="4px 0 8px">`,
    `      <mj-column>`,
    `        <mj-text padding="0 25px">`,
    `          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:separate;"><tr><td style="background:${tint};border-left:4px solid ${colour};border-radius:4px;padding:10px 14px;">`,
    `            <table role="presentation" cellpadding="0" cellspacing="0"><tr>`,
    `              <td valign="top" style="padding:1px 10px 0 0;" aria-hidden="true"><div style="width:18px;height:18px;line-height:18px;border-radius:9px;background:${colour};color:${glyphColour};font-family:Arial,sans-serif;font-size:12px;font-weight:700;text-align:center;">${glyph}</div></td>`,
    `              <td style="font-family:${font};font-size:14px;line-height:1.45;color:${text};">{{#if notice.title}}<div style="font-weight:700;color:${text};">{{notice.title}}</div>{{/if}}{{#if notice.body}}<div style="color:${text};">{{notice.body}}</div>{{/if}}</td>`,
    `            </tr></table>`,
    `          </td></tr></table>`,
    `        </mj-text>`,
    `      </mj-column>`,
    `    </mj-section>`,
    `    {{/if}}`,
  ].join("\n");
}

// Custom CSS is inlined into the elements it styles, and that rewrites
// their whole style attribute with a space after each colon
// ("color: #0b5394"), so the dark-mode rules below, which match
// "color:#0b5394", missed those elements. With custom CSS (or code, which
// can be written either way) each rule also matches the spaced form.
function withSpaced(selector: string): string[] {
  const twin = selector.replace(/\[style\*="([a-z-]+):(?! )/g, '[style*="$1: ');
  return twin === selector ? [selector] : [selector, twin];
}

// Email clients honour dark mode in different ways: Apple Mail and others
// apply prefers-color-scheme styles, Outlook.com marks the page with
// data-ogsc/data-ogsb, and some (Thunderbird's dark toggle, Gmail's apps)
// rewrite colours themselves when an email doesn't say it supports dark.
// This declares support and swaps each of the design's inline colours for
// its dark counterpart, matched by value, so no element needs its own
// class. A design that is already dark is left as it is.
// The faintest text's shade before #499 (0.13.x and earlier). Code designs
// written then still carry it in their markup, so their dark mode keeps a
// rule for it.
const PRE_0140_DEFAULT_SUBTLE = "#9c8290";
function pre0140Subtle(p: Palette): string {
  const defaults = DEFAULT_DESIGN_SETTINGS.colors;
  return p.muted === defaults.muted && p.background === defaults.background
    ? PRE_0140_DEFAULT_SUBTLE
    : mix(p.muted, p.background, 0.3);
}

function darkModeHead(
  p: Palette,
  withDarkLogo = false,
  notice?: NoticeType,
  edge?: TopEdge,
  spaced = false,
  codeDesign = false,
): string {
  const declare = `<mj-raw><meta name="color-scheme" content="light dark"><meta name="supported-color-schemes" content="light dark"></mj-raw>`;
  if (!isLight(p.background)) return `
    ${declare}`;
  const d = darkPaletteFor(p);
  // [selectors, declaration, whether it's a background (Outlook.com marks
  // those with data-ogsb, text colours with data-ogsc)]
  const rules: [string[], string, boolean][] = [
    [
      ["body", `[style*="background-color:${p.page}"]`, `[style*="background:${p.page}"]`],
      `background-color:${d.page} !important;`,
      true,
    ],
    [
      [`[style*="background-color:${p.background}"]`, `[style*="background:${p.background}"]`],
      `background-color:${d.background} !important;`,
      true,
    ],
    [[`[style*="color:${p.text}"]`], `color:${d.text} !important;`, false],
    [[`[style*="color:${p.muted}"]`], `color:${d.muted} !important;`, false],
    // Left out when it's Secondary text itself, which the rule above covers.
    ...(p.subtle === p.muted ? [] : [[[`[style*="color:${p.subtle}"]`], `color:${d.subtle} !important;`, false] as [string[], string, boolean]]),
    ...(codeDesign && ![p.subtle, p.muted].includes(pre0140Subtle(p))
      ? [[[`[style*="color:${pre0140Subtle(p)}"]`], `color:${mix(pre0140Subtle(p), "#ffffff", 0.3)} !important;`, false] as [string[], string, boolean]]
      : []),
    [[`[style*="color:${p.accent}"]`], `color:${d.accent} !important;`, false],
    [[`[style*="background:${p.accentTint}"]`], `background:${d.accentTint} !important;`, true],
    [[`[style*="solid ${p.border}"]`], `border-color:${d.border} !important;`, false],
    [[`[style*="solid ${p.badgeBorder}"]`], `border-color:${d.badgeBorder} !important;`, false],
  ];
  // Advanced colours (#293) that differ from the ones above get their own
  // dark versions; the defaults are already covered.
  const covered = new Set([p.accent, p.text, p.muted, p.subtle]);
  if (!covered.has(p.labelText)) rules.push([[`[style*="color:${p.labelText}"]`], `color:${d.labelText} !important;`, false]);
  if (!covered.has(p.link) && p.link !== p.labelText) rules.push([[`[style*="color:${p.link}"]`], `color:${d.link} !important;`, false]);
  if (p.labelBackground !== p.accentTint) {
    rules.push([[`[style*="background:${p.labelBackground}"]`], `background:${d.labelBackground} !important;`, true]);
  }
  if (p.labelBorder !== p.badgeBorder) {
    rules.push([[`[style*="solid ${p.labelBorder}"]`], `border-color:${d.labelBorder} !important;`, false]);
  }
  // Count bubbles in colours of their own (#518) get dark versions too,
  // scoped to the bubbles' class so a colour they share with something
  // else only changes them. Later than the rules above, so these win.
  if (p.countText !== p.muted) {
    rules.push([[`.latestarr-count[style*="color:${p.countText}"]`], `color:${d.countText} !important;`, false]);
  }
  if (p.countBackground !== p.page) {
    rules.push([[`.latestarr-count[style*="background:${p.countBackground}"]`], `background:${d.countBackground} !important;`, true]);
  }
  if (p.countBorder !== p.border) {
    rules.push([[`.latestarr-count[style*="solid ${p.countBorder}"]`], `border-color:${d.countBorder} !important;`, false]);
  }
  // A top edge in colours of its own (#497) lightens like the accent does,
  // so it keeps its contrast on the dark card. The defaults stay as they
  // always have. Scoped to the edge's own markup, so a colour it shares
  // with something else only changes the edge.
  if (edge) {
    const dark = (colour: string) => mix(colour, "#ffffff", 0.35);
    if (edge.style === "solid" && edge.custom.first) {
      rules.push([[`[style*="border-top:4px solid ${edge.first}"]`], `border-top-color:${dark(edge.first)} !important;`, false]);
    }
    if (edge.style === "airmail") {
      for (const key of ["first", "second"] as const) {
        if (edge.custom[key] && !(key === "second" && edge.second === edge.first)) {
          rules.push([[`.airmail-edge td[bgcolor="${edge[key]}"]`], `background-color:${dark(edge[key])} !important;`, true]);
        }
      }
    }
  }
  // A notice's tint, bar, icon and glyph (#402), its fallback ink, and a
  // link drawn in the type's colour.
  if (notice) {
    const { light, dark } = NOTICE_COLOURS[notice];
    rules.push(
      [[`[style*="background:${light[1]}"]`], `background:${dark[1]} !important;`, true],
      [[`[style*="solid ${light[0]}"]`], `border-color:${dark[0]} !important;`, false],
      [[`[style*="background:${light[0]}"]`], `background:${dark[0]} !important;`, true],
      [[`[style*="color:${NOTICE_GLYPH}"]`], `color:${d.background} !important;`, false],
      [[`[style*="color:${NOTICE_INK.dark}"]`], `color:${NOTICE_INK.light} !important;`, false],
      [[`[style*="color:${light[0]}"]`], `color:${dark[0]} !important;`, false],
    );
  }
  const css = (outlook: boolean) =>
    rules
      .map(([selectors, declaration, isBackground]) => {
        const prefix = outlook ? (isBackground ? "[data-ogsb] " : "[data-ogsc] ") : "";
        return `${(spaced ? selectors.flatMap(withSpaced) : selectors).map((selector) => prefix + selector).join(", ")} { ${declaration} }`;
      })
      .join("\n      ");
  return `
    ${declare}
    <mj-style>
      :root { color-scheme: light dark; supported-color-schemes: light dark; }
      @media (prefers-color-scheme: dark) {
      ${css(false)}${withDarkLogo ? `\n      ${logoSwapCss("")}` : ""}
      }
      ${css(true)}${withDarkLogo ? `\n      ${logoSwapCss("[data-ogsc] ")}` : ""}
    </mj-style>`;
}

// The footer's links are text only: Gmail drops data: and SVG images,
// and Outlook drops data: images, so icons there showed as broken (#475).
// Icons in emails would need to be PNGs attached to each email (#403).

// One item's markup for the chosen layout. Plain HTML, so it always sits
// inside an <mj-raw> (mjml silently drops bare HTML in a column). Every
// value interpolated here comes from validated settings (hex colours, a
// font from our own catalog), never free text.
const SUMMARY_VARIABLES: Record<DesignSettings["summaryLength"], string> = {
  short: "overviewShort",
  medium: "overviewMedium",
  long: "overviewLong",
};

function itemMarkup(settings: DesignSettings, p: Palette, font: string, withFallbackNote: boolean): string {
  const { show } = settings;
  const fallbackNote = withFallbackNote
    ? `{{#if isFallback}}<div style="font-size:12px;color:${p.subtle};margin-top:3px;">From the library</div>{{/if}}`
    : "";
  const pill = (text: string, extra = "") =>
    `<span style="display:inline-block;font-size:12px;font-weight:600;color:${p.labelText};background:${p.labelBackground};border:1px solid ${p.labelBorder};border-radius:999px;padding:1px 8px;${extra}">${text}</span>`;
  // A grouped series says how many episodes it stands for instead of its type.
  const badge = show.badge
    ? `{{#if episodeCount}} ${pill("{{episodeCount}} new episodes", "vertical-align:middle;")}{{else}}{{#if contentLabel}} ${pill("{{contentLabel}}", "vertical-align:middle;")}{{/if}}{{/if}}`
    : "";
  const linkedTitle = `{{#if externalUrl}}<a href="{{externalUrl}}" style="color:inherit;text-decoration:none;">{{title}}</a>{{else}}{{title}}{{/if}}`;
  // Left out entirely for an item with none of these, rather than leaving
  // an empty line.
  const details = (markup: string) => `{{#if detailsLine}}${markup}{{/if}}`;
  const episodeList = (size: number) =>
    `{{#if episodes}}<div style="margin-top:4px;">{{#each episodes}}<div style="font-size:${size}px;color:${p.muted};margin-top:2px;">{{#if externalUrl}}<a href="{{externalUrl}}" style="color:inherit;text-decoration:none;">{{subtitle}}</a>{{else}}{{subtitle}}{{/if}}</div>{{/each}}{{#if moreEpisodes}}<div style="font-size:${size}px;color:${p.subtle};margin-top:2px;">and {{moreEpisodes}} more</div>{{/if}}</div>{{/if}}`;

  if (settings.layout === "compact") {
    return `<div style="padding:9px 0;border-top:1px solid ${p.border};font-family:${font};font-size:15px;color:${p.text};">` +
      `<span style="font-weight:700;">${linkedTitle}</span>${badge}` +
      (show.subtitle ? `{{#if subtitle}} <span style="color:${p.muted};font-size:14px;">· {{subtitle}}</span>{{/if}}` : "") +
      (show.details ? details(`<span style="color:${p.accent};font-size:13px;font-weight:600;"> {{detailsLine}}</span>`) : "") +
      (show.subtitle ? episodeList(13) : "") +
      (show.dates ? `<div style="font-size:12px;color:${p.subtle};margin-top:2px;">Added {{addedAtFormatted}}</div>` : "") +
      fallbackNote +
      `</div>`;
  }

  if (settings.layout === "grid") {
    const poster = show.poster
      ? `{{#if posterUrl}}{{#if externalUrl}}<a href="{{externalUrl}}">{{/if}}<img src="{{posterUrl}}" width="140" alt="{{title}} cover art" style="display:block;width:100%;max-width:140px;border-radius:8px;margin-bottom:6px;" />{{#if externalUrl}}</a>{{/if}}{{/if}}`
      : "";
    return `<div style="display:inline-block;width:50%;vertical-align:top;box-sizing:border-box;padding:0 12px 18px 0;font-family:${font};">` +
      poster +
      `<div style="font-weight:700;font-size:15px;color:${p.text};">${linkedTitle}</div>` +
      (show.badge ? `<div style="margin-top:3px;">${badge.trim()}</div>` : "") +
      (show.subtitle ? `{{#if subtitle}}<div style="color:${p.muted};font-size:13px;margin-top:2px;">{{subtitle}}</div>{{/if}}` : "") +
      (show.details ? details(`<div style="font-size:12px;font-weight:600;color:${p.accent};margin-top:2px;">{{detailsLine}}</div>`) : "") +
      fallbackNote +
      `</div>`;
  }

  // "cards": a poster beside the details, one row per item, rows divided
  // by a hairline.
  const lines = [
    `        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-top:1px solid ${p.border};">`,
    `        <tr>`,
  ];
  if (show.poster) {
    lines.push(
      `        {{#if posterUrl}}<td width="72" style="vertical-align:top;padding:14px 14px 14px 0;">{{#if externalUrl}}<a href="{{externalUrl}}">{{/if}}<img src="{{posterUrl}}" width="72" alt="{{title}} cover art" style="display:block;width:72px;max-width:72px;border-radius:6px;" />{{#if externalUrl}}</a>{{/if}}</td>{{/if}}`,
    );
  }
  lines.push(`        <td style="vertical-align:top;padding:14px 0;font-family:${font};">`);
  lines.push(`          <div style="font-weight:700;font-size:16px;line-height:1.3;color:${p.text};">${linkedTitle}${badge}</div>`);
  if (show.subtitle) {
    lines.push(`          {{#if subtitle}}<div style="color:${p.muted};font-size:14px;margin-top:3px;">{{subtitle}}</div>{{/if}}`);
    lines.push(`          ${episodeList(14)}`);
  }
  if (show.details) {
    lines.push(details(`          <div style="font-size:13px;font-weight:600;color:${p.accent};margin-top:3px;">{{detailsLine}}</div>`));
  }
  if (show.overview) {
    const summary = SUMMARY_VARIABLES[settings.summaryLength];
    lines.push(`          {{#if ${summary}}}<div style="font-size:14px;color:${p.text};margin-top:6px;line-height:1.45;">{{${summary}}}</div>{{/if}}`);
  }
  if (show.dates) {
    lines.push(`          <div style="font-size:12px;color:${p.subtle};margin-top:6px;">Added {{addedAtShort}}{{#if releaseDateShort}} · Out {{releaseDateShort}}{{/if}}</div>`);
  }
  if (fallbackNote) lines.push(`          ${fallbackNote}`);
  lines.push(`        </td>`, `        </tr>`, `        </table>`);
  return lines.join("\n");
}

// Grid items are inline-blocks; font-size:0 on the wrapper removes the gap
// whitespace would otherwise leave between them.
function wrapItems(settings: DesignSettings, inner: string): string {
  return settings.layout === "grid" ? `<div style="font-size:0;">${inner}</div>` : inner;
}

// Items line up with the text above them (mj-text has 25px side padding).
// mjml places <mj-raw> content directly inside the column's <tbody>, so
// the wrapper has to be a table row: a <div> there gets moved out by the
// browser's HTML parser.
function wrapSectionItems(settings: DesignSettings, inner: string): string {
  return `<tr><td style="padding:0 25px;">${wrapItems(settings, inner)}</td></tr>`;
}

function heading(text: string, p: Palette, font: string): string {
  return `        <mj-text font-family="${font}" font-size="12px" font-weight="700" letter-spacing="1px" text-transform="uppercase" color="${p.accent}" padding-bottom="2px">${text}</mj-text>`;
}

type ButtonLook = DesignSettings["buttons"];

const BUTTON_RADIUS: Record<ButtonLook["shape"], string> = { square: "0px", rounded: "8px", pill: "999px" };
// [vertical, horizontal] padding and font size; an outlined button loses a
// pixel each way to its border, so both kinds come out the same size.
const BUTTON_SIZE: Record<ButtonLook["size"], { padding: [number, number]; fontSize: string }> = {
  regular: { padding: [10, 20], fontSize: "14px" },
  small: { padding: [7, 14], fontSize: "13px" },
};

// A button's icon (#403), when it has one: a small image before the label,
// 16px tall. Width and height are both set, which Outlook needs to size it.
export const BUTTON_ICON_MARKUP =
  '{{#if icon}}<img src="{{icon.src}}" width="{{icon.width}}" height="16" alt="" style="display:inline-block;width:{{icon.width}}px;height:16px;border:0;margin:0 7px 0 0;vertical-align:-3px;" />{{/if}}';

// A button for the current {label, url}: filled in the button colour, or
// outlined in it. The design's own buttons follow `style`; "Watch on
// Plex"-style source buttons follow `sourceStyle`. Both follow the design's
// button shape and size (#293). mj-button draws them as tables, so they
// keep their shape in Outlook too.
function button(p: Palette, font: string, kind: "primary" | "secondary", look: ButtonLook): string {
  const outlined = (kind === "primary" ? look.style : look.sourceStyle) === "outline";
  const colors = outlined
    ? `background-color="${p.background}"\n          color="${p.buttonBackground}"\n          border="1px solid ${p.buttonBackground}"`
    : `background-color="${p.buttonBackground}"\n          color="${p.buttonText}"`;
  const { padding, fontSize } = BUTTON_SIZE[look.size];
  const [vertical, horizontal] = outlined ? [padding[0] - 1, padding[1] - 1] : padding;
  return `        <mj-button
          href="{{url}}"
          ${colors}
          font-family="${font}"
          font-size="${fontSize}"
          font-weight="600"
          border-radius="${BUTTON_RADIUS[look.shape]}"
          inner-padding="${vertical}px ${horizontal}px"
          align="left"
          padding-top="0"
          padding-bottom="8px"
        >${BUTTON_ICON_MARKUP}{{label}}</mj-button>`;
}

// "Nothing new this time" and a "Browse movies" button in the design's own
// style (#292). Sections that already end with "Watch on Plex"-style source
// buttons skip it, since those go to the same library.
function libraryLinkWhenEmpty(
  section: { name: SectionNameKey },
  contentType: string,
  perSection: boolean,
  p: Palette,
  font: string,
  buttons: ButtonLook,
): string {
  const link = [
    `        {{#libraryLinkFor contentType="${contentType}" label=sectionNames.${section.name}.browse}}`,
    button(p, font, "secondary", buttons),
    `        {{/libraryLinkFor}}`,
  ].join("\n");
  return [
    `        {{#ifAnyItems contentType="${contentType}"}}{{else}}`,
    emptyMessage(p, font),
    perSection ? `        {{#sourceButtonsFor contentType="${contentType}"}}{{else}}\n${link}\n        {{/sourceButtonsFor}}` : link,
    `        {{/ifAnyItems}}`,
  ].join("\n");
}

// "+ 76 more books", under a list the limit cut short, linked to the
// source's Public URL when it has one (#362). The hash matches the list's.
function moreLine(hash: string, p: Palette, font: string): string {
  return [
    `        {{#moreFor ${hash}}}`,
    `        <mj-text font-family="${font}" font-size="13px" color="${p.muted}" padding-top="0">{{#if url}}<a href="{{url}}" target="_blank" rel="noopener" style="color:${p.link};font-weight:600;text-decoration:none;">{{label}} &rarr;</a>{{else}}{{label}}{{/if}}</mj-text>`,
    `        {{/moreFor}}`,
  ].join("\n");
}

function emptyMessage(p: Palette, font: string): string {
  return `        <mj-text font-family="${font}" font-size="14px" color="${p.muted}">Nothing new this time.</mj-text>`;
}

// Each section of a grouped newsletter: episodes and seasons share "TV".
// Each section's heading and "Browse ..." label come from the design's
// wording (wording.ts), as {{sectionNames.<name>.heading}} and .browse.
const SECTIONS: { kinds: DesignKind[]; name: SectionNameKey }[] = [
  { kinds: ["movie"], name: "movie" },
  { kinds: ["tv_episode", "tv_season"], name: "tv" },
  { kinds: ["book"], name: "book" },
  { kinds: ["audiobook"], name: "audiobook" },
  { kinds: ["game"], name: "game" },
  { kinds: ["album"], name: "music" },
  { kinds: ["podcast_episode"], name: "podcast" },
];

// The airmail stripe across the top of the card: the accent and airmail
// blue in turn, with gaps. Email apps don't draw CSS gradients reliably
// (Outlook, some Gmail views), so it's a row of table cells, which every
// client draws; the dashes are straight rather than slanted. The rounded
// corners clip it where the app supports it, and Outlook draws it square.
const AIRMAIL_BLUE = "#2f5fb8";
const AIRMAIL_ROSE = "#c31d4c";
const AIRMAIL_REPEATS = 12;

// Whether a colour is a blue that airmail blue wouldn't stand apart from.
function isBlue(hex: string): boolean {
  const [r, g, b] = [0, 1, 2].map((i) => parseInt(hex.slice(1 + i * 2, 3 + i * 2), 16) / 255);
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  if (max - min < 0.15 || max !== b) return false;
  const hue = 60 * (4 + (r - g) / (max - min));
  return hue >= 190 && hue <= 250;
}

interface TopEdge {
  style: DesignSettings["topEdge"];
  first: string;
  second: string;
  /** Which colours the design chose, rather than the defaults. */
  custom: { first: boolean; second: boolean };
}

// The top edge's colours (#497): the design's own, or the accent and then
// airmail blue. A blue first dash pairs with rose instead, so the dashes
// still alternate.
function topEdgeFor(settings: DesignSettings, accent: string): TopEdge {
  const { first: ownFirst, second: ownSecond } = settings.topEdgeColors;
  const first = ownFirst?.toLowerCase() ?? accent;
  const second = ownSecond?.toLowerCase() ?? (isBlue(first) ? AIRMAIL_ROSE : AIRMAIL_BLUE);
  return { style: settings.topEdge, first, second, custom: { first: ownFirst !== null, second: ownSecond !== null } };
}

function airmailEdge(first: string, second: string): string {
  // Each repeat: the first dash, a gap, the second dash, a gap (4:3:4:3).
  const unit = 100 / (14 * AIRMAIL_REPEATS);
  const cell = (colour: string | null, units: number) => {
    const width = `${(unit * units).toFixed(3)}%`;
    return colour
      ? `<td width="${width}" height="4" bgcolor="${colour}" style="width:${width};height:4px;line-height:4px;font-size:0;background-color:${colour};">&nbsp;</td>`
      : `<td width="${width}" height="4" style="width:${width};height:4px;line-height:4px;font-size:0;">&nbsp;</td>`;
  };
  const cells = Array.from({ length: AIRMAIL_REPEATS }, () =>
    [cell(first, 4), cell(null, 3), cell(second, 4), cell(null, 3)].join(""),
  ).join("");
  // Straight in the wrapper, not in a column: a column puts raw markup
  // inside a <tbody>, where a table isn't allowed and browsers move it out.
  // Outlook reads the wrapper's own table there, so it gets a row of its own.
  return `
      <mj-raw>
        <!--[if mso | IE]><tr><td><![endif]-->
        <table role="presentation" class="airmail-edge" width="100%" cellpadding="0" cellspacing="0" style="width:100%;table-layout:fixed;border-collapse:collapse;"><tr>${cells}</tr></table>
        <div style="height:12px;line-height:12px;font-size:0;">&nbsp;</div>
        <!--[if mso | IE]></td></tr><![endif]-->
      </mj-raw>`;
}

// Sections in the design's chosen order: each sits where its first kind is.
function orderedSections(order: DesignKind[]) {
  const rank = (kinds: DesignKind[]) => Math.min(...kinds.map((kind) => {
    const index = order.indexOf(kind);
    return index === -1 ? order.length : index;
  }));
  return [...SECTIONS].sort((a, b) => rank(a.kinds) - rank(b.kinds));
}

function ungroupedItems(settings: DesignSettings, p: Palette, font: string): string {
  const { limit, empty, groupEpisodes } = settings.sections;
  const card = itemMarkup(settings, p, font, false);
  const hash = [`count="${limit ?? MAX_SHOWN_ITEMS}"`, groupEpisodes ? `groupEpisodes="true"` : ""].filter(Boolean).join(" ");
  const open = `{{#mediaList ${hash}}}`;
  const close = `{{/mediaList}}`;
  const list = [
    `    <mj-section padding="4px 0 12px">`,
    `      <mj-column>`,
    `        <mj-raw>`,
    `        ${wrapSectionItems(settings, `${open}\n${card}\n        ${close}`)}`,
    `        </mj-raw>`,
    settings.sections.showMore ? moreLine(hash, p, font) : "",
    `      </mj-column>`,
    `    </mj-section>`,
  ]
    .filter(Boolean)
    .join("\n");

  let whenEmpty: string;
  if (empty === "random") {
    const fallbackCard = itemMarkup(settings, p, font, true);
    whenEmpty = [
      `    <mj-section padding="4px 0 12px">`,
      `      <mj-column>`,
      `        <mj-text font-family="${font}" font-size="14px" color="${p.muted}">Nothing new this time. Here are a few from the library:</mj-text>`,
      `        <mj-raw>`,
      `        ${wrapSectionItems(settings, `{{#mediaList emptyFallback="random" fallbackCount="${limit ?? 5}"}}\n${fallbackCard}\n        {{/mediaList}}`)}`,
      `        </mj-raw>`,
      `      </mj-column>`,
      `    </mj-section>`,
    ].join("\n");
  } else if (empty === "hide") {
    whenEmpty = "";
  } else {
    whenEmpty = [
      `    <mj-section padding="4px 0 12px">`,
      `      <mj-column>`,
      emptyMessage(p, font),
      `      </mj-column>`,
      `    </mj-section>`,
    ].join("\n");
  }

  return whenEmpty
    ? `    {{#if items.length}}\n${list}\n    {{else}}\n${whenEmpty}\n    {{/if}}`
    : `    {{#if items.length}}\n${list}\n    {{/if}}`;
}

function groupedItems(settings: DesignSettings, p: Palette, font: string): string {
  const { limit, empty, order, groupEpisodes } = settings.sections;
  const { sourceButtons } = settings.content;
  const perSection = sourceButtons.enabled && sourceButtons.placement === "sections";
  const blocks =orderedSections(order).map((section) => {
    const contentType = section.kinds.join(",");
    const hash = [
      `contentType="${contentType}"`,
      `count="${limit ?? MAX_SHOWN_ITEMS}"`,
      groupEpisodes ? `groupEpisodes="true"` : "",
      empty === "random" ? `emptyFallback="random" fallbackCount="${limit ?? 5}"` : "",
    ]
      .filter(Boolean)
      .join(" ");
    const card = itemMarkup(settings, p, font, empty === "random");
    // The list's own hash, less the empty fallback, which never applies
    // when there's more than fits.
    const moreHash = [`contentType="${contentType}"`, `count="${limit ?? MAX_SHOWN_ITEMS}"`, groupEpisodes ? `groupEpisodes="true"` : ""]
      .filter(Boolean)
      .join(" ");
    const body = [
      `    <mj-section padding="8px 0 4px">`,
      `      <mj-column>`,
      heading(`{{sectionNames.${section.name}.heading}}`, p, font),
      `        <mj-raw>`,
      `        ${wrapSectionItems(settings, `{{#mediaList ${hash}}}\n${card}\n        {{/mediaList}}`)}`,
      `        </mj-raw>`,
      settings.sections.showMore ? moreLine(moreHash, p, font) : "",
      empty === "message" ? `        {{#ifAnyItems contentType="${contentType}"}}{{else}}\n${emptyMessage(p, font)}\n        {{/ifAnyItems}}` : "",
      empty === "link" ? libraryLinkWhenEmpty(section, contentType, perSection, p, font, settings.buttons) : "",
      perSection
        ? `        {{#sourceButtonsFor contentType="${contentType}"}}\n${button(p, font, "secondary", settings.buttons)}\n        {{/sourceButtonsFor}}`
        : "",
      `      </mj-column>`,
      `    </mj-section>`,
    ]
      .filter(Boolean)
      .join("\n");
    // A section with nothing new is left out entirely when empty sections
    // are hidden; otherwise it only appears for content types this
    // newsletter's linked sources actually provide.
    return empty === "hide"
      ? `    {{#ifAnyItems contentType="${contentType}"}}\n${body}\n    {{/ifAnyItems}}`
      : `    {{#ifKindLinked contentType="${contentType}"}}\n${body}\n    {{/ifKindLinked}}`;
  });

  // With nothing new, and no section left to say so (they're hidden, or no
  // source is linked), one line says it for the whole issue.
  const message = `    <mj-section>\n      <mj-column>\n        <mj-text font-family="${font}" font-size="14px" color="${p.muted}">No new items in this period.</mj-text>\n      </mj-column>\n    </mj-section>`;
  const nothingAtAll =
    empty === "hide"
      ? `    {{#unless items.length}}\n${message}\n    {{/unless}}`
      : `    {{#unless items.length}}{{#unless hasLinkedSources}}\n${message}\n    {{/unless}}{{/unless}}`;
  return [...blocks, nothingAtAll].filter(Boolean).join("\n");
}

function mostWatchedSection(settings: DesignSettings, p: Palette, font: string): string {
  const { mostWatched } = settings.sections;
  if (!mostWatched.enabled) return "";
  const card = itemMarkup(settings, p, font, false);
  return [
    `    {{#ifAnyItems sort="mostWatched"}}`,
    `    <mj-section padding="8px 0 4px">`,
    `      <mj-column>`,
    heading("Most watched", p, font),
    `        <mj-raw>`,
    `        ${wrapSectionItems(settings, `{{#mediaList sort="mostWatched" count="${mostWatched.count}"}}\n${card}\n        {{/mediaList}}`)}`,
    `        </mj-raw>`,
    `      </mj-column>`,
    `    </mj-section>`,
    `    {{/ifAnyItems}}`,
  ].join("\n");
}

// Custom CSS goes into an <mj-style inline="inline"> block. "<" is removed
// so it can't close the tag early, and "{{" / "}}" so Handlebars doesn't
// treat any of it as template syntax. Valid CSS needs neither.
function sanitizeCss(css: string): string {
  return css.replace(/</g, "").replace(/\{\{|\}\}/g, "");
}

// The email is a card on a softly tinted page: an accent bar across the
// top, the name, date range, and counts, then the items, with the credits
// below the card.
// Stands in for the generated dark-mode styles in a design switched to
// code, so its markup doesn't open with ~25 lines of CSS. Expanded when
// the email is rendered (expandDarkModeMarker); deleting the line turns
// the dark-mode colours off.
export const DARK_MODE_MARKER = "<!-- latestarr:dark-mode (dark-mode colours for this design are added here when it's sent; delete this line to leave them out) -->";
const DARK_MODE_MARKER_PATTERN = /<!--\s*latestarr:dark-mode\b[^>]*-->/;

export function expandDarkModeMarker(mjml: string, settings: DesignSettings): string {
  return mjml.replace(DARK_MODE_MARKER_PATTERN, () => darkModeHead(paletteFor(settings), hasDarkLogo(settings), undefined, undefined, true, true).trim());
}

// Whether the logo options name a dark-mode image (it may still fail to
// load, in which case the swap rules match nothing).
function hasDarkLogo(settings: DesignSettings): boolean {
  const { logo } = settings;
  return (logo.source === "upload" && Boolean(logo.darkImageId)) || (logo.source === "url" && Boolean(logo.darkUrl));
}

export function buildDesignMjml(settings: DesignSettings, options: { darkModeMarker?: boolean } = {}): string {
  const p = paletteFor(settings);
  const edge = topEdgeFor(settings, p.accent);
  const font = EMAIL_FONTS[settings.font].stack;
  const css = sanitizeCss(settings.customCss).trim();
  const customCss = css ? `\n    <mj-style inline="inline">${css}</mj-style>` : "";
  const { notice } = settings.content;
  const noticeType = notice.title || notice.body ? notice.type : undefined;
  const darkMode = options.darkModeMarker
    ? `\n    ${DARK_MODE_MARKER}`
    : darkModeHead(p, hasDarkLogo(settings), noticeType, edge, css !== "");
  const head = `\n  <mj-head>${darkMode}${customCss}\n  </mj-head>`;

  // Without a lookback window (a code path only tests use) there's no date
  // range, so the counts stand alone.
  const summary = settings.showLookbackLine
    ? `
        <mj-text font-family="${font}" font-size="14px" color="${p.muted}" padding-top="0">{{#if periodFormatted}}{{periodFormatted}} · {{/if}}{{#if itemCount}}{{itemCount}} new{{else}}Nothing new{{/if}}</mj-text>
        {{#if kindCounts.length}}
        <mj-text font-family="${font}" padding-top="2px" line-height="26px">{{#each kindCounts}}<span class="latestarr-count" style="display:inline-block;font-size:12px;font-weight:600;color:${p.countText};background:${p.countBackground};border:1px solid ${p.countBorder};border-radius:999px;padding:2px 10px;margin:0 4px 4px 0;">{{this}}</span>{{/each}}</mj-text>
        {{/if}}`
    : "";

  const items = settings.sections.groupByType ? groupedItems(settings, p, font) : ungroupedItems(settings, p, font);
  const mostWatched = mostWatchedSection(settings, p, font);

  const { ctaPlacement, sourceButtons } = settings.content;
  const ctas = `
    {{#if ctas.length}}
    <mj-section padding="0 0 8px">
      <mj-column>
        {{#each ctas}}
${button(p, font, "primary", settings.buttons)}
        {{/each}}
      </mj-column>
    </mj-section>
    {{/if}}`;
  // Under each section needs sections; without them the buttons go after the items.
  const sourcePlacement = !sourceButtons.enabled
    ? null
    : sourceButtons.placement === "sections" && !settings.sections.groupByType
      ? "end"
      : sourceButtons.placement;
  const allSourceButtons = `
    {{#if sourceButtons.length}}
    <mj-section padding="4px 0 8px">
      <mj-column>
        {{#each sourceButtons}}
${button(p, font, "secondary", settings.buttons)}
        {{/each}}
      </mj-column>
    </mj-section>
    {{/if}}`;
  const name = `
        <mj-text font-family="${font}" font-size="26px" line-height="1.25" font-weight="700" color="${p.text}">{{newsletterName}}</mj-text>`;
  // {{logo}} is empty when the logo couldn't be loaded, so the name shows
  // even when the logo is meant to replace it.
  const { logo } = settings;
  const logoText = `
        <mj-text align="${logo.align}" padding-bottom="${logo.placement === "replace" ? "10px" : "4px"}">{{logo}}</mj-text>`;
  const heading =
    logo.source === "none"
      ? name
      : logo.placement === "replace"
        ? `
        {{#if logo}}${logoText}
        {{else}}${name}
        {{/if}}`
        : `
        {{#if logo}}${logoText}
        {{/if}}${name}`;
  const title = `${heading}${summary}`;
  const intro = `
        <mj-text font-family="${font}" font-size="15px" line-height="1.5" color="${p.text}" padding-top="8px" align="${settings.content.introAlign}">{{introText}}</mj-text>`;
  // Buttons above the intro sit between the heading and the intro, so the
  // intro gets a section of its own.
  const header =
    ctaPlacement === "beforeIntro"
      ? `
    <mj-section padding="8px 0 4px">
      <mj-column>${title}
      </mj-column>
    </mj-section>${ctas}
    {{#if introText}}
    <mj-section padding="0 0 4px">
      <mj-column>${intro}
      </mj-column>
    </mj-section>
    {{/if}}`
      : `
    <mj-section padding="8px 0 4px">
      <mj-column>${title}
        {{#if introText}}${intro}
        {{/if}}
      </mj-column>
    </mj-section>${ctaPlacement === "afterIntro" ? ctas : ""}`;

  // The card's top edge: a border, or the airmail stripe as its first row.
  const cardTop =
    edge.style === "airmail"
      ? `border-radius="14px" padding="0 0 16px">${airmailEdge(edge.first, edge.second)}`
      : `border-top="4px solid ${edge.first}" border-radius="14px" padding="12px 0 16px">`;

  return `
<mjml>${head}
  <mj-body background-color="${p.page}">
    <mj-section padding="12px 0"><mj-column><mj-spacer height="8px" /></mj-column></mj-section>
    <mj-wrapper background-color="${p.background}" ${cardTop}${header}${noticeType && notice.placement === "afterIntro" ? `\n${noticeMarkup(noticeType, p, font)}` : ""}${sourcePlacement === "top" ? allSourceButtons : ""}
${items}${mostWatched ? `\n${mostWatched}` : ""}${sourcePlacement === "end" ? allSourceButtons : ""}${noticeType && notice.placement === "beforeFooter" ? `\n${noticeMarkup(noticeType, p, font)}` : ""}
    {{#if footerNote}}
    <mj-section padding="8px 0 0">
      <mj-column>
        <mj-text font-family="${font}" font-size="14px" line-height="1.5" color="${p.muted}" align="${settings.content.footerAlign}">{{footerNote}}</mj-text>
      </mj-column>
    </mj-section>
    {{/if}}${ctaPlacement === "end" ? ctas.replace('padding="0 0 8px"', 'padding="12px 0 0"') : ""}
    </mj-wrapper>
    <mj-section padding="16px 0 28px">
      <mj-column>
        <mj-text font-family="${font}" font-size="12px" line-height="1.6" color="${p.subtle}" align="center">
          Sent by LatestArr on {{generatedAtFormatted}}<br />
          <a href="https://www.latestarr.app" style="color:${p.subtle};text-decoration:none;" target="_blank" rel="noopener">LatestArr.app</a>
          &nbsp;·&nbsp;
          <a href="https://github.com/jshields-ca/LatestArr/issues" style="color:${p.subtle};text-decoration:none;" target="_blank" rel="noopener">Report an issue</a>{{#if unsubscribeUrl}}<br />
          <a href="{{unsubscribeUrl}}" style="color:${p.subtle};text-decoration:underline;" target="_blank" rel="noopener">Unsubscribe</a>{{else if unsubscribeByReply}}<br />
          Don't want these? Reply and ask to unsubscribe.{{/if}}
        </mj-text>
      </mj-column>
    </mj-section>
  </mj-body>
</mjml>
`;
}
