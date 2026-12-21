/** "album" is music (#354): one row per album, never per track.
 * "podcast_episode" (#511) is one downloaded episode; a design can fold a
 * show's new episodes into one row, as it does TV episodes. */
export const MEDIA_KINDS = [
  "movie",
  "tv_episode",
  "tv_season",
  "book",
  "audiobook",
  "game",
  "album",
  "podcast_episode",
] as const;
export type MediaKind = (typeof MEDIA_KINDS)[number];

export interface NewItem {
  /** Adapter-local identifier for de-dupe; callers should namespace this
   * with the owning SourceConnection's id before persisting. */
  id: string;
  externalId: string;
  kind: MediaKind;
  title: string;
  subtitle?: string;
  overview?: string;
  addedAt: Date;
  releaseDate?: Date;
  posterUrl?: string;
  backdropUrl?: string;
  /** A short human-readable badge for a kind that MediaKind itself doesn't
   * distinguish — e.g. "Ebook" vs "Comic" for a BookLore-family "book", or
   * "Audiobook" vs "Podcast" for an Audiobookshelf "audiobook". Purely
   * cosmetic (rendered as a badge next to the item), so it's a free-form
   * string rather than a closed union — adding a new distinction inside an
   * existing MediaKind never has to touch this shared type again. */
  contentLabel?: string;
  genres?: string[];
  rating?: { source: string; value: number; scale: number };
  runtimeMinutes?: number;
  pageCount?: number;
  durationSeconds?: number;
  /** An album's number of tracks. */
  trackCount?: number;
  platform?: string;
  libraryName?: string;
  externalUrl?: string;
  /** For an episode, links to its season and its series, so a row grouping
   * several new episodes can link to what they share, as Tautulli's own
   * newsletter does: the season when they're all from one, else the show. */
  seasonUrl?: string;
  seriesUrl?: string;
  /** For an episode, its season's `externalId` on the same server (Plex's
   * rating key), so a season row from another source reading that server
   * is known to be these episodes (#466). */
  seasonId?: string;
  /** IDs other sites give this item (IMDb, TMDB, TVDB, ISBN), so the same
   * film on two different servers can be listed once (#392). Normalised by
   * outsideIdsFrom. For an episode, its own IDs. */
  outsideIds?: OutsideIds;
  /** For an episode or season: its show's outside IDs and its numbers,
   * which match more reliably across servers than an episode's own IDs. */
  show?: { outsideIds: OutsideIds; season?: number; episode?: number };
  /** Play count over the window a "most watched" query was made for —
   * only present on items returned by fetchPopularItems. */
  playCount?: number;
  /** Distinct viewer/user count over that same window — same caveat. */
  uniqueViewerCount?: number;
  raw?: unknown;
}

export interface OutsideIds {
  imdb?: string;
  tmdb?: string;
  tvdb?: string;
  isbn?: string;
  asin?: string;
}

/** An ISBN-10 as ISBN-13, so the two forms of one book match. */
function isbn13(digits: string): string | undefined {
  if (/^97[89]\d{10}$/.test(digits)) return digits;
  if (!/^\d{9}[\dX]$/.test(digits)) return undefined;
  const core = `978${digits.slice(0, 9)}`;
  const sum = [...core].reduce((total, digit, i) => total + Number(digit) * (i % 2 === 0 ? 1 : 3), 0);
  return `${core}${(10 - (sum % 10)) % 10}`;
}

const ID_PATTERNS: Record<keyof OutsideIds, RegExp> = {
  imdb: /^tt\d{5,12}$/,
  tmdb: /^[1-9]\d{0,11}$/,
  tvdb: /^[1-9]\d{0,11}$/,
  isbn: /^\d{13}$/,
  asin: /^[A-Z0-9]{10}$/,
};

/**
 * Outside IDs from what a server reports, kept only when they look like
 * one: Jellyfin and Emby's ProviderIds ({ Imdb, Tmdb, Tvdb, Isbn }, any
 * case), or Plex's Guid list ("imdb://tt0111161", "tmdb://278"). Anything
 * else is dropped, so a blank or odd value can't make two items match.
 * Returns undefined when none is left.
 */
export function outsideIdsFrom(input: Record<string, unknown> | { id?: unknown }[] | null | undefined): OutsideIds | undefined {
  if (!input) return undefined;
  const pairs: [string, unknown][] = Array.isArray(input)
    ? input.flatMap((guid) => {
        const match = typeof guid?.id === "string" ? /^([a-z]+):\/\/(.+)$/i.exec(guid.id) : null;
        return match ? [[match[1]!, match[2]!] as [string, unknown]] : [];
      })
    : Object.entries(input);
  const ids: OutsideIds = {};
  for (const [rawKey, rawValue] of pairs) {
    const key = rawKey.toLowerCase() as keyof OutsideIds;
    if (!(key in ID_PATTERNS) || ids[key] || (typeof rawValue !== "string" && typeof rawValue !== "number")) continue;
    let value = String(rawValue).trim();
    if (key === "imdb") value = value.toLowerCase();
    if (key === "asin") value = value.toUpperCase();
    if (key === "isbn") value = isbn13(value.replace(/[-\s]/g, "").toUpperCase()) ?? "";
    if (ID_PATTERNS[key].test(value)) ids[key] = value;
  }
  return Object.keys(ids).length > 0 ? ids : undefined;
}

export interface SourceCapabilities {
  supportsMediaKinds: MediaKind[];
  /** What a newsletter gets from this source until someone chooses, when
   * that's less than everything: a kind added to a source later (music on
   * Plex, #354) stays off, so newsletters that already use the source
   * don't change. Defaults to supportsMediaKinds. */
  defaultMediaKinds?: MediaKind[];
  /** Whether fetchRecentItems honours libraryIds, so a newsletter can
   * read some of the source's libraries and not others (#483). */
  supportsLibraryChoice?: boolean;
  supportsIncrementalSync: boolean;
}

/**
 * An album's release date, from Plex's `originallyAvailableAt` (or
 * Tautulli's copy of it). Music tagged with only a year gets 1 January of
 * that year, which would read as a real date ("Released Jan 1"), so that's
 * left out; a real date is kept. (#354)
 */
export function albumReleaseDate(value: string | undefined): Date | undefined {
  if (!value || /^\d{4}-01-01$/.test(value)) return undefined;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? undefined : date;
}

/** A Plex-style `originallyAvailableAt`, with albums read as above. */
export function releaseDateOf(kind: MediaKind, value: string | undefined): Date | undefined {
  if (kind === "album") return albumReleaseDate(value);
  return value ? new Date(value) : undefined;
}

/** The kinds a newsletter gets from a linked source: the ones chosen for
 * it, or the source's defaults. Kinds the source doesn't have are dropped.
 * An empty choice, which linking allowed before #354, means the defaults. */
export function mediaKindsFor(capabilities: SourceCapabilities, chosen?: readonly string[] | null): MediaKind[] {
  if (!chosen || chosen.length === 0) return [...(capabilities.defaultMediaKinds ?? capabilities.supportsMediaKinds)];
  return capabilities.supportsMediaKinds.filter((kind) => chosen.includes(kind));
}

export interface ConnectionTestResult {
  ok: boolean;
  message?: string;
  serverInfo?: { name: string; version?: string };
}

export interface SourceLibrary {
  id: string;
  name: string;
  kind: MediaKind;
}

export interface SourceUser {
  /** Adapter-local identifier — stable per user on that source, not
   * globally unique (namespace with the SourceConnection's id if
   * persisting). */
  externalId: string;
  username: string;
  /** Not every source exposes an email for a known user (e.g. a Plex
   * server's local `/accounts` listing gives usernames only, not the
   * email of a plex.tv-managed shared user) — a caller offering these as
   * recipient candidates needs to handle the no-email case, since a
   * recipient can't be created without one. */
  email?: string;
}

export interface SourceConnectionConfig {
  baseUrl: string;
  /** The user-reachable address for this source, when it differs from
   * baseUrl (the address an adapter's own API calls target) — e.g.
   * Tautulli's baseUrl is its own API host, not a Plex-watchable URL, and a
   * RomM/Plex baseUrl may be a Tailscale/LAN address unreachable by an
   * email recipient on another network. An adapter that builds a per-item
   * NewItem.externalUrl should build it from `publicUrl ?? baseUrl`, so a
   * connection with no publicUrl set keeps building links from baseUrl —
   * today's behavior for a fully-public single-server setup. */
  publicUrl?: string;
  credentials: Record<string, string>;
  /** Saves credentials the adapter had to change: a sign-in whose tokens
   *  are replaced as they're used (Pley's OAuth refresh tokens each work
   *  once, #526), so the next use starts from the new ones. The adapter also
   *  updates `credentials` in place, for the rest of this use. Absent where
   *  nothing is saved. */
  saveCredentials?: (credentials: Record<string, string>) => Promise<void>;
  options?: Record<string, unknown>;
}

export interface FetchRecentItemsParams {
  since: Date;
  mediaKinds?: MediaKind[];
  libraryIds?: string[];
  limit?: number;
  /** Called when a read stopped at MAX_RECENT_ITEMS (per source, or per
   *  library for Audiobookshelf), so there may be newer items it missed. */
  onCapReached?: () => void;
  /** Also look up what an item's outside IDs need extra requests for
   *  (a show's IDs, for its episodes), because the newsletter lists each
   *  item once across servers (#392). IDs that come with the list are
   *  returned either way. */
  outsideIds?: boolean;
}

export interface FetchPopularItemsParams {
  /** Start of the window to rank plays over (e.g. "the last 7 days"). */
  since: Date;
  mediaKinds?: MediaKind[];
  /** Only items from these libraries, as for fetchRecentItems (#483). */
  libraryIds?: string[];
  limit?: number;
}

export interface FetchedImage {
  data: Uint8Array;
  contentType: string;
}

/**
 * A sign-in the source refused, in words for the person who typed the
 * credentials (a wrong password, a missing two-step code). `needs` names
 * the field still to fill in, when that's what's missing. Thrown by
 * prepareCredentials; any other error is the source being out of reach.
 */
export class SignInError extends Error {
  constructor(
    message: string,
    readonly needs?: string,
  ) {
    super(message);
    this.name = "SignInError";
  }
}

export interface SourceAdapter {
  readonly kind: string;
  readonly capabilities: SourceCapabilities;

  /**
   * Turns what was typed into what's kept, when they differ: a source with
   * no long-lived key (Pley, #526) signs in with a username and password
   * and keeps only the sign-in it gets back, never the password. Called
   * when a source is added and whenever its credentials are typed again;
   * what it returns is stored (encrypted) in their place and is what every
   * other method then gets as `config.credentials`. Throws SignInError when
   * the source refuses. Optional: without it, credentials are kept as typed.
   */
  prepareCredentials?(config: SourceConnectionConfig): Promise<Record<string, string>>;

  /**
   * Ends a sign-in prepareCredentials made, when the source is deleted or
   * signed in again, so it doesn't stay open on the server. Best-effort:
   * never rejects.
   */
  releaseCredentials?(config: SourceConnectionConfig): Promise<void>;

  testConnection(config: SourceConnectionConfig): Promise<ConnectionTestResult>;

  listLibraries(config: SourceConnectionConfig): Promise<SourceLibrary[]>;

  /** Lists the source's own known users, for offering as recipient-import
   * candidates (see POST /sources/:id/users on the server) — optional,
   * the same way fetchPopularItems/fetchImageBytes are, since only a
   * source that actually tracks distinct users (Plex, Tautulli) can
   * implement it. */
  listUsers?(config: SourceConnectionConfig): Promise<SourceUser[]>;

  /** Identifies the server this source reads from, when other sources
   * reading the same server report the same thing: a Plex server's machine
   * identifier, which a Tautulli watching that server knows too. Two
   * sources linked to one newsletter with the same id are reading the same
   * library, so an item both return is listed once (#391). Optional, and
   * undefined means "don't know": nothing is merged on a guess. */
  getServerId?(config: SourceConnectionConfig): Promise<string | undefined>;

  fetchRecentItems(config: SourceConnectionConfig, params: FetchRecentItemsParams): Promise<NewItem[]>;

  /** Ranks by watch activity rather than recency ("most watched this
   * week"). Optional — a source only implements this if its API actually
   * exposes play/watch statistics; callers must check for its presence
   * before calling, the same way they do for fetchImageBytes. */
  fetchPopularItems?(
    config: SourceConnectionConfig,
    params: FetchPopularItemsParams,
  ): Promise<NewItem[]>;

  /**
   * Fetches an item's poster/cover image bytes using this source's stored
   * credentials, so the caller can embed them directly in the outgoing
   * email as a CID attachment instead of linking to a URL — the source is
   * frequently LAN-only, and a link that *would* work (e.g. Plex's
   * token-bearing thumb URL) still means shipping that source's own
   * secret out in a sent email's HTML.
   *
   * Superseded the previous `resolveImageUrl?(): Promise<string | null>`
   * shape (never implemented by any adapter): returning a URL doesn't
   * help a caller that has no way to attach the right credentials to a
   * later fetch of it (BookLore's OPDS covers sit behind HTTP Basic Auth,
   * which can't be embedded in a URL the way a Plex/Tautulli/Audiobookshelf
   * token can be added as a query param) — only the adapter that already
   * knows how to authenticate its own source's requests can reliably do
   * this. `item.posterUrl` may be an already-authenticated absolute URL
   * (Plex, Tautulli, Audiobookshelf) or a bare unauthenticated one
   * (RomM, BookLore); either way this method is the one place that knows
   * how to actually fetch it. Optional: implement only when a source
   * exposes cover art; callers must check for its presence, and it
   * resolves to null (never rejects) when the item has no image or the
   * fetch itself fails, so a caller can skip that one item's image
   * without failing the whole send.
   */
  fetchImageBytes?(config: SourceConnectionConfig, item: NewItem): Promise<FetchedImage | null>;
}

/** Whether an error is a SignInError, by name as well, so one thrown by an
 *  adapter built against another copy of this package still counts. */
export function isSignInError(err: unknown): err is SignInError {
  return err instanceof SignInError || (err instanceof Error && err.name === "SignInError");
}
