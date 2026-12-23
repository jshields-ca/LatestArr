// Mirrors apps/server/src/render/design.ts's designSettingsSchema. The
// server validates and fills defaults; this copy gives the editor a typed
// shape and a starting point for new designs. Keep the two in sync.

export type DesignKind =
  | "movie"
  | "tv_episode"
  | "tv_season"
  | "book"
  | "audiobook"
  | "game"
  | "album"
  | "podcast_episode";
export type DesignLayout = "cards" | "compact" | "grid";
export type DesignEmptySection = "hide" | "message" | "link" | "random";
/** The email card's top edge: a line in the accent, or the airmail stripe (#332). */
export type DesignTopEdge = "solid" | "airmail";
export type DesignSummaryLength = "short" | "medium" | "long";

export interface DesignCta {
  label: string;
  url: string;
  /** A built-in icon's name, an image's address, or null for none (#403).
   *  "" while an image address is still to be typed. */
  icon?: string | null;
}

// The built-in button icons (#403). Keep the names in step with
// apps/server/src/render/button-icon-art.ts, which draws them in the email.
export const BUTTON_APP_ICONS = [
  { name: "plex", label: "Plex" },
  { name: "jellyfin", label: "Jellyfin" },
  { name: "emby", label: "Emby" },
  { name: "audiobookshelf", label: "Audiobookshelf" },
  { name: "booklore", label: "BookLore" },
  { name: "bookorbit", label: "BookOrbit" },
  { name: "grimmory", label: "Grimmory" },
  { name: "romm", label: "RomM" },
  { name: "tautulli", label: "Tautulli" },
] as const;

export const BUTTON_SYMBOL_ICONS = [
  { name: "play", label: "Play" },
  { name: "film", label: "Film" },
  { name: "tv", label: "TV" },
  { name: "book", label: "Book" },
  { name: "headphones", label: "Headphones" },
  { name: "music", label: "Music" },
  { name: "gamepad", label: "Game controller" },
  { name: "calendar", label: "Calendar" },
  { name: "message", label: "Message" },
  { name: "heart", label: "Heart" },
  { name: "star", label: "Star" },
  { name: "gift", label: "Gift" },
  { name: "download", label: "Download" },
  { name: "link", label: "Link" },
  { name: "info", label: "Info" },
] as const;

const BUTTON_ICON_NAMES: ReadonlySet<string> = new Set(
  [...BUTTON_APP_ICONS, ...BUTTON_SYMBOL_ICONS].map((icon) => icon.name),
);

export function isBuiltInButtonIcon(icon: string | null | undefined): boolean {
  return Boolean(icon) && BUTTON_ICON_NAMES.has(icon!);
}

export const MAX_DESIGN_CTAS = 4;

export type DesignCtaPlacement = "beforeIntro" | "afterIntro" | "end";
export type DesignSourceButtonPlacement = "top" | "sections" | "end";
export type DesignTextAlign = "left" | "center" | "right";

export interface DesignButtons {
  shape: "square" | "rounded" | "pill";
  // The design's own buttons, and "Where to watch" buttons.
  style: "filled" | "outline";
  sourceStyle: "filled" | "outline";
  size: "regular" | "small";
}

// A logo at the top (#302): an uploaded image, or an image URL that's
// embedded when sending or linked.
export interface DesignLogo {
  source: "none" | "upload" | "url";
  imageId: string | null;
  darkImageId: string | null;
  url: string | null;
  darkUrl: string | null;
  urlMode: "embed" | "link";
  link: string | null;
  placement: "above" | "replace";
  align: DesignTextAlign;
  maxWidth: number;
  alt: string;
}

// Mirrors the server's LOGO_MIN_WIDTH and LOGO_MAX_WIDTH.
export const LOGO_MIN_WIDTH = 40;
export const LOGO_MAX_WIDTH = 550;

// A highlighted notice (#402). Shown when it has a title or text.
export type DesignNoticeType = "info" | "warning" | "alert";
export interface DesignNotice {
  type: DesignNoticeType;
  title: string;
  // Markdown, like the intro.
  body: string;
  placement: "afterIntro" | "beforeFooter";
}
/** Mirror the server's limits. */
export const MAX_NOTICE_TITLE_LENGTH = 100;
export const MAX_NOTICE_BODY_LENGTH = 1000;

export interface DesignContent {
  // Markdown: bold, italic, links, and lists.
  intro: string;
  introAlign: DesignTextAlign;
  footerNote: string;
  footerAlign: DesignTextAlign;
  ctas: DesignCta[];
  ctaPlacement: DesignCtaPlacement;
  // "Watch on Plex"-style buttons for linked sources with a public URL.
  /** `icons`: each app's icon on its button (#403). */
  sourceButtons: { enabled: boolean; placement: DesignSourceButtonPlacement; icons: boolean };
  notice: DesignNotice;
}

// Section names and date order (#390). Mirrors apps/server/src/render/wording.ts.
export type DesignDateOrder = "monthFirst" | "dayFirst";
export type DesignSectionNameKey = "movie" | "tv" | "book" | "audiobook" | "game" | "music" | "podcast";
/** Blank keeps the default. TV and Podcasts have no "for one": they're counted in episodes. */
export interface DesignSectionName {
  plural: string;
  singular: string;
}
export interface DesignWording {
  dateOrder: DesignDateOrder;
  sectionNames: Record<DesignSectionNameKey, DesignSectionName>;
}

/** Mirrors the server's limit on a section name. */
export const MAX_SECTION_NAME_LENGTH = 40;

/** Each section's default name, and what one of it is called (null for TV and Podcasts). */
export const DEFAULT_SECTION_NAMES: { key: DesignSectionNameKey; plural: string; singular: string | null }[] = [
  { key: "movie", plural: "Movies", singular: "Movie" },
  { key: "tv", plural: "TV", singular: null },
  { key: "book", plural: "Books", singular: "Book" },
  { key: "audiobook", plural: "Audiobooks", singular: "Audiobook" },
  { key: "game", plural: "Games", singular: "Game" },
  // The section is Music; what it counts is albums.
  { key: "music", plural: "Music", singular: "Album" },
  // Counted as podcast episodes (#511).
  { key: "podcast", plural: "Podcasts", singular: null },
];

const BLANK_NAME: DesignSectionName = { plural: "", singular: "" };

export interface DesignSettings {
  font: string;
  colors: {
    accent: string;
    background: string;
    text: string;
    muted: string;
    // Advanced: null follows the accent.
    labelText: string | null;
    labelBackground: string | null;
    buttonBackground: string | null;
    buttonText: string | null;
    link: string | null;
    /** The count bubbles (#518): null follows Secondary text and the page tint. */
    countText: string | null;
    countBackground: string | null;
  };
  buttons: DesignButtons;
  logo: DesignLogo;
  showLookbackLine: boolean;
  topEdge: DesignTopEdge;
  /** The top edge's colours (#497): null keeps the default. Solid uses `first`. */
  topEdgeColors: { first: string | null; second: string | null };
  /** About 30, 60 or 100 words of each summary (#359). */
  summaryLength: DesignSummaryLength;
  layout: DesignLayout;
  show: { poster: boolean; badge: boolean; subtitle: boolean; details: boolean; overview: boolean; dates: boolean };
  sections: {
    groupByType: boolean;
    groupEpisodes: boolean;
    order: DesignKind[];
    limit: number | null;
    empty: DesignEmptySection;
    /** "+ 76 more books" under a section the limit cut short (#362). */
    showMore: boolean;
    mostWatched: { enabled: boolean; count: number };
  };
  content: DesignContent;
  wording: DesignWording;
  customCss: string;
}

export const DEFAULT_DESIGN_SETTINGS: DesignSettings = {
  font: "ubuntu",
  colors: {
    accent: "#c31d4c",
    background: "#ffffff",
    text: "#241521",
    muted: "#7c5a68",
    labelText: null,
    labelBackground: null,
    buttonBackground: null,
    buttonText: null,
    link: null,
    countText: null,
    countBackground: null,
  },
  buttons: { shape: "rounded", style: "filled", sourceStyle: "outline", size: "regular" },
  logo: {
    source: "none",
    imageId: null,
    darkImageId: null,
    url: null,
    darkUrl: null,
    urlMode: "embed",
    link: null,
    placement: "above",
    align: "left",
    maxWidth: 180,
    alt: "",
  },
  showLookbackLine: true,
  topEdge: "solid",
  topEdgeColors: { first: null, second: null },
  summaryLength: "short",
  layout: "cards",
  show: { poster: true, badge: true, subtitle: true, details: true, overview: true, dates: true },
  sections: {
    groupByType: true,
    groupEpisodes: true,
    order: ["movie", "tv_episode", "tv_season", "book", "audiobook", "game", "album", "podcast_episode"],
    limit: null,
    empty: "message",
    showMore: true,
    mostWatched: { enabled: false, count: 5 },
  },
  content: {
    intro: "",
    introAlign: "left",
    footerNote: "",
    footerAlign: "left",
    ctas: [],
    ctaPlacement: "afterIntro",
    sourceButtons: { enabled: true, placement: "end", icons: false },
    notice: { type: "info", title: "", body: "", placement: "afterIntro" },
  },
  wording: {
    dateOrder: "monthFirst",
    sectionNames: {
      movie: BLANK_NAME,
      tv: BLANK_NAME,
      book: BLANK_NAME,
      audiobook: BLANK_NAME,
      game: BLANK_NAME,
      music: BLANK_NAME,
      podcast: BLANK_NAME,
    },
  },
  customCss: "",
};

// A saved design from an older version may lack newer options; fill them
// from the defaults so the editor always has a complete shape.
export function withDesignDefaults(settings: Partial<DesignSettings> | null | undefined): DesignSettings {
  const value = settings ?? {};
  return {
    ...DEFAULT_DESIGN_SETTINGS,
    ...value,
    colors: { ...DEFAULT_DESIGN_SETTINGS.colors, ...value.colors },
    buttons: { ...DEFAULT_DESIGN_SETTINGS.buttons, ...value.buttons },
    logo: { ...DEFAULT_DESIGN_SETTINGS.logo, ...value.logo },
    show: { ...DEFAULT_DESIGN_SETTINGS.show, ...value.show },
    topEdgeColors: { ...DEFAULT_DESIGN_SETTINGS.topEdgeColors, ...value.topEdgeColors },
    sections: {
      ...DEFAULT_DESIGN_SETTINGS.sections,
      ...value.sections,
      mostWatched: { ...DEFAULT_DESIGN_SETTINGS.sections.mostWatched, ...value.sections?.mostWatched },
    },
    content: {
      ...DEFAULT_DESIGN_SETTINGS.content,
      ...value.content,
      sourceButtons: { ...DEFAULT_DESIGN_SETTINGS.content.sourceButtons, ...value.content?.sourceButtons },
      notice: { ...DEFAULT_DESIGN_SETTINGS.content.notice, ...value.content?.notice },
    },
    wording: {
      ...DEFAULT_DESIGN_SETTINGS.wording,
      ...value.wording,
      sectionNames: Object.fromEntries(
        DEFAULT_SECTION_NAMES.map(({ key }) => [key, { ...BLANK_NAME, ...value.wording?.sectionNames?.[key] }]),
      ) as DesignWording["sectionNames"],
    },
  };
}

export function isHttpUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return url.protocol === "http:" || url.protocol === "https:";
  } catch {
    return false;
  }
}

// What's wrong with a button's icon, if anything: an image address must
// be a full http(s) one.
export function ctaIconProblem(icon: string | null | undefined): string | null {
  if (icon === null || icon === undefined || isBuiltInButtonIcon(icon) || isHttpUrl(icon)) return null;
  return "Add the icon's image address, starting with https://, or pick another icon.";
}

// A button is saved only with a label, a full http(s) link and a usable
// icon (or none); the server rejects anything else.
export function isCompleteCta(cta: DesignCta): boolean {
  return Boolean(cta.label.trim()) && isHttpUrl(cta.url) && ctaIconProblem(cta.icon) === null;
}

// The buttons a preview can show: those with a label and a link, less any
// icon that isn't ready yet.
export function previewableCtas(ctas: DesignCta[]): DesignCta[] {
  return ctas
    .filter((cta) => Boolean(cta.label.trim()) && isHttpUrl(cta.url))
    .map((cta) => (ctaIconProblem(cta.icon) ? { ...cta, icon: null } : cta));
}

// What's wrong with the logo options, if anything, as the server would
// see it: each URL must be a full http(s) address. Holds back Save.
export function logoProblem(logo: DesignLogo): string | null {
  const bad = (value: string | null) => value !== null && !isHttpUrl(value);
  if (logo.source === "url" && !logo.url) return "Add the logo's image URL, or choose No logo.";
  if (logo.source === "upload" && !logo.imageId) return "Upload a logo image, or choose No logo.";
  if (bad(logo.url) || bad(logo.darkUrl)) return "Image URLs need to start with http:// or https://.";
  if (bad(logo.link)) return "The logo's link needs to start with http:// or https://.";
  return null;
}

// The sections of a grouped newsletter, as the server renders them
// (apps/server/src/render/design.ts SECTIONS): TV episodes and seasons
// share one "TV" section.
export interface DesignSection {
  label: string;
  /** Its name in the design's wording. */
  nameKey: DesignSectionNameKey;
  kinds: DesignKind[];
}
export const DESIGN_SECTIONS: DesignSection[] = [
  { label: "Movies", nameKey: "movie", kinds: ["movie"] },
  { label: "TV", nameKey: "tv", kinds: ["tv_episode", "tv_season"] },
  { label: "Books", nameKey: "book", kinds: ["book"] },
  { label: "Audiobooks", nameKey: "audiobook", kinds: ["audiobook"] },
  { label: "Games", nameKey: "game", kinds: ["game"] },
  { label: "Music", nameKey: "music", kinds: ["album"] },
  { label: "Podcasts", nameKey: "podcast", kinds: ["podcast_episode"] },
];

// Sections in the design's order: each sits where its first kind is.
export function orderedSections(order: DesignKind[]): DesignSection[] {
  const rank = (kinds: DesignKind[]) =>
    Math.min(...kinds.map((kind) => (order.includes(kind) ? order.indexOf(kind) : order.length)));
  return [...DESIGN_SECTIONS].sort((a, b) => rank(a.kinds) - rank(b.kinds));
}

// Moves one section up or down, returning the new kind order.
export function moveSection(order: DesignKind[], index: number, direction: -1 | 1): DesignKind[] {
  const sections = orderedSections(order);
  const target = index + direction;
  if (target < 0 || target >= sections.length) return order;
  [sections[index], sections[target]] = [sections[target]!, sections[index]!];
  return sections.flatMap((section) => section.kinds);
}
