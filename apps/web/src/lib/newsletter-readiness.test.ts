import { describe, expect, it } from "vitest";

import type { Newsletter } from "./api";
import { readinessWarning } from "./newsletter-readiness";

const base: Newsletter = {
  id: "n1",
  name: "Weekly",
  templateId: null,
  smtpProfileId: "s1",
  senderIdentity: null,
  subjectTemplate: "",
  scheduleCron: "0 9 * * 1",
  timezone: "UTC",
  isEnabled: true,
  lookbackDays: 7,
  skipWhenEmpty: true,
  showOnceAcrossServers: false,
  createdAt: "2026-12-01T00:00:00.000Z",
  updatedAt: "2026-12-01T00:00:00.000Z",
  summary: { sourceCount: 1, recipientCount: 3, nextSendAt: null, lastRun: null },
};

describe("readinessWarning (#512)", () => {
  it("is null when it can send", () => {
    expect(readinessWarning(base)).toBeNull();
  });

  it("names everything missing, in the order to fix it", () => {
    expect(
      readinessWarning({
        ...base,
        smtpProfileId: null,
        summary: { sourceCount: 0, recipientCount: 0, nextSendAt: null, lastRun: null },
      }),
    ).toBe("Won't send: no email server, no sources and no recipients");
    expect(readinessWarning({ ...base, summary: { ...base.summary!, recipientCount: 0 } })).toBe(
      "Won't send: no recipients",
    );
  });

  it("checks only the email server when there's no summary", () => {
    expect(readinessWarning({ ...base, summary: undefined })).toBeNull();
    expect(readinessWarning({ ...base, smtpProfileId: null, summary: undefined })).toBe("Won't send: no email server");
  });
});
