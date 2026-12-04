// The update notice (#495): what the server's daily check found, the site's
// links for a version, and which release each admin has dismissed.

import { useEffect, useState } from "react";

import { getUpdateStatus, type UpdateStatus } from "@/lib/api";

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

// Dismissing hides the notice until the next release: the dismissed
// version is kept per user, in this browser.
const DISMISSED_EVENT = "latestarr:update-dismissed";
const dismissedKey = (userId: string) => `latestarr:update-dismissed:${userId}`;

function readDismissed(userId: string): string | null {
  try {
    return window.localStorage.getItem(dismissedKey(userId));
  } catch {
    return null;
  }
}

export function dismissUpdate(userId: string, version: string): void {
  try {
    window.localStorage.setItem(dismissedKey(userId), version);
  } catch {
    // Private mode or blocked storage: the notice just stays.
  }
  window.dispatchEvent(new Event(DISMISSED_EVENT));
}

/** The version this user dismissed, kept in step across the sidebar and dashboard. */
export function useDismissedUpdate(userId: string | undefined): string | null {
  const [dismissed, setDismissed] = useState(() => (userId ? readDismissed(userId) : null));
  useEffect(() => {
    if (!userId) return;
    const sync = () => setDismissed(readDismissed(userId));
    sync();
    window.addEventListener(DISMISSED_EVENT, sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener(DISMISSED_EVENT, sync);
      window.removeEventListener("storage", sync);
    };
  }, [userId]);
  return dismissed;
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

/** Whether to show the notice: a newer release this user hasn't dismissed. */
export function showsNotice(status: UpdateStatus | null, dismissed: string | null): boolean {
  return Boolean(status?.updateAvailable && status.latest && status.latest.version !== dismissed);
}
