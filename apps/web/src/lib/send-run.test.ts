import { describe, expect, it } from "vitest";

import type { SendRun } from "./api";
import { explainSendError, sendRunBadgeLabel, sendRunBadgeVariant } from "./send-run";

function run(overrides: Partial<SendRun>): SendRun {
  return {
    id: "r1",
    newsletterId: "n1",
    status: "success",
    startedAt: "2026-09-27T09:00:00.000Z",
    finishedAt: "2026-09-27T09:00:05.000Z",
    itemCountIncluded: 3,
    recipientCount: 2,
    error: null,
    itemsSnapshot: null,
    ...overrides,
  };
}

describe("send-run badges", () => {
  it("labels a skipped run as skipped, not as an empty send", () => {
    const skipped = run({ status: "skipped", itemCountIncluded: 0, recipientCount: 0 });
    expect(sendRunBadgeLabel(skipped)).toBe("Skipped (nothing new)");
    expect(sendRunBadgeVariant(skipped)).toBe("neutral");
  });

  it("still flags a successful send that had nothing in it", () => {
    const empty = run({ itemCountIncluded: 0 });
    expect(sendRunBadgeLabel(empty)).toBe("Sent (empty)");
    expect(sendRunBadgeVariant(empty)).toBe("warning");
  });
});

describe("explainSendError (#512)", () => {
  it.each([
    ["connect ECONNREFUSED 127.0.0.1:2525", /refused the connection/],
    ["getaddrinfo ENOTFOUND smtp.example.invalid", /couldn't find the email server's address/],
    ["Connection timeout", /didn't answer in time/],
    ["Greeting never received", /didn't answer in time/],
    ["Invalid login: 535 5.7.8 Username and Password not accepted", /didn't accept the sign-in/],
    ["140735:error:0A00010B:SSL routines::wrong version number", /secure connection/],
    ["553 5.7.1 <films@other.example>: Sender address rejected: not owned by user", /refused the From address/],
    ["554 5.2.252 SendAsDenied; me@example.com not allowed to send as films@other.example", /refused the From address/],
    ["Can't send mail - all recipients were rejected: 550 5.1.1 <x@example.com>: Recipient address rejected", /refused this address/],
  ])("explains %s", (error, expected) => {
    expect(explainSendError(error)).toMatch(expected);
  });

  it("leaves an error it doesn't know alone", () => {
    expect(explainSendError("Something odd happened")).toBeNull();
  });
});
