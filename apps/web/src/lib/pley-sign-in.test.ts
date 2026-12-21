import { afterEach, describe, expect, it } from "vitest";
import { pleyMessage, takePleyOutcome } from "./pley-sign-in";

afterEach(() => window.history.replaceState(null, "", "/"));

describe("takePleyOutcome", () => {
  it("reads how the sign-in on Pley's page went, once, and keeps the rest of the address", () => {
    window.history.replaceState(null, "", "/sources?pley=added&x=1#top");
    expect(takePleyOutcome()).toBe("added");
    expect(window.location.pathname + window.location.search + window.location.hash).toBe("/sources?x=1#top");
    expect(takePleyOutcome()).toBeNull();
  });

  it("ignores an outcome it doesn't know", () => {
    window.history.replaceState(null, "", "/sources?pley=<script>");
    expect(takePleyOutcome()).toBeNull();
    expect(window.location.search).toBe("");
  });

  it("words each outcome", () => {
    expect(pleyMessage("denied")).toMatchObject({ ok: false, title: "Pley sign-in cancelled" });
    expect(pleyMessage("signed-in").ok).toBe(true);
  });
});
