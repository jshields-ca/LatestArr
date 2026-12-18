// The update notice (#495): what the server's daily check found, the site's
// links for a version, and which release each admin has dismissed.

import { useEffect, useState } from "react";

import { type AuthUser, getUpdateStatus, updateCurrentUser, type UpdateStatus } from "@/lib/api";

const DOCS = "https://www.latestarr.app/docs";

// The site pins an anchor for each version, with the dots dropped:
// 0.13.2 is #0132. Built from the version number only, never from fetched
// text, and only for a plain X.Y.Z.
function anchorFor(version: string): string | null {
  return /^\d+\.\d+\.\d+$/.test(version) ? version.replace(/\./g, "") : null;
}

export function versionLinks(version: string): {
  changelog: string;
  upgrading: string;
  security: string;
} {
  const anchor = anchorFor(version);
  return {
    changelog: anchor ? `${DOCS}/changelog#${anchor}` : `${DOCS}/changelog`,
    upgrading: anchor
      ? `${DOCS}/installation/upgrading#upgrading-to-${anchor}`
      : `${DOCS}/installation/upgrading`,
    security: anchor ? `${DOCS}/security#${anchor}` : `${DOCS}/security`,
  };
}

export const UPDATE_COMMAND = "docker compose pull && docker compose up -d";

// Dismissing hides the notice until the next release. The dismissed
// version is saved to the account (#496), so it holds in every browser,
// and kept in this one too so the notice goes at once.
const DISMISSED_EVENT = "latestarr:update-dismissed";
const dismissedKey = (userId: string) => `latestarr:update-dismissed:${userId}`;

function readDismissed(userId: string): string | null {
  try {
    return window.localStorage.getItem(dismissedKey(userId));
  } catch {
    return null;
  }
}

/** The later of two X.Y.Z versions; either may be missing. */
export function laterVersion(a: string | null, b: string | null): string | null {
  if (!a || !b) return a ?? b;
  const parts = (version: string) => version.split(/[.+-]/).slice(0, 3).map((part) => Number.parseInt(part, 10) || 0);
  const [pa, pb] = [parts(a), parts(b)];
  for (let i = 0; i < 3; i += 1) {
    if (pa[i] !== pb[i]) return (pa[i] ?? 0) > (pb[i] ?? 0) ? a : b;
  }
  return a;
}

export function dismissUpdate(user: AuthUser, version: string, refresh?: () => Promise<void>): void {
  try {
    window.localStorage.setItem(dismissedKey(user.id), version);
  } catch {
    // Private mode or blocked storage: the account still keeps it.
  }
  window.dispatchEvent(new Event(DISMISSED_EVENT));
  void updateCurrentUser({ preferences: { dismissedUpdate: version } })
    .then(() => refresh?.())
    .catch(() => undefined);
}

/**
 * The version this user dismissed, kept in step across the sidebar and
 * dashboard: the later of the one saved to their account and the one in
 * this browser (from before it was saved to accounts, or a save that
 * hasn't finished).
 */
export function useDismissedUpdate(user: AuthUser | null): string | null {
  const userId = user?.id;
  const [local, setLocal] = useState(() => (userId ? readDismissed(userId) : null));
  useEffect(() => {
    if (!userId) return;
    const sync = () => setLocal(readDismissed(userId));
    sync();
    window.addEventListener(DISMISSED_EVENT, sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener(DISMISSED_EVENT, sync);
      window.removeEventListener("storage", sync);
    };
  }, [userId]);
  return laterVersion(user?.preferences?.dismissedUpdate ?? null, local);
}

// One request per page load, shared by the sidebar and the dashboard.
let pending: Promise<UpdateStatus | null> | null = null;

export function resetUpdateStatusCache(): void {
  pending = null;
}

/** The server's update status, for admins; null for everyone else, or on an error. */
export function useUpdateStatus(isAdmin: boolean): UpdateStatus | null {
  const [status, setStatus] = useState<UpdateStatus | null>(null);
  useEffect(() => {
    if (!isAdmin) {
      setStatus(null);
      return;
    }
    let cancelled = false;
    pending ??= getUpdateStatus().catch(() => null);
    void pending.then((value) => {
      if (!cancelled) setStatus(value);
    });
    return () => {
      cancelled = true;
    };
  }, [isAdmin]);
  return status;
}

/**
 * Whether to show the notice: a newer release this user hasn't dismissed.
 * Someone who turned update notices off (#496) still sees a security one.
 */
export function showsNotice(status: UpdateStatus | null, dismissed: string | null, wanted = true): boolean {
  if (!status?.updateAvailable || !status.latest || status.latest.version === dismissed) return false;
  return wanted || Boolean(status.latest.security);
}
