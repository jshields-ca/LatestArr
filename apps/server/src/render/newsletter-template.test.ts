import type { NewItem } from "@latestarr/adapter-core";
import { describe, expect, it } from "vitest";
import { renderDefaultNewsletterHtml } from "./newsletter-template.js";

function item(overrides: Partial<NewItem> = {}): NewItem {
  return {
    id: "1",
    externalId: "1",
    kind: "movie",
    title: "Some Movie",
    addedAt: new Date("2026-01-15T12:00:00Z"),
    ...overrides,
  };
}

describe("renderDefaultNewsletterHtml", () => {
  it("renders each item's title, subtitle, overview, and formatted date", async () => {
    const html = await renderDefaultNewsletterHtml({
      newsletterName: "Weekly Digest",
      items: [item({ subtitle: "A subtitle", overview: "An overview." })],
      generatedAt: new Date("2026-01-20T12:00:00Z"),
    });

    expect(html).toContain("Weekly Digest");
    expect(html).toContain("Some Movie");
    expect(html).toContain("A subtitle");
    expect(html).toContain("An overview.");
    expect(html).toContain("Added Jan 15<");
    expect(html).toContain("Sent by LatestArr on January 20, 2026");
  });

  it("shows a fallback message when there are no items", async () => {
    const html = await renderDefaultNewsletterHtml({
      newsletterName: "Weekly Digest",
      items: [],
      generatedAt: new Date("2026-01-20T12:00:00Z"),
    });

    expect(html).toContain("No new items in this period.");
  });

  it("omits the subtitle/overview blocks entirely when absent", async () => {
    const html = await renderDefaultNewsletterHtml({
      newsletterName: "Weekly Digest",
      items: [item()],
      generatedAt: new Date("2026-01-20T12:00:00Z"),
    });

    expect(html).not.toContain("undefined");
  });

  it("HTML-escapes item text so a malicious title can't inject markup", async () => {
    const html = await renderDefaultNewsletterHtml({
      newsletterName: "Weekly Digest",
      items: [item({ title: "<script>alert(1)</script>" })],
      generatedAt: new Date("2026-01-20T12:00:00Z"),
    });

    expect(html).not.toContain("<script>alert(1)</script>");
    expect(html).toContain("&lt;script&gt;");
  });

  it("renders a poster image with mandatory alt text and a formatted runtime for a movie", async () => {
    const html = await renderDefaultNewsletterHtml({
      newsletterName: "Weekly Digest",
      items: [
        item({
          title: "A Movie",
          posterUrl: "https://example.com/poster.jpg",
          runtimeMinutes: 105,
          rating: { source: "tmdb", value: 7.8, scale: 10 },
        }),
      ],
      generatedAt: new Date("2026-01-20T12:00:00Z"),
    });

    expect(html).toContain('src="https://example.com/poster.jpg"');
    expect(html).toContain('alt="A Movie cover art"');
    expect(html).toContain("1h 45m");
    expect(html).toContain("7.8/10");
  });

  it("wraps the title and poster in a link when the item has an externalUrl", async () => {
    const html = await renderDefaultNewsletterHtml({
      newsletterName: "Weekly Digest",
      items: [
        item({
          title: "A Movie",
          posterUrl: "https://example.com/poster.jpg",
          externalUrl: "https://plex.example.com/web/index.html#!/server/abc/details?key=%2Flibrary%2Fmetadata%2F1",
        }),
      ],
      generatedAt: new Date("2026-01-20T12:00:00Z"),
    });

    // {{externalUrl}} uses Handlebars' default {{}} HTML-escaping (like
    // every other item field), which also escapes "=" as "&#x3D;" — so the
    // rendered href isn't a byte-for-byte copy of the source URL.
    const escapedHref =
      "https://plex.example.com/web/index.html#!/server/abc/details?key&#x3D;%2Flibrary%2Fmetadata%2F1";
    // The poster wraps in a plain <a>...<img/></a>; the title's <a> also
    // carries the "inherit the surrounding text color, no underline" style
    // so a title-as-link doesn't read as a default blue/underlined link.
    expect(html).toContain(`<a href="${escapedHref}"><img`);
    expect(html).toContain(
      `<a href="${escapedHref}" style="color:inherit;text-decoration:none;">A Movie</a>`,
    );
  });

  it("renders a plain (non-linked) title and poster when the item has no externalUrl", async () => {
    const html = await renderDefaultNewsletterHtml({
      newsletterName: "Weekly Digest",
      items: [item({ title: "No Link Movie", posterUrl: "https://example.com/poster.jpg" })],
      generatedAt: new Date("2026-01-20T12:00:00Z"),
    });

    // The footer's own GitHub/"Report an issue" links are always present,
    // so this checks the item's own title/poster markup specifically
    // rather than asserting no <a href= appears anywhere in the document.
    expect(html).toContain("No Link Movie");
    expect(html).not.toContain('<a href="https://example.com/poster.jpg"');
    expect(html).not.toContain(">No Link Movie</a>");
  });

  it("omits the poster image entirely when an item has no posterUrl", async () => {
    const html = await renderDefaultNewsletterHtml({
      newsletterName: "Weekly Digest",
      items: [item({ title: "No Poster Movie" })],
      generatedAt: new Date("2026-01-20T12:00:00Z"),
    });

    // The footer's own GitHub/"Report an issue" icons are always present,
    // so this checks specifically for a poster <img> (width="88", matching
    // the item card's own poster markup) rather than asserting no <img>
    // appears anywhere in the document.
    expect(html).not.toContain('width="88"');
    expect(html).toContain("No Poster Movie");
  });

  it("shows a book's page count and an audiobook's duration in the metadata line", async () => {
    const html = await renderDefaultNewsletterHtml({
      newsletterName: "Weekly Digest",
      items: [
        item({ id: "2", externalId: "2", kind: "book", title: "A Book", pageCount: 320 }),
        item({
          id: "3",
          externalId: "3",
          kind: "audiobook",
          title: "An Audiobook",
          durationSeconds: 5400,
        }),
      ],
      generatedAt: new Date("2026-01-20T12:00:00Z"),
    });

    expect(html).toContain("320 pages");
    expect(html).toContain("1h 30m");
  });

  it("leaves out the details line for an item with none, and never starts it with a separator", async () => {
    const generatedAt = new Date("2026-01-20T12:00:00Z");
    const bare = await renderDefaultNewsletterHtml({ newsletterName: "N", items: [item()], generatedAt });
    expect(bare).not.toMatch(/font-weight:600;color:#c31d4c;margin-top:3px;"><\/div>/);

    const ratingOnly = await renderDefaultNewsletterHtml({
      newsletterName: "N",
      items: [item({ rating: { source: "tmdb", value: 7.8, scale: 10 } })],
      generatedAt,
    });
    expect(ratingOnly).toContain('margin-top:3px;">7.8/10</div>');
  });

  it("shows a contentLabel badge next to the title when present", async () => {
    const html = await renderDefaultNewsletterHtml({
      newsletterName: "Weekly Digest",
      items: [item({ kind: "book", title: "Some Comic", contentLabel: "Comic" })],
      generatedAt: new Date("2026-01-20T12:00:00Z"),
    });

    expect(html).toContain("Comic");
  });

  it("omits the contentLabel badge entirely when absent", async () => {
    const html = await renderDefaultNewsletterHtml({
      newsletterName: "Weekly Digest",
      items: [item()],
      generatedAt: new Date("2026-01-20T12:00:00Z"),
    });

    expect(html).not.toContain("undefined");
  });

  // Short, so the line fits a phone without wrapping mid-date (#499).
  it("shows both the added date and a formatted release date when present", async () => {
    const html = await renderDefaultNewsletterHtml({
      newsletterName: "Weekly Digest",
      items: [item({ releaseDate: new Date("2020-05-01T12:00:00Z") })],
      generatedAt: new Date("2026-01-20T12:00:00Z"),
    });

    expect(html).toContain("Added Jan 15 · Out May 1, 2020<");
  });

  it("does not fall back to the old bare list markup", async () => {
    const html = await renderDefaultNewsletterHtml({
      newsletterName: "Weekly Digest",
      items: [item()],
      generatedAt: new Date("2026-01-20T12:00:00Z"),
    });

    expect(html).not.toContain("<ul ");
    expect(html).not.toContain("<ul>");
    expect(html).not.toContain("<li>");
    expect(html).toContain("<!doctype html");
  });

  it("falls back to a kind-based badge (e.g. \"Movie\") when an item has no contentLabel", async () => {
    const html = await renderDefaultNewsletterHtml({
      newsletterName: "Weekly Digest",
      items: [item({ kind: "movie" })],
      generatedAt: new Date("2026-01-20T12:00:00Z"),
    });

    expect(html).toContain(">Movie<");
  });

  it("shows the date range and item count under the title when lookbackDays is given", async () => {
    const html = await renderDefaultNewsletterHtml({
      newsletterName: "Weekly Digest",
      items: [item()],
      generatedAt: new Date("2026-01-20T12:00:00Z"),
      lookbackDays: 14,
    });

    expect(html).toContain("Jan 6 – 20, 2026 · 1 new");
  });

  it("omits the date range when lookbackDays is not given", async () => {
    const html = await renderDefaultNewsletterHtml({
      newsletterName: "Weekly Digest",
      items: [item()],
      generatedAt: new Date("2026-01-20T12:00:00Z"),
    });

    expect(html).not.toContain(" – ");
  });

  it("links the LatestArr website and issue reporting in the footer", async () => {
    const html = await renderDefaultNewsletterHtml({
      newsletterName: "Weekly Digest",
      items: [item()],
      generatedAt: new Date("2026-01-20T12:00:00Z"),
    });

    expect(html).toContain('href="https://www.latestarr.app"');
    expect(html).toContain("LatestArr.app");
    expect(html).not.toContain('href="https://github.com/jshields-ca/LatestArr"');
    expect(html).toContain('href="https://github.com/jshields-ca/LatestArr/issues"');
    expect(html).toContain("Report an issue");
  });

  describe("emailFont", () => {
    it("defaults to the Ubuntu stack when emailFont is omitted", async () => {
      const html = await renderDefaultNewsletterHtml({
        newsletterName: "Weekly Digest",
        items: [item()],
        generatedAt: new Date("2026-01-20T12:00:00Z"),
      });

      expect(html).toContain("font-family:Ubuntu, Helvetica, Arial, sans-serif;");
    });

    it("renders with the requested font stack", async () => {
      const html = await renderDefaultNewsletterHtml({
        newsletterName: "Weekly Digest",
        items: [item()],
        generatedAt: new Date("2026-01-20T12:00:00Z"),
        emailFont: "georgia",
      });

      expect(html).toContain("font-family:Georgia, 'Times New Roman', serif;");
      expect(html).not.toContain("font-family:Ubuntu, Helvetica, Arial, sans-serif;");
    });

    it("falls back to the default font for an unrecognized emailFont value", async () => {
      const html = await renderDefaultNewsletterHtml({
        newsletterName: "Weekly Digest",
        items: [item()],
        generatedAt: new Date("2026-01-20T12:00:00Z"),
        emailFont: "comic-sans",
      });

      expect(html).toContain("font-family:Ubuntu, Helvetica, Arial, sans-serif;");
    });
  });

  describe("introText / footerNote / ctas", () => {
    it("omits the intro and footer note sections when not given", async () => {
      const html = await renderDefaultNewsletterHtml({
        newsletterName: "Weekly Digest",
        items: [item()],
        generatedAt: new Date("2026-01-20T12:00:00Z"),
      });

      expect(html).not.toContain("undefined");
    });

    it("renders the intro text near the top and the footer note near the bottom", async () => {
      const html = await renderDefaultNewsletterHtml({
        newsletterName: "Weekly Digest",
        items: [item()],
        generatedAt: new Date("2026-01-20T12:00:00Z"),
        introText: "A word from your server admin.",
        footerNote: "Thanks for reading!",
      });

      expect(html).toContain("A word from your server admin.");
      expect(html).toContain("Thanks for reading!");
      const introIndex = html.indexOf("A word from your server admin.");
      const itemIndex = html.indexOf("Some Movie");
      const footerIndex = html.indexOf("Thanks for reading!");
      const generatedByIndex = html.indexOf("Sent by LatestArr");
      expect(introIndex).toBeLessThan(itemIndex);
      expect(footerIndex).toBeLessThan(generatedByIndex);
    });

    // #289: HTML ran the lines of a multi-line intro together.
    it("keeps the line breaks and paragraphs of the intro and footer note, still escaped", async () => {
      const html = await renderDefaultNewsletterHtml({
        newsletterName: "Weekly Digest",
        items: [item()],
        generatedAt: new Date("2026-01-20T12:00:00Z"),
        introText: "Hi all,\r\nNew this week:\n\n\n<b>Movies</b> & shows",
        footerNote: "Thanks!\nThe admin",
      });

      expect(html).toContain('<p style="margin:0 0 10px;">Hi all,<br>\nNew this week:</p>');
      expect(html).toContain('<p style="margin:0;">&lt;b&gt;Movies&lt;/b&gt; &amp; shows</p>');
      expect(html).toContain("Thanks!<br>\nThe admin");
      expect(html).not.toContain("<b>Movies</b>");
    });

    it("renders each CTA as a button linking to its URL", async () => {
      const html = await renderDefaultNewsletterHtml({
        newsletterName: "Weekly Digest",
        items: [item()],
        generatedAt: new Date("2026-01-20T12:00:00Z"),
        ctas: [
          { label: "Open Plex", url: "https://app.plex.tv/desktop" },
          { label: "Support the server", url: "https://example.com/donate" },
        ],
      });

      expect(html).toContain("Open Plex");
      expect(html).toContain('href="https://app.plex.tv/desktop"');
      expect(html).toContain("Support the server");
      expect(html).toContain('href="https://example.com/donate"');
    });

    it("renders identically whether ctas is empty or omitted (no button section either way)", async () => {
      const base = {
        newsletterName: "Weekly Digest",
        items: [item()],
        generatedAt: new Date("2026-01-20T12:00:00Z"),
      };
      const withEmptyCtas = await renderDefaultNewsletterHtml({ ...base, ctas: [] });
      const withoutCtas = await renderDefaultNewsletterHtml(base);

      expect(withEmptyCtas).toBe(withoutCtas);
    });
  });
});
