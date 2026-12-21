import type { NewItem } from "@latestarr/adapter-core";
import type { CtaContext } from "../pipeline/button-icons.js";
import { buildDesignMjml, DESIGN_KINDS, type DesignSettings, designContentVariables, expandDarkModeMarker } from "./design.js";
import { type LogoContext, renderMjmlTemplate } from "./mjml-template.js";
import { buildSourceButtons, type SourceButton, type SourceButtonInput } from "./source-buttons.js";

// Made-up content for previewing a design that isn't attached to a
// newsletter yet. Posters are small inline SVGs so the preview needs no
// network access.
// Album covers are square; everything else is a 2:3 poster.
function posterDataUri(fill: string, label: string, square = false): string {
  const height = square ? 176 : 264;
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" width="176" height="${height}" viewBox="0 0 176 ${height}">` +
    `<rect width="176" height="${height}" rx="12" fill="${fill}"/>` +
    `<text x="88" y="${height / 2 + 8}" font-family="Arial, sans-serif" font-size="20" fill="#ffffff" text-anchor="middle">${label}</text>` +
    `</svg>`;
  return `data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}`;
}

const DAY = 24 * 60 * 60 * 1000;

function sampleItems(now: Date): NewItem[] {
  return [
    {
      id: "sample-1",
      externalId: "sample-1",
      kind: "movie",
      title: "The Quiet Harbour",
      overview: "A lighthouse keeper finds a message that changes everything she knows about the town.",
      posterUrl: posterDataUri("#3b5b7a", "Movie"),
      runtimeMinutes: 112,
      rating: { source: "sample", value: 7.8, scale: 10 },
      releaseDate: new Date(now.getTime() - 200 * DAY),
      addedAt: new Date(now.getTime() - 1 * DAY),
    },
    {
      id: "sample-2",
      externalId: "sample-2",
      kind: "tv_episode",
      title: "Night Shift",
      subtitle: "S02E05 · The Long Way Home",
      overview: "The crew takes an unexpected detour.",
      posterUrl: posterDataUri("#5b3b7a", "TV"),
      runtimeMinutes: 44,
      addedAt: new Date(now.getTime() - 2 * DAY),
    },
    // A second episode of the same show, so the preview shows how several
    // new episodes are grouped.
    {
      id: "sample-2b",
      externalId: "sample-2b",
      kind: "tv_episode",
      title: "Night Shift",
      subtitle: "S02E06 · Lights Out",
      overview: "A blackout keeps everyone on the ward.",
      posterUrl: posterDataUri("#5b3b7a", "TV"),
      runtimeMinutes: 42,
      addedAt: new Date(now.getTime() - 2 * DAY),
    },
    {
      id: "sample-3",
      externalId: "sample-3",
      kind: "book",
      title: "Gardens of the North",
      subtitle: "A. Lindqvist",
      contentLabel: "Ebook",
      // Long enough that each summary length (#359) shows a different amount.
      overview:
        "When her grandmother leaves her a crumbling house on a northern island, Ingrid expects to sell it by spring. " +
        "Instead she finds a walled garden gone wild, a box of letters written in a language she can barely read, and " +
        "neighbours who remember a version of her family she has never heard. As the light returns and the garden wakes, " +
        "she pieces together why her grandmother left the island at nineteen and never spoke of it again, and has to " +
        "decide whether the life she planned is still the one she wants. A quiet, generous novel about inheritance, " +
        "late beginnings and the patience it takes to make something grow.",
      posterUrl: posterDataUri("#3b7a5b", "Book"),
      pageCount: 288,
      addedAt: new Date(now.getTime() - 3 * DAY),
    },
    // A second book, so a limit of one shows "+ 1 more book" (#362).
    {
      id: "sample-3b",
      externalId: "sample-3b",
      kind: "book",
      title: "The Salt Road",
      subtitle: "M. Okafor",
      contentLabel: "Ebook",
      posterUrl: posterDataUri("#2f6b55", "Book"),
      pageCount: 340,
      addedAt: new Date(now.getTime() - 3 * DAY),
    },
    {
      id: "sample-4",
      externalId: "sample-4",
      kind: "game",
      title: "Pixel Tides",
      platform: "SNES",
      posterUrl: posterDataUri("#7a5b3b", "Game"),
      addedAt: new Date(now.getTime() - 4 * DAY),
    },
    // Music is albums, with the artist underneath (#354).
    {
      id: "sample-5",
      externalId: "sample-5",
      kind: "album",
      title: "Low Tide Radio",
      subtitle: "The Harbour Lights",
      posterUrl: posterDataUri("#7a3b5b", "Album", true),
      trackCount: 12,
      releaseDate: new Date(now.getTime() - 30 * DAY),
      addedAt: new Date(now.getTime() - 4 * DAY),
    },
    {
      id: "sample-5b",
      externalId: "sample-5b",
      kind: "album",
      title: "Paper Satellites",
      subtitle: "Mira Vance",
      posterUrl: posterDataUri("#5b2f6b", "Album", true),
      trackCount: 9,
      addedAt: new Date(now.getTime() - 5 * DAY),
    },
    // Two new episodes of one podcast, which a design folds into a row (#511).
    {
      id: "sample-6",
      externalId: "sample-6",
      kind: "podcast_episode",
      title: "Field Notes",
      subtitle: "Ep. 42 · The Night Ferry",
      overview: "A late crossing, and the people who work it.",
      posterUrl: posterDataUri("#3b6b7a", "Podcast", true),
      durationSeconds: 2_940,
      addedAt: new Date(now.getTime() - 5 * DAY),
    },
    {
      id: "sample-6b",
      externalId: "sample-6b",
      kind: "podcast_episode",
      title: "Field Notes",
      subtitle: "Ep. 41 · Lighthouse Keepers",
      overview: "Three keepers on the job that outlived its lamps.",
      posterUrl: posterDataUri("#3b6b7a", "Podcast", true),
      durationSeconds: 3_300,
      addedAt: new Date(now.getTime() - 6 * DAY),
    },
  ];
}

// With no sources connected yet, neutral labels rather than a guess at
// which apps someone uses.
const NEUTRAL_SOURCE_BUTTONS: SourceButton[] = [
  { label: "Watch now", url: "https://example.com/watch", kinds: ["movie", "tv_episode", "tv_season"] },
  { label: "Read now", url: "https://example.com/read", kinds: ["book"] },
  { label: "Listen now", url: "https://example.com/listen", kinds: ["audiobook", "album", "podcast_episode"] },
  { label: "Play now", url: "https://example.com/play", kinds: ["game"] },
];

// The buttons the connected sources would add, so the sample says "Read on
// BookOrbit" for someone using BookOrbit, not a fixed "Read on BookLore"
// (#291). A source with no public URL gets a stand-in one: a real send
// leaves it out, but the sample shows where its button would go.
export function sampleSourceButtons(sources: SourceButtonInput[]): SourceButton[] {
  if (sources.length === 0) return NEUTRAL_SOURCE_BUTTONS;
  return buildSourceButtons(
    sources.map((source, index) => ({
      ...source,
      publicUrl: source.publicUrl?.trim() || `https://example.com/source-${index + 1}`,
    })),
  );
}

// Renders a design with sample items: its options, or `mjml` (a code-mode
// design) with the design's text and buttons. `sources` are the connected
// sources, for the buttons that link to them, and `logo` the design's
// logo as pipeline/design-logo.ts resolves it.
export async function renderDesignSample(
  settings: DesignSettings,
  mjml?: string,
  sources: SourceButtonInput[] = [],
  logo?: LogoContext,
  // The buttons with their icons (#403), as pipeline/button-icons.ts
  // resolves them from the design and sampleSourceButtons(sources).
  buttons?: { ctas: CtaContext[]; sourceButtons: SourceButton[] },
): Promise<string> {
  const now = new Date();
  const items = sampleItems(now);
  return renderMjmlTemplate(mjml ? expandDarkModeMarker(mjml, settings) : buildDesignMjml(settings), {
    newsletterName: "Sample newsletter",
    items,
    popularItems: items.slice(0, 2),
    fallbackItems: items,
    // Every content type counts as "linked", so the preview also shows how
    // empty sections look (there's no sample audiobook, for example).
    sourceLinksByContentType: Object.fromEntries(DESIGN_KINDS.map((kind) => [kind, "https://example.com/library"])),
    publicLinksByContentType: Object.fromEntries(DESIGN_KINDS.map((kind) => [kind, "https://example.com/library"])),
    sourceButtons: buttons?.sourceButtons ?? sampleSourceButtons(sources),
    generatedAt: now,
    lookbackDays: 7,
    logo,
    // Every real email has one (#383); the sample's goes nowhere.
    unsubscribeUrl: "https://example.com/unsubscribe",
    ...designContentVariables(settings),
    ...(buttons && { ctas: buttons.ctas }),
  });
}
