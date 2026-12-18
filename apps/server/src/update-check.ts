import { z } from "zod";
import type { Logger } from "./logger.js";

// Tells admins when a newer release is out (#495). Once at startup and then
// once a day, the server asks GitHub's API for the latest release and keeps
// the answer in memory. The browser never contacts GitHub: it reads the
// cached result from an admin-only endpoint (GET /api/update).
//
// What leaves the server: one GET to a fixed URL, with a generic
// User-Agent and nothing identifying (no version, no install ID). GitHub
// sees the server's IP address, as it does on every image pull. Nothing
// user-supplied reaches the request, and LATESTARR_UPDATE_CHECK=false turns
// it off so that no request is made at all.

const LATEST_RELEASE_URL = "https://api.github.com/repos/jshields-ca/LatestArr/releases/latest";
const RELEASE_PAGE_BASE = "https://github.com/jshields-ca/LatestArr/releases/tag/v";
const USER_AGENT = "LatestArr-update-check";
const REQUEST_TIMEOUT_MS = 10_000;
// A release's JSON is a few KB; anything far bigger isn't one.
export const MAX_RESPONSE_BYTES = 1_000_000;
export const CHECK_INTERVAL_MS = 24 * 60 * 60 * 1000;

// A release that includes fixes affecting running installs carries this
// comment in its notes. It's added on purpose, so a dev-only advisory
// doesn't raise the alarm. Only its presence is read; the notes themselves
// are never kept or shown.
export const SECURITY_MARKER = "<!-- latestarr:security -->";

const VERSION = /^v?(\d{1,4})\.(\d{1,4})\.(\d{1,4})$/;

// Only these fields are read from GitHub's answer. The release notes
// (`body`) are checked for the marker above and then dropped.
const releaseSchema = z.object({
  tag_name: z.string().max(64),
  draft: z.boolean(),
  prerelease: z.boolean(),
  published_at: z.iso.datetime({ offset: true }).nullable(),
  body: z.string().max(1_000_000).nullable().optional(),
});

export interface LatestRelease {
  /** "0.13.2", without the v. */
  version: string;
  publishedAt: string | null;
  /** Built from the version, never taken from the response. */
  url: string;
  security: boolean;
}

export interface UpdateStatus {
  enabled: boolean;
  current: string;
  /** null until a check has succeeded (or when it's off). */
  latest: LatestRelease | null;
  updateAvailable: boolean;
  checkedAt: string | null;
}

function parseVersion(text: string): [number, number, number] | null {
  const match = VERSION.exec(text.trim());
  return match ? [Number(match[1]), Number(match[2]), Number(match[3])] : null;
}

/** Whether `candidate` is a newer X.Y.Z than `current`. Anything else is false. */
export function isNewerVersion(candidate: string, current: string): boolean {
  const a = parseVersion(candidate);
  const b = parseVersion(current);
  if (!a || !b) return false;
  for (let i = 0; i < 3; i++) {
    if (a[i]! !== b[i]!) return a[i]! > b[i]!;
  }
  return false;
}

/** On unless LATESTARR_UPDATE_CHECK is set to false (or off, 0, no). */
export function updateCheckEnabled(env: NodeJS.ProcessEnv = process.env): boolean {
  const value = env.LATESTARR_UPDATE_CHECK?.trim().toLowerCase();
  return !(value && ["false", "0", "off", "no"].includes(value));
}

/** Reads GitHub's answer down to what the app keeps. null when it isn't usable. */
export function toLatestRelease(json: unknown): LatestRelease | null {
  const parsed = releaseSchema.safeParse(json);
  if (!parsed.success) return null;
  const release = parsed.data;
  if (release.draft || release.prerelease) return null;
  const numbers = parseVersion(release.tag_name);
  if (!numbers) return null;
  const version = numbers.join(".");
  return {
    version,
    publishedAt: release.published_at,
    url: `${RELEASE_PAGE_BASE}${version}`,
    security: (release.body ?? "").includes(SECURITY_MARKER),
  };
}

export interface UpdateCheckerOptions {
  current: string;
  enabled?: boolean;
  logger: Logger;
  fetch?: typeof fetch;
  now?: () => Date;
}

export class UpdateChecker {
  private latest: LatestRelease | null = null;
  private checkedAt: Date | null = null;
  private timer: NodeJS.Timeout | null = null;
  private enabled: boolean;
  private readonly fetchImpl: typeof fetch;
  private readonly now: () => Date;

  constructor(private readonly options: UpdateCheckerOptions) {
    this.enabled = options.enabled ?? updateCheckEnabled();
    this.fetchImpl = options.fetch ?? fetch;
    this.now = options.now ?? (() => new Date());
  }

  /** Checks now, then once a day. Does nothing when the check is off. */
  start(): void {
    if (!this.enabled || this.timer) return;
    void this.check();
    this.timer = setInterval(() => void this.check(), CHECK_INTERVAL_MS);
    // Never keeps the process alive on its own.
    this.timer.unref();
  }

  stop(): void {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }

  /** Turns the check on (checking now) or off, from App settings (#496). Off forgets the last answer. */
  setEnabled(enabled: boolean): void {
    if (enabled === this.enabled) return;
    this.enabled = enabled;
    if (enabled) {
      this.start();
    } else {
      this.stop();
      this.latest = null;
      this.checkedAt = null;
    }
  }

  /** One check. A failure is logged at debug level and keeps the last good answer. */
  async check(): Promise<void> {
    if (!this.enabled) return;
    try {
      const response = await this.fetchImpl(LATEST_RELEASE_URL, {
        headers: { Accept: "application/vnd.github+json", "User-Agent": USER_AGENT },
        redirect: "error",
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });
      if (!response.ok) {
        this.options.logger.debug({ status: response.status }, "Update check: GitHub answered with an error");
        return;
      }
      const declared = Number(response.headers.get("content-length") ?? 0);
      const text = declared > MAX_RESPONSE_BYTES ? null : await response.text();
      if (text === null || text.length > MAX_RESPONSE_BYTES) {
        this.options.logger.debug("Update check: GitHub's answer was too large");
        return;
      }
      const latest = toLatestRelease(JSON.parse(text));
      if (!latest) {
        this.options.logger.debug("Update check: GitHub's answer wasn't a usable release");
        return;
      }
      this.latest = latest;
      this.checkedAt = this.now();
    } catch (err) {
      this.options.logger.debug({ err }, "Update check failed");
    }
  }

  status(): UpdateStatus {
    const { current } = this.options;
    return {
      enabled: this.enabled,
      current,
      latest: this.latest,
      updateAvailable: this.latest !== null && isNewerVersion(this.latest.version, current),
      checkedAt: this.checkedAt?.toISOString() ?? null,
    };
  }
}
