import type { NewItem } from "@latestarr/adapter-core";
import Handlebars from "handlebars";
import { formatDate, formatMediumDate, formatPeriod, formatShortDate } from "./dates.js";
import { DEFAULT_WORDING, type Wording } from "./wording.js";
import { renderNote } from "./notes.js";
import { summaryText } from "./plain-text.js";
import mjml2html from "mjml";
import { MAX_SHOWN_ITEMS } from "./design.js";
import type { SourceButton } from "./source-buttons.js";

// Every design renders through here: MJML containing Handlebars tokens
// (e.g. {{#each items}}), whether generated from a design's options
// (design.ts) or written by hand in a code design. {{title}}/etc. use
// Handlebars' default {{}} escaping, not {{{}}}, so item text from a
// source can't inject markup into the compiled HTML.

interface RenderableItem {
  kind: string;
  title: string;
  subtitle?: string;
  overview?: string;
  addedAtFormatted: string;
  releaseDateFormatted?: string;
  /** The same dates shorter, for the cards layout's date line, so it fits
   * a phone on one line (#499): "Dec 20" and "Jun 4, 2026". */
  addedAtShort: string;
  releaseDateShort?: string;
  posterUrl?: string;
  /** A short badge for the item. Adapter-set NewItem.contentLabel (e.g.
   * "Ebook" vs "Comic", or "Audiobook" vs "Podcast") takes priority when
   * present; otherwise this falls back to a label for item.kind itself
   * (see KIND_LABELS below), so every item gets some badge — Movie, TV
   * Episode, TV Season, Game, Book, Audiobook, Album, or Podcast Episode.
   * Always set. */
  contentLabel: string;
  genres?: string;
  rating?: string;
  runtimeFormatted?: string;
  pageCount?: number;
  durationFormatted?: string;
  /** An album's tracks. */
  trackCount?: number;
  platform?: string;
  /** Runtime, pages, tracks, length, or platform, then rating, joined with " · ";
   * absent when the item has none of them. */
  detailsLine?: string;
  /** The overview cut to about two lines, at a word, with an ellipsis. */
  overviewShort?: string;
  /** About four lines, and about six (#359). */
  overviewMedium?: string;
  overviewLong?: string;
  /** Set on a row standing in for several new episodes of one series
   * (mediaList's groupEpisodes): each episode's subtitle and link, up to
   * MAX_LISTED_EPISODES of them. */
  episodes?: { subtitle?: string; externalUrl?: string }[];
  /** How many episodes a grouped row stands for, and how many of those
   * aren't listed in `episodes`. */
  episodeCount?: number;
  moreEpisodes?: number;
  externalUrl?: string;
  /** An episode's season and series links; see NewItem. */
  seasonUrl?: string;
  seriesUrl?: string;
  /** Set only on an item substituted in by a Media List block's
   * emptyFallback="random" — lets a template's card markup mark it as a
   * suggestion rather than something newly added. */
  isFallback?: boolean;
}

/** A design's logo (#302), as pipeline/design-logo.ts resolves it. */
export interface LogoContext {
  /** An http(s) URL, a cid: reference, or (in a preview) a data: URI. */
  src: string;
  /** Shown instead in dark mode, where the email client supports it. */
  darkSrc?: string;
  /** Widths it's shown at, in px. */
  width: number;
  darkWidth?: number;
  /** Clicking the logo opens this (http or https). */
  href?: string;
  /** Defaults to the newsletter's name. */
  alt?: string;
}

export interface MjmlRenderContext {
  newsletterName: string;
  /** The design's logo. Bound as {{logo}}: the image (linked, if it has a
   * link), or nothing when there's no logo. */
  logo?: LogoContext;
  /** The "latest added" pool, used by a Media List block with sort="added". */
  items: NewItem[];
  /** The "most watched" pool, used by a Media List block with sort="mostWatched".
   * Empty when no linked source supports fetchPopularItems. */
  popularItems?: NewItem[];
  /** An all-time (not lookback-window-limited) pool a Media List block with
   * emptyFallback="random" samples from when its normal pool comes up
   * empty for the period — e.g. "no games added this week, here are 5 to
   * try". Only fetched by the caller when a compiled template actually
   * has such a block, so a newsletter that doesn't use it never pays for
   * the extra source calls. */
  fallbackItems?: NewItem[];
  /** Each content kind's linked source base URL, for a Media List block's
   * emptyFallback="link" — "browse the library yourself" when there's
   * nothing new to show. Keyed by NewItem["kind"]; a kind served by more
   * than one linked source resolves to whichever was resolved first. */
  sourceLinksByContentType?: Record<string, string>;
  /** Like sourceLinksByContentType, but only sources with a Public URL:
   * where "+ 12 more books" links (#362). A source's own address is often
   * one recipients can't reach, so it's never used there. */
  publicLinksByContentType?: Record<string, string>;
  generatedAt: Date;
  /** The newsletter's timezone, for the send date and the date range
   * (the subject uses the same, see subject.ts). The server's otherwise. */
  timeZone?: string;
  /** The newsletter's configured lookback-window length, for the default
   * template's "Here's what's new in the last N days" intro line
   * (design.ts). Bound as {{lookbackDays}} for code designs too. */
  lookbackDays?: number;
  /** A short note (Markdown, see notes.ts) near the top, above the item
   * list. Bound as {{introText}} for any template that references it. */
  introText?: string;
  /** A short note (Markdown) near the bottom, above the "Sent by
   * LatestArr" line. Bound as {{footerNote}}. */
  footerNote?: string;
  /** Colour for links in those notes: the design's accent. */
  noteLinkColor?: string;
  /** A design's notice (#402), bound as {{notice.title}} (escaped),
   * {{notice.body}} (Markdown, like the intro) and {{notice.type}}: info,
   * warning or alert. Absent when the design has none. */
  notice?: { type: string; title: string; body: string };
  /** Colour for links in the notice: the design's, or the notice type's
   * when the design's can't be read on the notice's tint. */
  noticeLinkColor?: string;
  /** The design's section names and date order (#390). Section names are
   * bound as {{sectionNames.movie.heading}} and {{sectionNames.movie.browse}}. */
  wording?: Wording;
  /** Where a recipient unsubscribes (#383), with a placeholder for their
   * token that each copy fills in. Bound as {{unsubscribeUrl}}; absent when
   * WEB_ORIGIN isn't set. */
  unsubscribeUrl?: string;
  /** No link, but a reply reaches someone: the footer says to reply. */
  unsubscribeByReply?: boolean;
  /** Up to a handful of {label, url} call-to-action buttons the default
   * template renders as a row of buttons. Bound as {{#each ctas}} for any
   * template that references it. A button with an icon (#403) has
   * `icon` ({src, width}), shown 16px tall before its label. */
  ctas?: { label: string; url: string; icon?: { src: string; width: number } }[];
  /** "Watch on Plex"-style buttons, one per linked source with a public
   * URL (source-buttons.ts). Bound as {{#each sourceButtons}}, or
   * {{#sourceButtonsFor contentType="movie"}} for one section's. Each
   * has `icon` too when the design shows app icons (#403). */
  sourceButtons?: (SourceButton & { icon?: { src: string; width: number } })[];
}

// Shared by runtimeMinutes (movies/TV) and durationSeconds (audiobooks,
// converted to minutes first) so both land on the same "1h 45m" / "45m" shape.
function formatMinutes(totalMinutes: number): string {
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  if (hours === 0) return `${minutes}m`;
  if (minutes === 0) return `${hours}h`;
  return `${hours}h ${minutes}m`;
}

function formatRating(rating: NewItem["rating"]): string | undefined {
  if (!rating) return undefined;
  return `${rating.value}/${rating.scale}`;
}

// A display label for every MediaKind, used as the badge shown when an
// item has no adapter-set contentLabel (Plex/Tautulli/RomM movies, TV
// episodes/seasons and games never set one — only BookLore-family and
// Audiobookshelf do, to distinguish Ebook/Comic/Audiobook/Podcast within
// their shared "book"/"audiobook" kinds). Keeping this map here, and
// resolving it into contentLabel once in toRenderable below, means badge
// markup only ever has to read {{contentLabel}}: it never needs its own
// copy of this map or to know about `kind` at all.
// The labels themselves are in wording.ts, since a design can rename them (#390).
function resolveContentLabel(item: NewItem, labels: Wording["kindLabels"]): string {
  return item.contentLabel ?? labels[item.kind];
}

// isFallback is never set here — the mediaList helper below is the only
// place that flags an item as a fallback suggestion, by spreading it onto
// an already-mapped RenderableItem once it's decided to use it that way.
function detailsLineOf(item: RenderableItem): string | undefined {
  const size =
    item.runtimeFormatted ??
    (item.pageCount ? `${item.pageCount} pages` : undefined) ??
    (item.trackCount ? `${item.trackCount} ${item.trackCount === 1 ? "track" : "tracks"}` : undefined) ??
    item.durationFormatted;
  const parts = [size, item.platform, item.rating].filter((part): part is string => Boolean(part));
  return parts.length > 0 ? parts.join(" · ") : undefined;
}

// Characters, cut back to a whole word: about 30, 60 and 100 words (#359).
const OVERVIEW_LENGTHS = { short: 180, medium: 360, long: 600 } as const;

// Email clients don't support line-clamp, so "about two lines" is a
// character count, cut back to the last whole word.
function shorten(text: string | undefined, length: number): string | undefined {
  if (!text || text.length <= length) return text;
  const cut = text.slice(0, length);
  const lastSpace = cut.lastIndexOf(" ");
  return `${(lastSpace > length / 2 ? cut.slice(0, lastSpace) : cut).replace(/[\s,.;:–-]+$/, "")}…`;
}

function toRenderable(item: NewItem, wording: Wording = DEFAULT_WORDING): RenderableItem {
  const { dateOrder } = wording;
  const renderable: RenderableItem = {
    kind: item.kind,
    title: item.title,
    subtitle: item.subtitle,
    // Plain words, whichever source it came from (#461).
    overview: summaryText(item.overview),
    addedAtFormatted: formatDate(item.addedAt, undefined, dateOrder),
    releaseDateFormatted: item.releaseDate ? formatDate(item.releaseDate, undefined, dateOrder) : undefined,
    addedAtShort: formatShortDate(item.addedAt, undefined, dateOrder),
    releaseDateShort: item.releaseDate ? formatMediumDate(item.releaseDate, undefined, dateOrder) : undefined,
    // By the time this runs, a real send has already replaced this with a
    // `cid:...` reference (or dropped it) in apps/server/src/pipeline
    // /embed-images.ts — never a source's own (often credential-bearing)
    // URL. mjml-template.test.ts exercises this field directly with a
    // plain URL, which is fine for testing the template mechanics in
    // isolation.
    posterUrl: item.posterUrl,
    contentLabel: resolveContentLabel(item, wording.kindLabels),
    genres: item.genres?.length ? item.genres.join(", ") : undefined,
    rating: formatRating(item.rating),
    runtimeFormatted: item.runtimeMinutes ? formatMinutes(item.runtimeMinutes) : undefined,
    pageCount: item.pageCount,
    trackCount: item.trackCount,
    durationFormatted: item.durationSeconds
      ? formatMinutes(Math.round(item.durationSeconds / 60))
      : undefined,
    platform: item.platform,
    externalUrl: item.externalUrl,
    seasonUrl: item.seasonUrl,
    seriesUrl: item.seriesUrl,
  };
  return {
    ...renderable,
    detailsLine: detailsLineOf(renderable),
    overviewShort: shorten(renderable.overview, OVERVIEW_LENGTHS.short),
    overviewMedium: shorten(renderable.overview, OVERVIEW_LENGTHS.medium),
    overviewLong: shorten(renderable.overview, OVERVIEW_LENGTHS.long),
  };
}

// Fisher-Yates, used by the mediaList helper's order="random" variant and
// by its emptyFallback="random" substitute pool — a fresh shuffle on every
// render, not a stable/seeded one, since "random" here means "surprise me
// this send," not a reproducible order.
function shuffled<T>(items: T[]): T[] {
  const result = items.slice();
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [result[i], result[j]] = [result[j] as T, result[i] as T];
  }
  return result;
}

// The accent color of LatestArr's own Bloom palette (hsl(343 74% 44%)),
// matching the Default design; its only use is the emptyFallback="link"
// plain-link markup below.
const ACCENT_COLOR = "#c31d4c";

// Shared by the mediaList and ifAnyItems helpers below: which pool a given
// sort reads from, and whether an item matches a (possibly absent, meaning
// "no filter") contentType hash argument. Split out so ifAnyItems can ask
// "would mediaList render anything for this contentType/sort" without
// duplicating mediaList's own pool-selection/filter logic.
function selectPool(
  context: { items?: RenderableItem[]; popularItems?: RenderableItem[] },
  sort: string | undefined,
): RenderableItem[] {
  return sort === "mostWatched" ? (context.popularItems ?? []) : (context.items ?? []);
}

// contentType may name several kinds, comma-separated (e.g. a "TV"
// section showing "tv_episode,tv_season").
function matchesContentType(item: RenderableItem, contentType: string | undefined): boolean {
  return !contentType || contentType.split(",").includes(item.kind);
}

const MAX_LISTED_EPISODES = 5;

// The Plex, Jellyfin and Tautulli adapters write an episode's subtitle as
// "S01E04 - Title". Episodes arrive newest first, and ones added together
// in no particular order, so a row could read E04, E01, E02, E03.
// Subtitles without a number keep their place after the numbered ones.
const EPISODE_NUMBER = /^S(\d+)E(\d+)/;

// Two servers that aren't merged (Plex and Jellyfin reading the same
// files, #392) both list a new episode, which a folded row would show
// twice ("S01E01, S01E01"). The first copy is kept.
function withoutRepeats(series: RenderableItem[]): RenderableItem[] {
  const seen = new Set<string>();
  return series.filter((episode) => {
    if (!episode.subtitle) return true;
    if (seen.has(episode.subtitle)) return false;
    seen.add(episode.subtitle);
    return true;
  });
}

function inEpisodeOrder(series: RenderableItem[]): RenderableItem[] {
  const key = (episode: RenderableItem): [number, number] => {
    const match = EPISODE_NUMBER.exec(episode.subtitle ?? "");
    return match ? [Number(match[1]), Number(match[2])] : [Number.MAX_SAFE_INTEGER, 0];
  };
  return series
    .map((episode) => ({ episode, order: key(episode) }))
    .sort((a, b) => a.order[0] - b.order[0] || a.order[1] - b.order[1])
    .map(({ episode }) => episode);
}

// Several new episodes of one series become a single row: the first
// episode's details (title, poster) with the rest listed beneath, each
// linked. The row itself links to the season when every episode is from
// one, else to the show, as Tautulli's newsletter does; the first
// episode's link when the source gives neither.
// Rows keep the order of each series' first appearance; the episodes in a
// row are listed in season and episode order.
// A podcast's new episodes (#511) fold the same way, by the podcast's name.
const EPISODE_KINDS: ReadonlySet<string> = new Set(["tv_episode", "podcast_episode"]);

function groupEpisodes(items: RenderableItem[]): RenderableItem[] {
  const seriesKey = (item: RenderableItem) => `${item.kind}\u0000${item.title}`;
  const bySeries = new Map<string, RenderableItem[]>();
  for (const item of items) {
    if (!EPISODE_KINDS.has(item.kind)) continue;
    bySeries.set(seriesKey(item), [...(bySeries.get(seriesKey(item)) ?? []), item]);
  }
  const rows: RenderableItem[] = [];
  const done = new Set<string>();
  for (const item of items) {
    const all = EPISODE_KINDS.has(item.kind) ? bySeries.get(seriesKey(item)) : undefined;
    const series = all && withoutRepeats(all);
    if (!series || series.length < 2) {
      rows.push(item);
      continue;
    }
    if (done.has(seriesKey(item))) continue;
    done.add(seriesKey(item));
    const seasons = new Set(series.map((episode) => episode.seasonUrl));
    const shared = seasons.size === 1 ? item.seasonUrl : undefined;
    rows.push({
      ...item,
      externalUrl: shared ?? item.seriesUrl ?? item.externalUrl,
      subtitle: undefined,
      overview: undefined,
      overviewShort: undefined,
      overviewMedium: undefined,
      overviewLong: undefined,
      detailsLine: undefined,
      releaseDateFormatted: undefined,
      releaseDateShort: undefined,
      episodes: inEpisodeOrder(series).slice(0, MAX_LISTED_EPISODES).map((episode) => ({
        subtitle: episode.subtitle,
        externalUrl: episode.externalUrl,
      })),
      episodeCount: series.length,
      moreEpisodes: Math.max(0, series.length - MAX_LISTED_EPISODES),
    });
  }
  return rows;
}

// A filtered, sorted, trimmed list, configured by hash arguments —
// {{#mediaList contentType="movie" sort="added" count="5"
// order="sequential" showAll="false" emptyFallback="none"}}...{{/mediaList}}.
// The block body is rendered once per matching item, exactly like a
// filtered/sorted/sliced {{#each}}.
Handlebars.registerHelper("mediaList", function mediaList(
  this: {
    items?: RenderableItem[];
    popularItems?: RenderableItem[];
    fallbackItems?: RenderableItem[];
    sourceLinksByContentType?: Record<string, string>;
  },
  options: Handlebars.HelperOptions,
) {
  const { contentType, sort, count, order, showAll, emptyFallback, fallbackCount, fallbackLinkLabel, fallbackWrap, groupEpisodes: group } =
    options.hash as {
      contentType?: string;
      sort?: string;
      count?: number | string;
      order?: string;
      showAll?: boolean | string;
      emptyFallback?: string;
      fallbackCount?: number | string;
      fallbackLinkLabel?: string;
      /** "none" when the helper is already inside an <mj-raw> (design
       * output), so the fallback link mustn't add a second, nested one. */
      fallbackWrap?: string;
      /** "true" to fold several episodes of one series into one row. */
      groupEpisodes?: boolean | string;
    };

  const pool = selectPool(this, sort);
  let filtered = pool.filter((item) => matchesContentType(item, contentType));
  if (order === "random") filtered = shuffled(filtered);
  if (group === true || group === "true") filtered = groupEpisodes(filtered);

  const isShowAll = showAll === true || showAll === "true";
  const limit = Number(count);
  // Even "show all", or a code design with no count, stops at
  // MAX_SHOWN_ITEMS: sources are read in full now (up to 1,000 each), so
  // an unbounded list could make a very long email.
  const wanted = !isShowAll && Number.isFinite(limit) && limit > 0 ? limit : filtered.length;
  let selected = filtered.slice(0, Math.min(wanted, MAX_SHOWN_ITEMS));

  if (selected.length === 0 && emptyFallback === "random") {
    const fallbackPool = (this.fallbackItems ?? []).filter((item) => matchesContentType(item, contentType));
    const fallbackLimit = Number(fallbackCount) || (Number.isFinite(limit) && limit > 0 ? limit : 5);
    selected = shuffled(fallbackPool)
      .slice(0, Math.min(fallbackLimit, MAX_SHOWN_ITEMS))
      .map((item) => ({ ...item, isFallback: true }));
  }

  if (selected.length === 0 && emptyFallback === "link") {
    const href = libraryLink(this.sourceLinksByContentType, contentType);
    if (!href) return "";
    const label = Handlebars.escapeExpression(fallbackLinkLabel || "Browse the library");
    // Wrapped in its own <mj-raw> unless told otherwise: this string
    // substitutes directly into the MJML at the {{#mediaList}} site, often
    // straight inside an <mj-column>, where bare non-mj-tag HTML is
    // silently dropped.
    const link =
      `<a href="${Handlebars.escapeExpression(href)}" ` +
      `style="color:${ACCENT_COLOR};font-family:sans-serif;font-size:14px;font-weight:600;">` +
      `${label} &rarr;</a>`;
    return fallbackWrap === "none" ? link : `<mj-raw>${link}</mj-raw>`;
  }

  return selected.map((item) => options.fn(item)).join("");
});

// What a {{#mediaList}} with the same hash leaves out, for a "+ 76 more
// books" line under it (#362). Renders its block once, with {count, label,
// url}, when the list was cut short by its count (or by MAX_SHOWN_ITEMS);
// nothing otherwise. url is the source's Public URL, when it has one.
// {{#moreFor contentType="book" count="5" groupEpisodes="true"}}{{label}}{{/moreFor}}
Handlebars.registerHelper("moreFor", function moreFor(
  this: {
    items?: RenderableItem[];
    publicLinksByContentType?: Record<string, string>;
    countLabels?: Wording["countLabels"];
  },
  options: Handlebars.HelperOptions,
) {
  const { contentType, count, groupEpisodes: group } = options.hash as {
    contentType?: string;
    count?: number | string;
    groupEpisodes?: boolean | string;
  };
  const grouped = group === true || group === "true";
  let rows = (this.items ?? []).filter((item) => matchesContentType(item, contentType));
  if (grouped) rows = groupEpisodes(rows);
  const limit = Number(count);
  const shown = Math.min(Number.isFinite(limit) && limit > 0 ? limit : rows.length, MAX_SHOWN_ITEMS);
  const left = rows.slice(shown);
  if (left.length === 0) return options.inverse(this);

  // What they are: shows, when a TV section's episodes are grouped by show;
  // otherwise the design's word for their kind; nothing when they're mixed.
  const labels = this.countLabels ?? DEFAULT_WORDING.countLabels;
  const kinds = new Set(left.map((item) => item.kind));
  const tvOnly = [...kinds].every((kind) => kind === "tv_episode" || kind === "tv_season");
  const podcastsOnly = [...kinds].every((kind) => kind === "podcast_episode");
  const [one, many]: [string, string] | [undefined, undefined] =
    grouped && tvOnly
      ? ["show", "shows"]
      : grouped && podcastsOnly
        ? ["podcast", "podcasts"]
        : kinds.size === 1
          ? (labels[[...kinds][0] as NewItem["kind"]] ?? [undefined, undefined])
          : [undefined, undefined];
  const noun = left.length === 1 ? one : many;
  return options.fn({
    count: left.length,
    label: noun ? `+ ${left.length} more ${noun}` : `+ ${left.length} more`,
    url: libraryLink(this.publicLinksByContentType, contentType ?? Object.keys(this.publicLinksByContentType ?? {}).join(",")),
  });
});

// The first linked source's library address for any of these content
// types (a comma list).
function libraryLink(links: Record<string, string> | undefined, contentType: string | undefined): string | undefined {
  return contentType
    ?.split(",")
    .map((kind) => links?.[kind.trim()])
    .find(Boolean);
}

// A "Browse movies" link for a section with nothing new, rendered with
// {label, url} so a design can show it as one of its own buttons (#292).
// The else block runs when no linked source provides these content types.
// {{#libraryLinkFor contentType="movie" label="Browse movies"}}...{{/libraryLinkFor}}
Handlebars.registerHelper("libraryLinkFor", function libraryLinkFor(
  this: { sourceLinksByContentType?: Record<string, string> },
  options: Handlebars.HelperOptions,
) {
  const { contentType, label } = options.hash as { contentType?: string; label?: string };
  const url = libraryLink(this.sourceLinksByContentType, contentType);
  return url ? options.fn({ label: label || "Browse the library", url }) : options.inverse(this);
});

// Lets a heading above a {{#mediaList}} disappear along with its (empty)
// list, rather than sitting above a blank section.
// {{#mediaList}} itself can't answer "would I render anything" from outside
// — it's a block helper whose body only ever runs once per matching item,
// with no count exposed to the surrounding template — so this is a second,
// read-only helper applying the exact same pool + contentType filter
// mediaList uses, purely to decide whether to render its block at all.
// Given the same contentType/sort as that {{#mediaList}}, "would mediaList
// render anything" and "is this filtered pool non-empty" are the same
// question.
Handlebars.registerHelper("ifAnyItems", function ifAnyItems(
  this: { items?: RenderableItem[]; popularItems?: RenderableItem[] },
  options: Handlebars.HelperOptions,
) {
  const { contentType, sort } = options.hash as { contentType?: string; sort?: string };
  const pool = selectPool(this, sort);
  const hasAny = pool.some((item) => matchesContentType(item, contentType));
  return hasAny ? options.fn(this) : options.inverse(this);
});

// The source buttons for sources providing any of these content types (a
// comma list), or all of them without one; the else block runs when none do.
Handlebars.registerHelper("sourceButtonsFor", function sourceButtonsFor(
  this: { sourceButtons?: SourceButton[] },
  options: Handlebars.HelperOptions,
) {
  const { contentType } = options.hash as { contentType?: string };
  const wanted = contentType?.split(",").map((kind) => kind.trim());
  const buttons = (this.sourceButtons ?? []).filter(
    (button) => !wanted || button.kinds.some((kind) => wanted.includes(kind)),
  );
  if (buttons.length === 0) return options.inverse(this);
  return buttons
    .map((button) => {
      // Under a section, the verb fits it: "Listen on BookOrbit" under Audiobooks.
      const kind = wanted?.find((candidate) => button.kinds.includes(candidate));
      return options.fn({ ...button, label: (kind && button.labelsByKind?.[kind]) ?? button.label });
    })
    .join("");
});

// True when one of the newsletter's linked sources provides this content
// type, so a design only shows a "Books" section (even an empty one) for a
// newsletter that actually has a book source. Also true whenever there are
// items of that type, so a section never hides real items.
Handlebars.registerHelper("ifKindLinked", function ifKindLinked(
  this: { sourceLinksByContentType?: Record<string, string>; items?: RenderableItem[] },
  options: Handlebars.HelperOptions,
) {
  const { contentType } = options.hash as { contentType?: string };
  const linked = Boolean(contentType?.split(",").some((kind) => this.sourceLinksByContentType?.[kind]));
  const hasItems = (this.items ?? []).some((item) => matchesContentType(item, contentType));
  return linked || hasItems ? options.fn(this) : options.inverse(this);
});

// "23 episodes", "9 movies", ... largest first, in the design's words.
export function kindCounts(items: NewItem[], labels: Wording["countLabels"] = DEFAULT_WORDING.countLabels): string[] {
  const counts = new Map<NewItem["kind"], number>();
  for (const item of items) counts.set(item.kind, (counts.get(item.kind) ?? 0) + 1);
  return [...counts.entries()]
    .sort((a, b) => b[1] - a[1])
    .map(([kind, n]) => `${n} ${labels[kind][n === 1 ? 0 : 1]}`);
}

// The logo's markup. Every value is escaped; src and href are already
// limited to http(s), cid: and data: by the settings schema and the
// pipeline. width:100% with a max-width lets it shrink on narrow screens,
// and the width attribute sizes it in Outlook. The dark-mode image is
// hidden (and kept from Outlook entirely) until design.ts's dark-mode
// styles swap the two.
function logoMarkup(logo: LogoContext | undefined, newsletterName: string): Handlebars.SafeString | undefined {
  if (!logo) return undefined;
  const e = Handlebars.escapeExpression;
  const alt = e(logo.alt || newsletterName);
  const img = (src: string, width: number, className: string, hidden: boolean) =>
    `<img class="${className}" src="${e(src)}" width="${width}" alt="${alt}" style="${hidden ? "display:none;" : "display:inline-block;"}width:100%;max-width:${width}px;height:auto;border:0;outline:none;text-decoration:none;vertical-align:middle;" />`;
  const images = logo.darkSrc
    ? img(logo.src, logo.width, "latestarr-logo-light", false) +
      `<!--[if !mso]><!-->${img(logo.darkSrc, logo.darkWidth ?? logo.width, "latestarr-logo-dark", true)}<!--<![endif]-->`
    : img(logo.src, logo.width, "latestarr-logo", false);
  const linked = logo.href
    ? `<a href="${e(logo.href)}" target="_blank" rel="noopener" style="text-decoration:none;">${images}</a>`
    : images;
  return new Handlebars.SafeString(linked);
}

export async function renderMjmlTemplate(
  mjmlSource: string,
  context: MjmlRenderContext,
): Promise<string> {
  const wording = context.wording ?? DEFAULT_WORDING;
  const renderable = (item: NewItem) => toRenderable(item, wording);
  // A code design is a template an editor writes, so it must not reach
  // past the data it's given. Handlebars refuses prototype access (a
  // template's way to `constructor` and from there to running code) by
  // default since 4.6; pinned here so an upgrade can't change that.
  const template = Handlebars.compile(mjmlSource);
  const runtime: Handlebars.RuntimeOptions = { allowProtoPropertiesByDefault: false, allowProtoMethodsByDefault: false };
  const substitutedMjml = template({
    newsletterName: context.newsletterName,
    logo: logoMarkup(context.logo, context.newsletterName),
    items: context.items.map(renderable),
    popularItems: (context.popularItems ?? []).map(renderable),
    fallbackItems: (context.fallbackItems ?? []).map(renderable),
    sourceLinksByContentType: context.sourceLinksByContentType ?? {},
    publicLinksByContentType: context.publicLinksByContentType ?? {},
    countLabels: wording.countLabels,
    hasLinkedSources: Object.keys(context.sourceLinksByContentType ?? {}).length > 0,
    generatedAtFormatted: formatDate(context.generatedAt, context.timeZone, wording.dateOrder),
    lookbackDays: context.lookbackDays,
    periodFormatted: context.lookbackDays
      ? formatPeriod(context.generatedAt, context.lookbackDays, context.timeZone, wording.dateOrder)
      : undefined,
    itemCount: context.items.length,
    kindCounts: kindCounts(context.items, wording.countLabels),
    sectionNames: wording.sectionNames,
    unsubscribeUrl: context.unsubscribeUrl,
    unsubscribeByReply: Boolean(!context.unsubscribeUrl && context.unsubscribeByReply),
    introText: renderNote(context.introText, context.noteLinkColor),
    footerNote: renderNote(context.footerNote, context.noteLinkColor),
    notice: context.notice
      ? {
          type: context.notice.type,
          title: context.notice.title || undefined,
          body: renderNote(context.notice.body, context.noticeLinkColor ?? context.noteLinkColor),
        }
      : undefined,
    ctas: context.ctas ?? [],
    sourceButtons: context.sourceButtons ?? [],
  }, runtime);

  // A code design may be a bare fragment (just its section/column content,
  // no root element), which mjml2html rejects outright even under "soft"
  // validation. Wrap it so it still renders instead of failing the send.
  const wrappedMjml = /^\s*<mjml[\s>]/.test(substitutedMjml)
    ? substitutedMjml
    : `<mjml><mj-body>${substitutedMjml}</mj-body></mjml>`;

  // "soft" validation still returns best-effort HTML for a malformed
  // code design rather than aborting the send outright — a markup
  // mistake shouldn't take down a newsletter that otherwise has
  // real content to deliver. ignoreIncludes (MJML 5's default, pinned
  // here) stops a code design's <mj-include> reading files off the server.
  const { html } = await mjml2html(wrappedMjml, { validationLevel: "soft", ignoreIncludes: true });
  return html;
}
