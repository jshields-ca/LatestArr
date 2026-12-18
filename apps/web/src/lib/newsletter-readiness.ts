import type { Newsletter } from "./api";

// What stops a newsletter from reaching anyone (#512), in the order someone
// would fix them. Counts come from the newsletters list's summary, so a
// newsletter without one (just saved, not yet reloaded) is only checked
// for its email server.
export function newsletterProblems(newsletter: Newsletter): string[] {
  const problems: string[] = [];
  if (!newsletter.smtpProfileId) problems.push("no email server");
  if (newsletter.summary) {
    if (newsletter.summary.sourceCount === 0) problems.push("no sources");
    if (newsletter.summary.recipientCount === 0) problems.push("no recipients");
  }
  return problems;
}

/** "no email server, no sources and no recipients" */
export function listProblems(problems: string[]): string {
  if (problems.length <= 1) return problems.join("");
  return `${problems.slice(0, -1).join(", ")} and ${problems[problems.length - 1]}`;
}

/** The row's warning, or null when nothing's missing: "Won't send: no email server". */
export function readinessWarning(newsletter: Newsletter): string | null {
  const problems = newsletterProblems(newsletter);
  return problems.length === 0 ? null : `Won't send: ${listProblems(problems)}`;
}
