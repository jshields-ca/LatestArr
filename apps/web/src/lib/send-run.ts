import type { SendRun } from "./api";

type BadgeVariant = "neutral" | "success" | "destructive" | "warning";

const STATUS_VARIANT: Record<SendRun["status"], BadgeVariant> = {
  success: "success",
  partial_failure: "warning",
  failed: "destructive",
  pending: "neutral",
  running: "neutral",
  skipped: "neutral",
};

// A newsletter with no linked source or no linked recipient group still
// completes as a plain "success" at the data-model level (nothing failed —
// there was just nothing to do), and changing that status enum risks
// breaking other logic/tests that depend on its current semantics. So the
// distinction between a real send and an empty one lives here, on the
// frontend, purely for display.
// What each status reads as. The raw values ("partial_failure") are for code.
const STATUS_LABEL: Record<SendRun["status"], string> = {
  success: "Sent",
  partial_failure: "Partly sent",
  failed: "Failed",
  pending: "Waiting",
  running: "Sending",
  skipped: "Skipped (nothing new)",
};

/** The parts of a send its status badge reads. */
type RunStatusFields = Pick<SendRun, "status" | "itemCountIncluded" | "recipientCount">;

export function isEmptySendRun(run: RunStatusFields): boolean {
  return run.status === "success" && (run.itemCountIncluded === 0 || run.recipientCount === 0);
}

export function sendRunBadgeVariant(run: RunStatusFields): BadgeVariant {
  if (isEmptySendRun(run)) return "warning";
  return STATUS_VARIANT[run.status];
}

export function sendRunBadgeLabel(run: RunStatusFields): string {
  if (isEmptySendRun(run)) return "Sent (empty)";
  return STATUS_LABEL[run.status];
}

// Why a send to someone failed, in plain words (#512). The mail server's
// own message stays alongside, so nothing is hidden; this only says what
// it usually means and where to look. Null when it isn't one we know.
const SEND_ERROR_EXPLANATIONS: { test: RegExp; explain: string }[] = [
  {
    test: /ECONNREFUSED/,
    explain: "LatestArr couldn't connect to the email server: it refused the connection. Check its host and port.",
  },
  {
    test: /ENOTFOUND|EAI_AGAIN|getaddrinfo/,
    explain: "LatestArr couldn't find the email server's address. Check its host name.",
  },
  {
    test: /ETIMEDOUT|ESOCKET.*timeout|timed? ?out|Greeting never received/i,
    explain: "The email server didn't answer in time. Check its host and port, and that LatestArr can reach it.",
  },
  {
    test: /EAUTH|Invalid login|authentication|\b535\b|\b534\b|Username and Password not accepted/i,
    explain: "The email server didn't accept the sign-in. Check the email server's username and password.",
  },
  {
    test: /wrong version number|certificate|self[- ]signed|SSL|TLS|STARTTLS/i,
    explain: "The secure connection to the email server failed. Check that its port and encryption setting match.",
  },
  {
    // Gmail, Microsoft 365 and others refuse a From they haven't verified (#491).
    test: /sender address rejected|not owned by (the )?user|SendAsDenied|not authorized to send (mail )?(as|on behalf)|from address (is )?not (allowed|verified|permitted)|5\.7\.60|553 5\.7\.1/i,
    explain:
      "The email server refused the From address. Check the newsletter's From address, or leave it blank to use the email server's own.",
  },
  {
    test: /\b55[0-4]\b|mailbox|recipient (address )?rejected|no such user|user unknown/i,
    explain: "The email server refused this address.",
  },
];

export function explainSendError(error: string): string | null {
  return SEND_ERROR_EXPLANATIONS.find(({ test }) => test.test(error))?.explain ?? null;
}
