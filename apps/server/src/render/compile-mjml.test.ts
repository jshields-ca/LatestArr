import mjml2html from "mjml";
import { describe, expect, it } from "vitest";
import { compileMjml, DesignTooComplexError } from "./compile-mjml.js";

const wrap = (body: string, head = "") =>
  `<mjml><mj-head>${head}</mj-head><mj-body><mj-section><mj-column><mj-text>${body}</mj-text></mj-column></mj-section></mj-body></mjml>`;

// Few bytes, but slow to compile: every rule looks through every level.
const SLOW = wrap(
  "<b>".repeat(1500) + "x" + "</b>".repeat(1500),
  `<mj-style inline="inline">${Array.from({ length: 100 }, (_, i) => `b:has(.c${i}) { color: red; }`).join("")}</mj-style>`,
);

describe("compileMjml", () => {
  it("gives the same HTML and messages as calling MJML directly", async () => {
    const source = wrap('<b class="a">Hi é 日本</b>', '<mj-style inline="inline">.a { color: red; }</mj-style>').replace(
      "<mj-text>",
      '<mj-text nope="1">',
    );
    const direct = await mjml2html(source, { validationLevel: "soft", ignoreIncludes: true });
    const result = await compileMjml(source);
    expect(result.html).toBe(direct.html);
    expect(result.errors).toEqual(direct.errors.map(({ line, message }) => ({ line, message })));
    expect(result.errors).toHaveLength(1);
  });

  it("passes on MJML's own error, and still works afterwards", async () => {
    await expect(compileMjml("<mjml></mjml>")).rejects.toThrow(/Malformed MJML/);
    expect((await compileMjml(wrap("Fine"))).html).toContain("Fine");
  });

  it("keeps each caller's result its own when several compile at once", async () => {
    const results = await Promise.all(["Alpha", "Bravo", "Charlie"].map((word) => compileMjml(wrap(word))));
    expect(results.map(({ html }) => /Alpha|Bravo|Charlie/.exec(html)?.[0])).toEqual(["Alpha", "Bravo", "Charlie"]);
  });

  it("stops a design that takes too long, without holding up the server, and recovers", async () => {
    await compileMjml(wrap("warm up"));
    let longestStall = 0;
    let last = performance.now();
    const ticker = setInterval(() => {
      const now = performance.now();
      longestStall = Math.max(longestStall, now - last);
      last = now;
    }, 10);
    const started = performance.now();
    const slow = compileMjml(SLOW, 1000);
    const next = compileMjml(wrap("next in line"));
    await expect(slow).rejects.toBeInstanceOf(DesignTooComplexError);
    expect(performance.now() - started).toBeLessThan(3000);
    clearInterval(ticker);
    expect(longestStall).toBeLessThan(500);
    expect((await next).html).toContain("next in line");
  });
});
