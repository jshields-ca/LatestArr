// What happened on the way back from Pley's own sign-in page (#526). The
// server passes it as ?pley=... (see apps/server/src/http/routes/pley-oauth.ts
// PleyOutcome) so the Sources page can say it in plain words.

export type PleyOutcome = "added" | "signed-in" | "denied" | "expired" | "failed";

const MESSAGES: Record<PleyOutcome, { title: string; description: string; ok: boolean }> = {
  added: { ok: true, title: "Pley source added", description: "Signed in on Pley's page. Use Test connection to check it." },
  "signed-in": { ok: true, title: "Signed in to Pley again", description: "The source uses the new sign-in from now on." },
  denied: { ok: false, title: "Pley sign-in cancelled", description: "LatestArr wasn't allowed on Pley's page, so nothing changed." },
  expired: {
    ok: false,
    title: "Pley sign-in didn't finish",
    description: "It took over 10 minutes, or finished in another browser. Try again.",
  },
  failed: {
    ok: false,
    title: "Pley sign-in didn't finish",
    description: "Pley didn't complete it. Try again; the Logs page says what went wrong.",
  },
};

export function pleyMessage(outcome: PleyOutcome) {
  return MESSAGES[outcome];
}

/**
 * Reads ?pley=... from the address bar and removes it, so a reload doesn't
 * show the message again. Null when there's none (or it's unknown).
 */
export function takePleyOutcome(): PleyOutcome | null {
  const url = new URL(window.location.href);
  const value = url.searchParams.get("pley");
  if (!value) return null;
  url.searchParams.delete("pley");
  window.history.replaceState(window.history.state, "", `${url.pathname}${url.search}${url.hash}`);
  return value in MESSAGES ? (value as PleyOutcome) : null;
}
