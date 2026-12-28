import type { NewItem } from "@latestarr/adapter-core";
import { describe, expect, it } from "vitest";
import {
  buildDesignMjml,
  DARK_MODE_MARKER,
  DEFAULT_DESIGN_SETTINGS,
  designContentVariables,
  type DesignSettings,
  designSettingsSchema,
  expandDarkModeMarker,
  parseDesignSettings,
} from "./design.js";
import { renderDesignSample } from "./design-sample.js";
import { type MjmlRenderContext, renderMjmlTemplate } from "./mjml-template.js";

const generatedAt = new Date("2026-01-20T12:00:00Z");

function item(overrides: Partial<NewItem>): NewItem {
  return {
    id: overrides.title ?? "1",
    externalId: overrides.title ?? "1",
    kind: "movie",
    title: "Some Movie",
    addedAt: new Date("2026-01-15T12:00:00Z"),
    ...overrides,
  };
}

const movie = item({ title: "A Movie", overview: "Movie overview.", posterUrl: "https://img.example/m.jpg" });
const book = item({ kind: "book", title: "A Book", contentLabel: "Ebook", pageCount: 200 });

function design(overrides: Record<string, unknown>): DesignSettings {
  return designSettingsSchema.parse(overrides);
}

function render(settings: DesignSettings, context: Partial<MjmlRenderContext> = {}) {
  return renderMjmlTemplate(buildDesignMjml(settings), {
    newsletterName: "Weekly Digest",
    items: [movie, book],
    generatedAt,
    lookbackDays: 7,
    ...context,
  });
}

// #475: Gmail drops data: and SVG images, so the footer's icons were broken.
describe("footer", () => {
  it("links to LatestArr.app and Report an issue as text, with no images", async () => {
    const html = await render(design({}));
    const footer = html.slice(html.indexOf("Sent by LatestArr"));
    expect(footer).toMatch(/<a href="https:\/\/www\.latestarr\.app"[^>]*>LatestArr\.app<\/a>/);
    expect(footer).toMatch(/<a href="https:\/\/github\.com\/jshields-ca\/LatestArr\/issues"[^>]*>Report an issue<\/a>/);
    expect(footer).not.toContain("<img");
    expect(html).not.toContain("data:image/svg+xml");
  });
});

// #499: dates and the footer must read at 4.5:1 (WCAG AA).
describe("faintest text", () => {
  it("uses Secondary text on Default, whose faded shade was 3.5:1", async () => {
    const html = await render(design({}));
    expect(html).not.toContain("#9c8290");
    expect(html).toContain(`<div style="font-size:12px;color:${DEFAULT_DESIGN_SETTINGS.colors.muted};margin-top:6px;">Added Jan 15</div>`);
  });

  it("keeps the faded shade when it still reads at 4.5:1", async () => {
    // Black faded 30% towards white is #4d4d4d, about 8:1.
    const html = await render(design({ colors: { muted: "#000000", background: "#ffffff" } }));
    expect(html).toContain('<div style="font-size:12px;color:#4d4d4d;margin-top:6px;">Added Jan 15</div>');
    expect(html).toContain('[style*="color:#4d4d4d"]');
  });

  it("falls back to Secondary text when the faded shade wouldn't", async () => {
    // #767676 is 4.5:1 on white; faded it isn't.
    const html = await render(design({ colors: { muted: "#767676", background: "#ffffff" } }));
    expect(html).toContain('<div style="font-size:12px;color:#767676;margin-top:6px;">Added Jan 15</div>');
  });
});

describe("items shown", () => {
  const many = Array.from({ length: 130 }, (_, n) => item({ title: `Movie number ${n}` }));
  const shown = (html: string) => (html.match(/Movie number \d+/g) ?? []).filter((title, i, all) => all.indexOf(title) === i).length;

  it("shows at most 100 per section when the design sets no limit", async () => {
    expect(shown(await render(design({ sections: { groupByType: true } }), { items: many }))).toBe(100);
    expect(shown(await render(design({ sections: { groupByType: false } }), { items: many }))).toBe(100);
  });

  it("accepts a limit up to 100", () => {
    expect(design({ sections: { limit: 100 } }).sections.limit).toBe(100);
    expect(() => design({ sections: { limit: 101 } })).toThrow();
  });

  it("keeps the design's own limit", async () => {
    expect(shown(await render(design({ sections: { groupByType: true, limit: 5 } }), { items: many }))).toBe(5);
  });
});

describe("design settings", () => {
  it("fills every missing option with its default", () => {
    expect(DEFAULT_DESIGN_SETTINGS).toMatchObject({
      font: "ubuntu",
      layout: "cards",
      colors: { accent: "#c31d4c", background: "#ffffff" },
      show: { poster: true, overview: true },
      sections: { groupByType: true, groupEpisodes: true, empty: "message", mostWatched: { enabled: false, count: 5 } },
      customCss: "",
    });
    expect(design({ layout: "grid", show: { poster: false } })).toMatchObject({
      layout: "grid",
      show: { poster: false, overview: true },
      sections: { limit: null },
    });
  });

  it("rejects invalid values, and falls back to the defaults when reading a bad stored value", () => {
    expect(designSettingsSchema.safeParse({ colors: { accent: "red" } }).success).toBe(false);
    expect(designSettingsSchema.safeParse({ layout: "carousel" }).success).toBe(false);
    expect(parseDesignSettings({ colors: { accent: "javascript:alert(1)" } })).toEqual(DEFAULT_DESIGN_SETTINGS);
    expect(parseDesignSettings(null)).toEqual(DEFAULT_DESIGN_SETTINGS);
  });
});

describe("buildDesignMjml", () => {
  it("renders the compact layout as one line per item, without posters", async () => {
    const html = await render(design({ layout: "compact" }));
    expect(html).toContain("A Movie");
    expect(html).toContain("200 pages");
    expect(html).not.toContain("https://img.example/m.jpg");
    expect(html).not.toContain("Movie overview.");
  });

  it("declares light and dark support, with dark colours derived from a custom palette", async () => {
    const html = await render(design({ colors: { accent: "#1D4ED8", background: "#FAFAFA", text: "#111111", muted: "#555555" } }));
    expect(html).toContain('<meta name="color-scheme" content="light dark">');
    expect(html).toContain("background-color:#fafafa");
    // Matched by value, lower-cased the same way the inline styles are.
    expect(html).toContain('[style*="color:#111111"] { color:');
    expect(html).toContain('[data-ogsc] [style*="color:#1d4ed8"]');
    expect(html).toContain('[data-ogsb] [style*="background-color:#fafafa"]');
  });

  it("leaves an already dark design's colours alone in dark mode", async () => {
    const html = await render(design({ colors: { background: "#101820", text: "#f0f0f0" } }));
    expect(html).toContain('<meta name="color-scheme" content="light dark">');
    expect(html).not.toContain("prefers-color-scheme");
  });

  it("gives badges an outline, so they survive a client dropping their background", async () => {
    const html = await render(design({}));
    expect(html).toMatch(/border:1px solid #[0-9a-f]{6};border-radius:999px;[^"]*">Movie</);
  });

  it("renders the grid layout as posters side by side", async () => {
    const html = await render(design({ layout: "grid" }));
    expect(html).toContain("display:inline-block;width:50%");
    expect(html).toContain("https://img.example/m.jpg");
  });

  it("leaves out each item detail that's switched off", async () => {
    const html = await render(design({ show: { poster: false, overview: false, badge: false, dates: false } }));
    expect(html).not.toContain("https://img.example/m.jpg");
    expect(html).not.toContain("Movie overview.");
    expect(html).not.toContain("Ebook");
    expect(html).not.toContain("Added Jan 15");
    expect(html).toContain("A Book");
  });

  it("applies custom colours, derives the lighter shades, and sets the page background", async () => {
    const html = await render(design({ colors: { accent: "#0055aa", background: "#101820", text: "#eeeeee", muted: "#aabbcc" } }));
    expect(html).toContain("#0055aa");
    expect(html).toContain("#eeeeee");
    expect(html.toLowerCase()).toContain("background-color:#101820");
    expect(html).not.toContain("#c31d4c");
  });

  it("can hide the date range and counts under the title", async () => {
    const shown = await render(DEFAULT_DESIGN_SETTINGS);
    const hidden = await render(design({ showLookbackLine: false }));
    expect(shown).toMatch(/[A-Z][a-z]{2} \d+ – [^<]*\d{4} · \d+ new/);
    expect(hidden).not.toMatch(/ · \d+ new/);
  });

  // #332: the airmail stripe can be the card's top edge; solid stays the default.
  it("tops the card with the accent line, or the airmail stripe when chosen", async () => {
    const solid = await render(DEFAULT_DESIGN_SETTINGS);
    expect(solid).toContain("border-top:4px solid #c31d4c");
    expect(solid).not.toContain("airmail-edge");

    const airmail = await render(design({ topEdge: "airmail", colors: { accent: "#1f8a4c" } }));
    expect(airmail).not.toContain("border-top:4px solid");
    // Table cells in the accent and airmail blue, twelve of each: every
    // email app draws those, where it might not draw a gradient.
    expect(airmail.match(/bgcolor="#1f8a4c"/g)).toHaveLength(12);
    expect(airmail.match(/bgcolor="#2f5fb8"/g)).toHaveLength(12);
    // Outlook gets the stripe in a row of its own (MJML merges these
    // Outlook-only comments with its own, so only the end of one is fixed).
    expect(airmail).toMatch(/<tr><td><!\[endif\]-->\s*<table role="presentation" class="airmail-edge"/);
    expect(airmail).toMatch(/&nbsp;<\/div>\s*<!--\[if mso \| IE\]><\/td><\/tr>/);

    // A blue accent pairs with rose, so the dashes still alternate.
    const blue = await render(design({ topEdge: "airmail", colors: { accent: "#2563eb" } }));
    expect(blue.match(/bgcolor="#2563eb"/g)).toHaveLength(12);
    expect(blue.match(/bgcolor="#c31d4c"/g)).toHaveLength(12);
  });

  // #497: the top edge's colours can be chosen; left alone, nothing changes.
  describe("top edge colours", () => {
    it("keeps the default colours, with no dark-mode rules of their own", async () => {
      const solid = await render(DEFAULT_DESIGN_SETTINGS);
      expect(DEFAULT_DESIGN_SETTINGS.topEdgeColors).toEqual({ first: null, second: null });
      expect(solid).toContain("border-top:4px solid #c31d4c");
      expect(solid).not.toContain("border-top-color:");

      const airmail = await render(design({ topEdge: "airmail" }));
      expect(airmail.match(/bgcolor="#c31d4c"/g)).toHaveLength(12);
      expect(airmail.match(/bgcolor="#2f5fb8"/g)).toHaveLength(12);
      expect(airmail).not.toContain(".airmail-edge td[bgcolor");
    });

    it("draws the solid line in its own colour, lightened in dark mode", async () => {
      const html = await render(design({ topEdgeColors: { first: "#0B6E4F" } }));
      expect(html).toContain("border-top:4px solid #0b6e4f");
      expect(html).not.toContain("border-top:4px solid #c31d4c");
      expect(html).toContain('[style*="border-top:4px solid #0b6e4f"] { border-top-color:#60a18d !important; }');
      expect(html).toContain('[data-ogsc] [style*="border-top:4px solid #0b6e4f"]');
    });

    it("draws airmail's dashes in their own colours, lightened in dark mode", async () => {
      const html = await render(design({ topEdge: "airmail", topEdgeColors: { first: "#0b6e4f", second: "#f2a900" } }));
      expect(html.match(/<td [^>]*bgcolor="#0b6e4f"/g)).toHaveLength(12);
      expect(html.match(/<td [^>]*bgcolor="#f2a900"/g)).toHaveLength(12);
      expect(html).not.toContain('bgcolor="#2f5fb8"');
      expect(html).toContain('.airmail-edge td[bgcolor="#0b6e4f"] { background-color:#60a18d !important; }');
      expect(html).toContain('[data-ogsb] .airmail-edge td[bgcolor="#f2a900"] { background-color:#f7c759 !important; }');
    });

    it("pairs a default second dash with the first dash's colour, rose when it's blue", async () => {
      const green = await render(design({ topEdge: "airmail", topEdgeColors: { first: "#0b6e4f" } }));
      expect(green.match(/bgcolor="#2f5fb8"/g)).toHaveLength(12);
      // Only the chosen colour gets a dark-mode rule.
      expect(green).not.toContain('td[bgcolor="#2f5fb8"]');

      const blue = await render(design({ topEdge: "airmail", topEdgeColors: { first: "#2563eb" } }));
      expect(blue.match(/bgcolor="#c31d4c"/g)).toHaveLength(12);
    });

    it("keeps the chosen colours when the style changes", async () => {
      const settings = design({ topEdge: "airmail", topEdgeColors: { first: "#123456", second: "#f2a900" } });
      const solid = await render({ ...settings, topEdge: "solid" });
      expect(solid).toContain("border-top:4px solid #123456");
      expect(solid).not.toContain("airmail-edge");
      expect(designSettingsSchema.parse({ ...settings, topEdge: "solid" }).topEdgeColors).toEqual(settings.topEdgeColors);
    });

    it("leaves an already dark design's edge alone in dark mode", async () => {
      const html = await render(design({ colors: { background: "#101820", text: "#f0f0f0" }, topEdgeColors: { first: "#0b6e4f" } }));
      expect(html).toContain("border-top:4px solid #0b6e4f");
      expect(html).not.toContain("border-top-color:");
    });

    it("only takes 6-digit hex colours, as they reach the email's style and bgcolor", () => {
      for (const bad of ["red", "#fff", "#0b6e4f;background:url(x)", '#0b6e4f" onload="x', "0b6e4f"]) {
        expect(designSettingsSchema.safeParse({ topEdgeColors: { first: bad } }).success, bad).toBe(false);
        expect(designSettingsSchema.safeParse({ topEdgeColors: { second: bad } }).success, bad).toBe(false);
      }
    });
  });

  // #518: the count bubbles under the date range can have their own
  // colours, and carry a class for custom CSS; left alone, nothing changes.
  describe("count colours", () => {
    const bubble = (html: string) => html.match(/<span class="latestarr-count" style="[^"]*">/g) ?? [];

    it("follows Secondary text on the page tint, with no dark-mode rules of their own", async () => {
      const html = await render(DEFAULT_DESIGN_SETTINGS);
      expect(DEFAULT_DESIGN_SETTINGS.colors).toMatchObject({ countText: null, countBackground: null });
      expect(bubble(html).length).toBeGreaterThan(0);
      for (const tag of bubble(html)) expect(tag).toContain("color:#7c5a68;background:#fcf5f7;border:1px solid #e9dbe0;");
      expect(html).not.toContain(".latestarr-count[");
    });

    it("draws the bubbles in their own colours, with dark-mode versions scoped to them", async () => {
      const html = await render(design({ colors: { countText: "#0B5394", countBackground: "#FFF4CC" } }));
      for (const tag of bubble(html)) expect(tag).toContain("color:#0b5394;background:#fff4cc;border:1px solid #ceddea;");
      expect(html).toMatch(/\.latestarr-count\[style\*="color:#0b5394"\] \{ color:#[0-9a-f]{6} !important; \}/);
      expect(html).toMatch(/\[data-ogsb\] \.latestarr-count\[style\*="background:#fff4cc"\] \{ background:#[0-9a-f]{6} !important; \}/);
      expect(html).toMatch(/\.latestarr-count\[style\*="solid #ceddea"\] \{ border-color:#[0-9a-f]{6} !important; \}/);
    });

    it("keeps the default text and border when only the background is set", async () => {
      const html = await render(design({ colors: { countBackground: "#fff4cc" } }));
      for (const tag of bubble(html)) expect(tag).toContain("color:#7c5a68;background:#fff4cc;border:1px solid #e9dbe0;");
      expect(html).not.toContain('.latestarr-count[style*="color:');
      expect(html).not.toContain('.latestarr-count[style*="solid');
    });

    it("leaves an already dark design's bubbles alone in dark mode", async () => {
      const html = await render(design({ colors: { background: "#101820", text: "#f0f0f0", countText: "#f2a900" } }));
      for (const tag of bubble(html)) expect(tag).toContain("color:#f2a900;");
      expect(html).not.toContain(".latestarr-count[");
    });

    it("can be restyled with custom CSS through their class", async () => {
      const html = await render(design({ customCss: ".latestarr-count { color: #123456 !important; }" }));
      expect(html).toMatch(/<span class="latestarr-count" style="[^"]*color: ?#123456/);
    });

    // Found testing 0.13.2: custom CSS that styles the bubbles rewrites
    // their style attribute as "color: #0b5394", which the dark rules
    // didn't match, so they kept their light colours in dark mode.
    it("still gets dark colours when custom CSS styles the bubbles", async () => {
      const html = await render(
        design({ colors: { countText: "#0B5394", countBackground: "#FFF4CC" }, customCss: ".latestarr-count { letter-spacing: 0.02em; }" }),
      );
      for (const tag of bubble(html)) expect(tag).toContain("color: #0b5394; background: #fff4cc;");
      expect(html).toMatch(/\.latestarr-count\[style\*="color:#0b5394"\], \.latestarr-count\[style\*="color: #0b5394"\] \{ color:#[0-9a-f]{6} !important; \}/);
      expect(html).toMatch(/\.latestarr-count\[style\*="background: #fff4cc"\] \{ background:#[0-9a-f]{6} !important; \}/);
      expect(html).toMatch(/\[style\*="color: #7c5a68"\]/);
    });

    it("only adds the spaced rules when there's custom CSS", async () => {
      const html = await render(design({ colors: { countText: "#0B5394" } }));
      expect(html).not.toMatch(/\[style\*="[a-z-]+: /);
    });

    it("only takes 6-digit hex colours, as they reach the email's style", () => {
      for (const bad of ["red", "#fff", "#0b6e4f;background:url(x)", '#0b6e4f" onload="x', "0b6e4f"]) {
        expect(designSettingsSchema.safeParse({ colors: { countText: bad } }).success, bad).toBe(false);
        expect(designSettingsSchema.safeParse({ colors: { countBackground: bad } }).success, bad).toBe(false);
      }
    });
  });

  it("groups a series' new episodes into one row by default, and lists them separately when that's off", async () => {
    const episodes = [1, 2, 3].map((n) =>
      item({ id: `e${n}`, title: "Night Shift", kind: "tv_episode", subtitle: `S02E0${n} - Part ${n}` }),
    );
    const grouped = await render(DEFAULT_DESIGN_SETTINGS, { items: episodes });
    expect(grouped).toContain("3 new episodes");
    expect(grouped.match(/>Night Shift[ <]/g)).toHaveLength(1);
    expect(grouped).toContain("S02E03 - Part 3");

    const separate = await render(design({ sections: { groupEpisodes: false } }), { items: episodes });
    expect(separate).not.toContain("new episodes");
    expect(separate.match(/>Night Shift[ <]/g)).toHaveLength(3);
  });

  it("puts TV episodes and seasons in one TV section", async () => {
    const html = await render(DEFAULT_DESIGN_SETTINGS, {
      items: [item({ title: "Ep", kind: "tv_episode" }), item({ title: "Se", kind: "tv_season" })],
    });
    expect(html.match(/>TV</g)).toHaveLength(1);
    expect(html).not.toContain("TV episodes");
  });

  // #390: a design's own section names and date order.
  describe("wording", () => {
    function renderWith(settings: DesignSettings, context: Partial<MjmlRenderContext> = {}) {
      return render(settings, { ...designContentVariables(settings), ...context });
    }

    it("names sections, their Browse button and the counts in the design's words", async () => {
      const settings = design({
        sections: { empty: "link" },
        wording: { sectionNames: { movie: { plural: "Films", singular: "Film" } } },
      });
      const html = await renderWith(settings, {
        items: [movie],
        sourceLinksByContentType: { movie: "https://plex.example", book: "https://books.example" },
      });
      expect(html).toContain(">Films<");
      expect(html).not.toContain(">Movies<");
      // The item's badge too.
      expect(html).toMatch(/>\s*Film\s*</);
      expect(html).not.toMatch(/>\s*Movie\s*</);
      expect(html).toContain(">1 film<");
      // Books has nothing new, so it offers its Browse button, still in English.
      expect(html).toContain("Browse books");
      const empty = await renderWith(settings, {
        items: [book],
        sourceLinksByContentType: { movie: "https://plex.example", book: "https://books.example" },
      });
      expect(empty).toContain("Browse films");
    });

    it("escapes a name, which can't add markup or template code", async () => {
      const settings = design({
        sections: { empty: "link" },
        wording: { sectionNames: { movie: { plural: '<b>Films</b> {{newsletterName}} "x"', singular: "" } } },
      });
      const html = await renderWith(settings, { items: [], sourceLinksByContentType: { movie: "https://plex.example" } });
      expect(html).toContain("&lt;b&gt;Films&lt;/b&gt; {{newsletterName}}");
      expect(html).not.toContain("<b>Films</b>");
      expect(html).not.toContain("Weekly Digest {{");
    });

    it("limits a name's length", () => {
      expect(() => design({ wording: { sectionNames: { movie: { plural: "x".repeat(41) } } } })).toThrow();
    });

    it("puts the day first in the date range and item dates when the design says so", async () => {
      const settings = design({ wording: { dateOrder: "dayFirst" } });
      const html = await renderWith(settings, { items: [movie] });
      expect(html).toContain("13 – 20 Jan 2026");
      expect(html).toContain("Added 15 Jan<");
      expect(html).not.toContain("Jan 15");
    });
  });

  // #362: a section cut short says how many more there are.
  describe("+ N more", () => {
    const books = Array.from({ length: 8 }, (_, i) => item({ kind: "book", title: `Book ${i}` }));
    const episodes = ["Show A", "Show A", "Show B", "Show C"].map((title, i) =>
      item({ kind: "tv_episode", title, subtitle: `E${i}`, id: `ep${i}`, externalId: `ep${i}` }),
    );

    it("ends a section the limit cut short with how many more, linked to the source's Public URL", async () => {
      const html = await render(design({ sections: { limit: 5 } }), {
        items: books,
        publicLinksByContentType: { book: "https://books.example.com" },
      });
      expect(html).toContain("+ 3 more books &rarr;");
      expect(html).toContain('href="https://books.example.com"');
    });

    it("shows the count without a link when the source has no Public URL", async () => {
      const html = await render(design({ sections: { limit: 7 } }), {
        items: books,
        sourceLinksByContentType: { book: "http://booklore.lan:6060" },
      });
      expect(html).toContain("+ 1 more book");
      expect(html).not.toContain("&rarr;");
      expect(html).not.toContain('href="http://booklore.lan:6060"');
    });

    it("says nothing when everything fits, or when it's switched off", async () => {
      expect(await render(design({ sections: { limit: 8 } }), { items: books })).not.toContain("more book");
      expect(await render(design({ sections: { limit: 5, showMore: false } }), { items: books })).not.toContain("more book");
    });

    it("counts shows in a TV section whose episodes are grouped, and episodes when they aren't", async () => {
      const grouped = await render(design({ sections: { limit: 1 } }), { items: episodes });
      expect(grouped).toContain("+ 2 more shows");
      const separate = await render(design({ sections: { limit: 1, groupEpisodes: false } }), { items: episodes });
      expect(separate).toContain("+ 3 more episodes");
    });

    it("counts podcasts in a Podcasts section whose episodes are grouped (#511)", async () => {
      const podcastEpisodes = ["Pod A", "Pod A", "Pod B", "Pod C"].map((title, i) =>
        item({ kind: "podcast_episode", title, subtitle: `Episode ${i}`, id: `pe${i}`, externalId: `pe${i}` }),
      );
      expect(await render(design({ sections: { limit: 1 } }), { items: podcastEpisodes })).toContain("+ 2 more podcasts");
      const separate = await render(design({ sections: { limit: 1, groupEpisodes: false } }), { items: podcastEpisodes });
      expect(separate).toContain("+ 3 more podcast episodes");
    });

    it("uses the design's names, and says just how many in a single mixed list", async () => {
      const renamed = design({ sections: { limit: 5 }, wording: { sectionNames: { book: { plural: "Novels", singular: "Novel" } } } });
      expect(await render(renamed, { ...designContentVariables(renamed), items: books })).toContain("+ 3 more novels");
      const oneList = await render(design({ sections: { groupByType: false, limit: 2 } }), {
        items: [...books.slice(0, 2), movie, ...books.slice(2)],
      });
      // The 7 left out are a film and six books.
      expect(oneList).toContain("+ 7 more<");
    });
  });

  // #359: about 30 words by default, or about 60 or 100.
  it("shortens summaries to the design's length, at a whole word", async () => {
    const words = Array.from({ length: 150 }, (_, i) => `word${i}`).join(" ");
    const long = item({ title: "Long one", overview: words });
    const shown = async (summaryLength?: string) => {
      const html = await render(design(summaryLength ? { summaryLength } : {}), { items: [long] });
      return html.match(/(word\d+ ?)+…/)?.[0].split(" ").length;
    };
    const short = await shown();
    const medium = await shown("medium");
    const longer = await shown("long");
    expect(short).toBeGreaterThan(20);
    expect(short).toBeLessThan(35);
    expect(medium).toBeGreaterThan(45);
    expect(medium).toBeLessThan(65);
    expect(longer).toBeGreaterThan(80);
    expect(longer).toBeLessThan(105);
    // A summary that fits is shown whole, with no ellipsis.
    const html = await render(design({ summaryLength: "long" }), { items: [item({ overview: "Short and sweet." })] });
    expect(html).toContain("Short and sweet.<");
  });

  // #402: a highlighted notice, in the tinted style with a bar (N1).
  describe("notice", () => {
    function renderWith(settings: DesignSettings, context: Partial<MjmlRenderContext> = {}) {
      return render(settings, { ...designContentVariables(settings), ...context });
    }
    const notice = (extra: Record<string, unknown>) =>
      design({ content: { intro: "Hello all.", footerNote: "See you next week.", notice: extra } });

    it("adds nothing without a title or text", async () => {
      const html = await renderWith(design({ content: { notice: { type: "alert" } } }));
      expect(html).not.toContain("border-left:4px solid");
      expect(buildDesignMjml(DEFAULT_DESIGN_SETTINGS)).not.toContain("notice");
    });

    it("shows its title and Markdown text after the intro, in its type's colours", async () => {
      const html = await renderWith(
        notice({ type: "warning", title: "Maintenance on Saturday", body: "Plex is down **9 to 11**." }),
      );
      expect(html).toContain("Maintenance on Saturday");
      expect(html).toContain("<strong>9 to 11</strong>");
      expect(html).toContain("border-left:4px solid #a15c00");
      expect(html).toContain("background:#fbf0dc");
      expect(html.indexOf("Hello all.")).toBeLessThan(html.indexOf("Maintenance on Saturday"));
      expect(html.indexOf("Maintenance on Saturday")).toBeLessThan(html.indexOf("A Movie"));
      // Its dark-mode colours.
      expect(html).toMatch(/\[style\*="background:#fbf0dc"\] \{ background:#33261a !important; \}/);
    });

    it("stays readable on a dark design: the dark tint, with the design's light text", async () => {
      const settings = design({
        colors: { background: "#1e1e1e", text: "#ffffff", link: "#1f55b8" },
        content: { notice: { type: "info", title: "Library update", body: "See [the list](https://example.com)." } },
      });
      const html = await renderWith(settings);
      expect(html).toContain("background:#18233a");
      expect(html).not.toContain("background:#e8eefa");
      expect(html).toContain("border-left:4px solid #7fb0ff");
      expect(html).toMatch(/color:#ffffff;">Library update/);
      // A dark-blue link couldn't be read on the dark tint, so it takes the notice's blue.
      expect(html).toMatch(/<a [^>]*color:#7fb0ff[^>]*>the list<\/a>/);
    });

    it("falls back to an ink that can be read when the design's text can't", async () => {
      for (const type of ["info", "warning", "alert"]) {
        const settings = design({ colors: { text: "#f2f2f2" }, content: { notice: { type, title: "Heads up" } } });
        const html = await renderWith(settings);
        expect(html).toMatch(/color:#1c1a1b;">Heads up/);
        // Light again in dark mode, where the tint turns dark.
        expect(html).toMatch(/\[style\*="color:#1c1a1b"\] \{ color:#f4f1f2 !important; \}/);
      }
      // A design whose text reads fine keeps it.
      const plain = await renderWith(notice({ type: "alert", title: "Heads up" }));
      expect(plain).toMatch(/color:#241521;">Heads up/);
    });

    it("can go before the footer note instead", async () => {
      const html = await renderWith(notice({ title: "Heads up", placement: "beforeFooter" }));
      expect(html.indexOf("A Book")).toBeLessThan(html.indexOf("Heads up"));
      expect(html.indexOf("Heads up")).toBeLessThan(html.indexOf("See you next week."));
    });

    it("escapes its title and keeps raw HTML out of its text", async () => {
      const html = await renderWith(notice({ title: "<img src=x onerror=alert(1)>", body: "<script>x</script> [ok](javascript:alert(1))" }));
      expect(html).not.toContain("<img src=x");
      expect(html).not.toContain("<script>x");
      expect(html).not.toContain('href="javascript:');
    });

    it("limits how long it can be", () => {
      expect(() => notice({ title: "x".repeat(101) })).toThrow();
      expect(() => notice({ body: "x".repeat(1001) })).toThrow();
    });

    it("is available to code designs", async () => {
      const settings = notice({ type: "info", title: "Hi" });
      const html = await renderMjmlTemplate("<mjml><mj-body><mj-section><mj-column><mj-text>{{notice.type}}: {{notice.title}}</mj-text></mj-column></mj-section></mj-body></mjml>", {
        newsletterName: "Weekly Digest",
        items: [],
        generatedAt,
        ...designContentVariables(settings),
      });
      expect(html).toContain("info: Hi");
    });
  });

  it("says there's nothing new when no section would appear", async () => {
    const html = await render(DEFAULT_DESIGN_SETTINGS, { items: [] });
    expect(html).toContain("No new items in this period.");
    const withSource = await render(DEFAULT_DESIGN_SETTINGS, {
      items: [],
      sourceLinksByContentType: { movie: "https://plex.example" },
    });
    expect(withSource).not.toContain("No new items in this period.");
    expect(withSource).toContain("Nothing new this time.");
  });

  it("caps the number of items when a limit is set", async () => {
    const html = await render(design({ sections: { groupByType: false, limit: 1 } }));
    expect(html).toContain("A Movie");
    expect(html).not.toContain("A Book");
  });

  describe("grouped by content type", () => {
    const links = { movie: "https://plex.example", book: "https://books.example", game: "https://games.example" };

    it("gives each type with new items its own heading, in the chosen order", async () => {
      const html = await render(design({ sections: { groupByType: true, order: ["book", "movie", "game"] } }), {
        sourceLinksByContentType: links,
      });
      expect(html.indexOf(">Books<")).toBeGreaterThan(-1);
      expect(html.indexOf(">Books<")).toBeLessThan(html.indexOf(">Movies<"));
    });

    it("says there's nothing new for a linked type with no items, and leaves unlinked types out", async () => {
      const html = await render(design({ sections: { groupByType: true, empty: "message" } }), {
        sourceLinksByContentType: links,
      });
      expect(html).toContain(">Games<");
      expect(html).toContain("Nothing new this time.");
      expect(html).not.toContain(">Audiobooks<");
    });

    it("hides empty sections entirely when asked", async () => {
      const html = await render(design({ sections: { groupByType: true, empty: "hide" } }), {
        sourceLinksByContentType: links,
      });
      expect(html).not.toContain(">Games<");
      expect(html).not.toContain("Nothing new this time.");
    });

    it("links to the library for an empty section", async () => {
      const html = await render(design({ sections: { groupByType: true, empty: "link" } }), {
        sourceLinksByContentType: links,
      });
      expect(html).toContain('href="https://games.example"');
      expect(html).toContain("Browse games");
    });

    // #292: it was a bare link in a fixed colour, not one of the design's buttons.
    it("shows the library link as a button in the design's own accent, under a short message", async () => {
      const html = await render(
        design({ colors: { accent: "#1a7f5a" }, sections: { groupByType: true, empty: "link" } }),
        { sourceLinksByContentType: links },
      );
      const games = html.slice(html.indexOf(">Games<"));
      expect(games).toContain("Nothing new this time.");
      expect(games.indexOf("Nothing new this time.")).toBeLessThan(games.indexOf("Browse games"));
      expect(games).toMatch(/<a\s+href="https:\/\/games\.example"[^>]*color:#1a7f5a/);
      expect(games).toContain("border:1px solid #1a7f5a");
      expect(html).not.toContain("#c31d4c");
      expect(html).not.toContain("&rarr;");
    });

    it("leaves out the library button when the section already has its source buttons", async () => {
      const html = await render(
        design({
          sections: { groupByType: true, empty: "link" },
          content: { sourceButtons: { enabled: true, placement: "sections" } },
        }),
        {
          sourceLinksByContentType: links,
          sourceButtons: [{ label: "Play on RomM", url: "https://games.example", kinds: ["game"] }],
        },
      );
      expect(html).toContain("Play on RomM");
      expect(html).not.toContain("Browse games");
    });

    it("fills an empty section with library picks, marked as such", async () => {
      const oldGame = item({ kind: "game", title: "An Old Game" });
      const html = await render(design({ sections: { groupByType: true, empty: "random" } }), {
        sourceLinksByContentType: links,
        fallbackItems: [oldGame],
      });
      expect(html).toContain("An Old Game");
      expect(html).toContain("From the library");
    });
  });

  // #290: Markdown in the notes, links in the design's accent, and each
  // note's alignment.
  it("formats the intro and footer note, with their own alignment", async () => {
    const settings = design({
      colors: { accent: "#1A7F5A" },
      content: {
        intro: "**Big** week. See [the list](https://list.example)",
        introAlign: "center",
        footerNote: "Thanks!",
        footerAlign: "right",
      },
    });
    const html = await render(settings, designContentVariables(settings));
    expect(html).toContain('<strong>Big</strong> week. See <a href="https://list.example" style="color:#1a7f5a;');
    expect(html).toMatch(/text-align:center;[^"]*"\s*><strong>Big<\/strong>/);
    expect(html).toMatch(/text-align:right;[^"]*"\s*>Thanks!</);
  });

  // #293: label, button and link colours of their own, and button styles.
  describe("advanced colours and button styles", () => {
    const ctas = [{ label: "Requests", url: "https://requests.example" }];

    it("follows the accent until set, so existing designs don't change", () => {
      expect(DEFAULT_DESIGN_SETTINGS.colors).toMatchObject({
        labelText: null,
        labelBackground: null,
        buttonBackground: null,
        buttonText: null,
        link: null,
      });
      expect(DEFAULT_DESIGN_SETTINGS.buttons).toEqual({ shape: "rounded", style: "filled", sourceStyle: "outline", size: "regular" });
    });

    it("colours type labels, with dark-mode versions", async () => {
      const html = await render(
        design({ colors: { labelText: "#0B5394", labelBackground: "#DCEBFA" }, sections: { groupByType: false } }),
        { items: [book] },
      );
      expect(html).toContain("color:#0b5394;background:#dcebfa;");
      expect(html).toMatch(/\[style\*="color:#0b5394"\] \{ color:#[0-9a-f]{6} !important; \}/);
      expect(html).toMatch(/\[style\*="background:#dcebfa"\] \{ background:#[0-9a-f]{6} !important; \}/);
    });

    it("fills the design's buttons with the button colours", async () => {
      const settings = design({ colors: { buttonBackground: "#222222", buttonText: "#FFD700" }, content: { ctas } });
      const html = await render(settings, designContentVariables(settings));
      expect(html).toMatch(/background:#222222;color:#ffd700;/);
    });

    it("draws buttons square, as pills, outlined, or small", async () => {
      const square = design({ content: { ctas }, buttons: { shape: "square" } });
      expect(await render(square, designContentVariables(square))).toMatch(/border-radius:0px;[^>]*>\s*Requests/);

      const pill = design({ content: { ctas }, buttons: { shape: "pill", style: "outline", size: "small" } });
      const html = await render(pill, designContentVariables(pill));
      expect(html).toMatch(/border:1px solid #c31d4c;border-radius:999px/);
      expect(html).toMatch(/font-size:13px;[^"]*padding:6px 13px;/);
    });

    it("colours links in the notes with the link colour", async () => {
      const settings = design({ colors: { link: "#0B5394" }, content: { intro: "[Requests](https://requests.example)" } });
      const html = await render(settings, designContentVariables(settings));
      expect(html).toContain('href="https://requests.example" style="color:#0b5394;');
      expect(html).toMatch(/\[style\*="color:#0b5394"\] \{ color:#[0-9a-f]{6} !important; \}/);
    });
  });

  it("keeps notes left-aligned by default", () => {
    expect(DEFAULT_DESIGN_SETTINGS.content).toMatchObject({ introAlign: "left", footerAlign: "left" });
  });

  describe("buttons", () => {
    const ctas = [{ label: "Request something", url: "https://requests.example" }];
    const sourceButtons = [
      { label: "Watch on Plex", url: "https://plex.example", kinds: ["movie", "tv_episode", "tv_season"] },
      { label: "Read on BookLore", url: "https://books.example", kinds: ["book"] },
    ];
    const context = {
      ctas,
      introText: "Hello there",
      footerNote: "See you soon",
      sourceButtons,
      sourceLinksByContentType: { movie: "https://plex.example", book: "https://books.example" },
    };
    const order = (html: string, ...markers: string[]) => markers.map((marker) => html.indexOf(marker));
    const ascending = (positions: number[]) => positions.every((pos, i) => pos > -1 && (i === 0 || pos > positions[i - 1]!));

    it("puts your buttons after the intro, and a button per source after the items, by default", async () => {
      const html = await render(DEFAULT_DESIGN_SETTINGS, context);
      expect(ascending(order(html, "Hello there", "Request something", "A Movie", "A Book", "Watch on Plex", "See you soon"))).toBe(true);
      expect(html).toContain('href="https://plex.example"');
      expect(html).toContain("Read on BookLore");
    });

    it("can put your buttons above the intro or at the very end", async () => {
      const before = await render(design({ content: { ctaPlacement: "beforeIntro" } }), context);
      expect(ascending(order(before, "Weekly Digest", "Request something", "Hello there"))).toBe(true);
      const end = await render(design({ content: { ctaPlacement: "end" } }), context);
      expect(ascending(order(end, "Hello there", "A Book", "See you soon", "Request something"))).toBe(true);
    });

    it("puts each source's button under the sections it provides", async () => {
      const html = await render(
        design({ sections: { groupByType: true, order: ["movie", "book"] }, content: { sourceButtons: { placement: "sections" } } }),
        context,
      );
      expect(ascending(order(html, ">Movies<", "A Movie", "Watch on Plex", ">Books<", "A Book", "Read on BookLore"))).toBe(true);
    });

    it("puts source buttons near the top, or leaves them out", async () => {
      const top = await render(design({ content: { sourceButtons: { placement: "top" } } }), context);
      expect(ascending(order(top, "Request something", "Watch on Plex", "A Movie"))).toBe(true);
      const off = await render(design({ content: { sourceButtons: { enabled: false } } }), context);
      expect(off).not.toContain("Watch on Plex");
    });

    it("outlines source buttons by default, and fills them if the design says so", async () => {
      const colors = { buttonBackground: "#222222", buttonText: "#FFD700" };
      // The Watch on Plex button's markup, from its table to its label.
      const watchOnPlex = (html: string) => {
        const link = html.indexOf('href="https://plex.example"');
        return html.slice(html.lastIndexOf("<table", link), html.indexOf("Watch on Plex", link));
      };
      const outlined = watchOnPlex(await render(design({ colors }), context));
      expect(outlined).toContain("border:1px solid #222222");
      expect(outlined).not.toContain("background:#222222");
      const filled = watchOnPlex(await render(design({ colors, buttons: { sourceStyle: "filled" } }), context));
      expect(filled).toMatch(/background:#222222;color:#ffd700;/);
      expect(filled).not.toContain("border:1px solid");
    });

    it("renders no button markup when there are none", async () => {
      const html = await render(DEFAULT_DESIGN_SETTINGS);
      expect(html).not.toContain("Watch on");
    });
  });

  it("adds a Most watched section from the popular pool", async () => {
    const popular = item({ title: "Everyone Watched This" });
    const html = await render(design({ sections: { mostWatched: { enabled: true, count: 3 } } }), {
      popularItems: [popular],
    });
    expect(html).toContain(">Most watched<");
    expect(html).toContain("Everyone Watched This");
  });

  it("inlines custom CSS, with anything that could break out of the style block removed", async () => {
    const css = "table { letter-spacing: 1px; } </mj-style><mj-raw>{{newsletterName}}";
    const mjml = buildDesignMjml(design({ customCss: css }));
    expect(mjml).not.toContain("</mj-style><");
    expect(mjml).not.toContain("{{newsletterName}}</mj-style>");
    const html = await render(design({ customCss: css }));
    expect(html).toMatch(/style="[^"]*letter-spacing: 1px/);
  });

  it("escapes item text in every layout", async () => {
    const nasty = item({ title: "<script>alert(1)</script>" });
    for (const layout of ["cards", "compact", "grid"] as const) {
      const html = await render(design({ layout }), { items: [nasty] });
      expect(html).not.toContain("<script>alert(1)</script>");
      expect(html).toContain("&lt;script&gt;");
    }
  });
});

describe("logo", () => {
  const logo = { src: "cid:logo@latestarr", width: 120 };
  const uploaded = { source: "upload", imageId: "image-1" };

  it("adds nothing to a design without one", () => {
    expect(buildDesignMjml(DEFAULT_DESIGN_SETTINGS)).not.toContain("{{logo}}");
  });

  it("shows the logo above the name, linked, at its width", async () => {
    const html = await render(design({ logo: { ...uploaded, align: "center" } }), {
      logo: { ...logo, href: "https://plex.example.com/?a=1&b=2" },
    });
    expect(html).toContain(
      '<a href="https://plex.example.com/?a&#x3D;1&amp;b&#x3D;2" target="_blank" rel="noopener" style="text-decoration:none;"><img class="latestarr-logo" src="cid:logo@latestarr" width="120" alt="Weekly Digest"',
    );
    expect(html).toContain("max-width:120px;height:auto;");
    expect(html).toMatch(/text-align:center;[^>]*><a href="https:\/\/plex/);
    expect(html.indexOf("latestarr-logo")).toBeLessThan(html.indexOf(">Weekly Digest</div>"));
    expect(html).toContain(">Weekly Digest</div>");
  });

  it("can replace the name, which shows again when the logo couldn't be loaded", async () => {
    const settings = design({ logo: { ...uploaded, placement: "replace" } });
    const html = await render(settings, { logo: { ...logo, alt: "Our <server>" } });
    expect(html).toContain('alt="Our &lt;server&gt;"');
    expect(html).not.toContain(">Weekly Digest</div>");

    const without = await render(settings);
    expect(without).not.toContain("latestarr-logo");
    expect(without).toContain(">Weekly Digest</div>");
  });

  it("swaps in the dark-mode version in dark mode, kept from Outlook", async () => {
    const settings = design({ logo: { ...uploaded, darkImageId: "image-2" } });
    expect(buildDesignMjml(DEFAULT_DESIGN_SETTINGS)).not.toContain("latestarr-logo-dark");
    const html = await render(settings, { logo: { ...logo, darkSrc: "cid:logo-dark@latestarr", darkWidth: 90 } });
    expect(html).toContain('class="latestarr-logo-light" src="cid:logo@latestarr"');
    expect(html).toContain(
      '<!--[if !mso]><!--><img class="latestarr-logo-dark" src="cid:logo-dark@latestarr" width="90" alt="Weekly Digest" style="display:none;',
    );
    expect(html).toMatch(/@media \(prefers-color-scheme: dark\) \{[^}]*[\s\S]*\.latestarr-logo-light \{ display:none !important; \}/);
    expect(html).toContain("[data-ogsc] .latestarr-logo-dark { display:inline-block !important; }");
  });

  it("is available to code designs as {{logo}}", async () => {
    const html = await renderMjmlTemplate("<mj-section><mj-column><mj-text>{{logo}}</mj-text></mj-column></mj-section>", {
      newsletterName: "Weekly Digest",
      items: [],
      generatedAt,
      logo: { ...logo, src: 'https://example.com/a".png' },
    });
    expect(html).toContain('src="https://example.com/a&quot;.png"');
  });

  it("only accepts http(s) links and image URLs", () => {
    for (const field of ["url", "darkUrl", "link"]) {
      expect(designSettingsSchema.safeParse({ logo: { [field]: "javascript:alert(1)" } }).success).toBe(false);
    }
    expect(designSettingsSchema.safeParse({ logo: { maxWidth: 1000 } }).success).toBe(false);
  });
});

describe("renderDesignSample", () => {
  it("renders a design with made-up content and inline poster images", async () => {
    const html = await renderDesignSample(design({ sections: { groupByType: true } }));
    expect(html).toContain("Sample newsletter");
    expect(html).toContain("The Quiet Harbour");
    expect(html).toContain("data:image/svg+xml;base64,");
    expect(html).toContain(">Audiobooks<");
  });

  // #362: so the design editor can show it.
  it("has enough books for a limit of one to show how many more", async () => {
    const html = await renderDesignSample(design({ sections: { limit: 1 } }));
    expect(html).toContain("+ 1 more book &rarr;");
  });
});

// Code designs keep the markup they were written with, so one saved before
// 0.14.0 still draws its faintest text in the old faded shade (#9c8290 on
// the Default colours), which #499 stopped using. Its dark-mode rule stays.
describe("dark mode for code designs saved before 0.14.0", () => {
  it("still lightens the old faded shade", () => {
    const head = expandDarkModeMarker(DARK_MODE_MARKER, DEFAULT_DESIGN_SETTINGS);
    expect(head).toContain('[style*="color:#9c8290"], [style*="color: #9c8290"] { color:#baa8b1 !important; }');
    expect(head).toContain('[data-ogsc] [style*="color:#9c8290"], [data-ogsc] [style*="color: #9c8290"] { color:#baa8b1 !important; }');
  });

  it("works out the old shade from a custom palette", () => {
    const settings = designSettingsSchema.parse({ colors: { muted: "#336699", background: "#ffffff" } });
    const head = expandDarkModeMarker(DARK_MODE_MARKER, settings);
    // 70% Secondary text, 30% background: what 0.13.x used.
    expect(head).toContain('[style*="color:#7094b8"]');
  });

  it("leaves designs made with options as they are", () => {
    expect(buildDesignMjml(DEFAULT_DESIGN_SETTINGS)).not.toContain("#9c8290");
  });
});

