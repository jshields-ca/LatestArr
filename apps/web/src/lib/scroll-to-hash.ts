import { useEffect } from "react";
import { useLocation } from "react-router-dom";

/**
 * Brings the part of the page a link names (`/settings#alerts`) into view
 * once it's there. The browser does this by itself only for content that's
 * in the page when it loads, not for a page that fetches first.
 */
export function useScrollToHash(ready: boolean): void {
  const { hash, key } = useLocation();
  useEffect(() => {
    if (!ready || !hash) return;
    document.getElementById(hash.slice(1))?.scrollIntoView?.({ block: "start" });
  }, [ready, hash, key]);
}
