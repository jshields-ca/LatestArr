// Colour maths for the design editor: the colours a design's advanced
// options fall back to (mirroring paletteFor in apps/server/src/render/
// design.ts), and a WCAG contrast check for readable text.

import type { DesignSettings } from "@/lib/design";

function channels(hex: string): [number, number, number] {
  return [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as [number, number, number];
}

/** `a` moved `amount` (0 to 1) of the way towards `b`. */
export function mix(a: string, b: string, amount: number): string {
  const [ca, cb] = [channels(a), channels(b)];
  return `#${ca.map((value, i) => Math.round(value * (1 - amount) + cb[i]! * amount).toString(16).padStart(2, "0")).join("")}`;
}

function luminance(hex: string): number {
  const [r, g, b] = channels(hex).map((value) => {
    const c = value / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** The WCAG contrast ratio of two colours, from 1 (none) to 21. */
export function contrastRatio(a: string, b: string): number {
  const [lighter, darker] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (lighter + 0.05) / (darker + 0.05);
}

// Matches the server's isDarkDesign (render/design.ts), which uses this
// simple weighting rather than contrast luminance: a dark background is
// left as it is in dark mode, so the preview looks the same either way.
export function isDarkBackground(hex: string): boolean {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b <= 0.5;
}

/** "#181818", "181818" or "#181" as "#181818"; null when it isn't a colour. */
export function parseHexColour(text: string): string | null {
  const match = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(text.trim());
  if (!match) return null;
  const digits = match[1]!.toLowerCase();
  return `#${digits.length === 3 ? [...digits].map((d) => d + d).join("") : digits}`;
}

/** WCAG AA for normal-size text. */
export const MIN_CONTRAST = 4.5;

const DEFAULT_ACCENT = "#c31d4c";
const DEFAULT_BACKGROUND = "#ffffff";
const DEFAULT_ACCENT_TINT = "#fbe4ea";

export type AdvancedColour =
  | "labelText"
  | "labelBackground"
  | "buttonBackground"
  | "buttonText"
  | "link"
  | "countText"
  | "countBackground";

/**
 * What each advanced colour is when it isn't set: most follow the accent;
 * the count bubbles (#518) follow Secondary text on the page tint.
 */
export function effectiveColour(colors: DesignSettings["colors"], key: AdvancedColour): string {
  const own = colors[key];
  if (own) return own.toLowerCase();
  const accent = colors.accent.toLowerCase();
  const background = colors.background.toLowerCase();
  switch (key) {
    case "labelBackground":
      return accent === DEFAULT_ACCENT && background === DEFAULT_BACKGROUND
        ? DEFAULT_ACCENT_TINT
        : mix(accent, background, 0.85);
    case "buttonText":
      return "#ffffff";
    case "countText":
      return colors.muted.toLowerCase();
    case "countBackground":
      return mix(background, accent, 0.045);
    default:
      return accent;
  }
}

/** The part of the design a hard-to-read pair is in, as the editor lists them. */
export type ContrastPart = "colours" | "items" | "title" | "buttons";

export interface ContrastWarning {
  label: string;
  ratio: number;
  part: ContrastPart;
}

/** Colour pairs in the design whose text would be hard to read. */
export function contrastWarnings(settings: DesignSettings): ContrastWarning[] {
  const { colors } = settings;
  const pairs: [string, string, string, ContrastPart?][] = [
    ["Text on the background", colors.text, colors.background],
    ["Secondary text on the background", colors.muted, colors.background],
    ["Label text on the label background", effectiveColour(colors, "labelText"), effectiveColour(colors, "labelBackground"), "items"],
    ["Links on the background", effectiveColour(colors, "link"), colors.background],
  ];
  // The count bubbles (#518) only once the design gives them a colour, so
  // a design that has never touched them gets no new warning.
  if (colors.countText || colors.countBackground) {
    pairs.push(["Count text on the count background", effectiveColour(colors, "countText"), effectiveColour(colors, "countBackground"), "title"]);
  }
  const styles = [settings.buttons.style, settings.buttons.sourceStyle];
  if (styles.includes("filled")) {
    pairs.push(["Button text on the button colour", effectiveColour(colors, "buttonText"), effectiveColour(colors, "buttonBackground"), "buttons"]);
  }
  if (styles.includes("outline")) {
    pairs.push(["Outlined buttons on the background", effectiveColour(colors, "buttonBackground"), colors.background, "buttons"]);
  }
  return pairs
    .map(([label, fg, bg, part = "colours"]) => ({ label, ratio: contrastRatio(fg, bg), part }))
    .filter((pair) => pair.ratio < MIN_CONTRAST);
}

// The top edge's default colours (#497), mirroring topEdgeFor in the
// server's render/design.ts: the accent, then airmail blue, or rose when
// the first dash is a blue that airmail blue wouldn't stand apart from.
export const AIRMAIL_BLUE = "#2f5fb8";
export const AIRMAIL_ROSE = "#c31d4c";

export function isBlue(hex: string): boolean {
  const [r, g, b] = channels(hex).map((value) => value / 255) as [number, number, number];
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  if (max - min < 0.15 || max !== b) return false;
  const hue = 60 * (4 + (r - g) / (max - min));
  return hue >= 190 && hue <= 250;
}

/** The colours the top edge is drawn in: the design's own, or the defaults. */
export function topEdgeColours(settings: Pick<DesignSettings, "colors" | "topEdgeColors">): { first: string; second: string } {
  const first = settings.topEdgeColors.first?.toLowerCase() ?? settings.colors.accent.toLowerCase();
  const second = settings.topEdgeColors.second?.toLowerCase() ?? (isBlue(first) ? AIRMAIL_ROSE : AIRMAIL_BLUE);
  return { first, second };
}

/** Hue (0–360), saturation and brightness (0–1): the picker's own terms. */
export interface Hsv {
  h: number;
  s: number;
  v: number;
}

export function hexToHsv(hex: string): Hsv {
  const [r, g, b] = channels(hex).map((value) => value / 255) as [number, number, number];
  const max = Math.max(r, g, b);
  const delta = max - Math.min(r, g, b);
  let h = 0;
  if (delta > 0) {
    if (max === r) h = ((g - b) / delta) % 6;
    else if (max === g) h = (b - r) / delta + 2;
    else h = (r - g) / delta + 4;
  }
  return { h: (h * 60 + 360) % 360, s: max === 0 ? 0 : delta / max, v: max };
}

export function hsvToHex({ h, s, v }: Hsv): string {
  const chroma = v * s;
  const x = chroma * (1 - Math.abs(((h / 60) % 2) - 1));
  const sector = Math.floor(((h % 360) + 360) % 360 / 60);
  const [r, g, b] = (
    [
      [chroma, x, 0],
      [x, chroma, 0],
      [0, chroma, x],
      [0, x, chroma],
      [x, 0, chroma],
      [chroma, 0, x],
    ] as const
  )[sector]!;
  const m = v - chroma;
  return `#${[r, g, b].map((value) => Math.round((value + m) * 255).toString(16).padStart(2, "0")).join("")}`;
}
