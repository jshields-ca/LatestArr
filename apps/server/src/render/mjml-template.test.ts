import type { NewItem } from "@latestarr/adapter-core";
import { describe, expect, it } from "vitest";
import { renderMjmlTemplate } from "./mjml-template.js";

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

const MJML_SOURCE = `
<mjml>
  <mj-body>
    <mj-section>
      <mj-column>
        <mj-text font-size="24px">{{newsletterName}} — Custom</mj-text>
        {{#each items}}
        <mj-text>{{title}}</mj-text>
        {{/each}}
      </mj-column>
    </mj-section>
  </mj-body>
</mjml>
`;

// Code scanning: a code design is a template an editor writes. The known
// ways from a Handlebars template to running code go through an object's
// prototype, which Handlebars refuses.
describe("a code design can't reach past its data", () => {
  const context = { newsletterName: "N", items: [], generatedAt: new Date("2026-01-15T12:00:00Z"), lookbackDays: 7 };
  const g = globalThis as { latestarrPwned?: unknown };

  // Fails on 4.7 even without the pin (constructor is always refused), and
  // stays here so a change that let it through would show.
  it("can't run code through constructor (the CVE-2019-19919 chain)", async () => {
    const payload = `<mj-section><mj-column><mj-text>
{{#with "s" as |string|}}{{#with "e"}}{{#with split as |conslist|}}{{this.pop}}{{this.push (lookup string.sub "constructor")}}{{this.pop}}{{#with string.split as |codelist|}}{{this.pop}}{{this.push "globalThis.latestarrPwned = 1;"}}{{this.pop}}{{#each conslist}}{{#with (string.sub.apply 0 codelist)}}{{this}}{{/with}}{{/each}}{{/with}}{{/with}}{{/with}}{{/with}}
</mj-text></mj-column></mj-section>`;
    await renderMjmlTemplate(payload, context).catch(() => undefined);
    expect(g.latestarrPwned).toBeUndefined();
  });

  it("gets nothing from constructor or __proto__", async () => {
    const html = await renderMjmlTemplate(
      `<mj-section><mj-column><mj-text>[{{constructor}}][{{newsletterName.constructor}}][{{lookup this "__proto__"}}][{{lookup newsletterName "constructor"}}]</mj-text></mj-column></mj-section>`,
      context,
    );
    expect(html).toContain("[][][][]");
    expect(html).not.toMatch(/function|native code/);
  });

  // These two print "[object Object]" and "function toString() { [native
  // code] }" with the guard off, so they show it's on.
  it("gets nothing from a value's prototype methods", async () => {
    const html = await renderMjmlTemplate(
      `<mj-section><mj-column><mj-text>[{{newsletterName.toUpperCase}}][{{lookup newsletterName "toString"}}]</mj-text></mj-column></mj-section>`,
      context,
    );
    expect(html).toContain("[][]");
    expect(html).not.toMatch(/object Object|native code/i);
  });
});

describe("renderMjmlTemplate", () => {
  it("substitutes Handlebars tokens in the MJML source before compiling to HTML", async () => {
    const html = await renderMjmlTemplate(MJML_SOURCE, {
      newsletterName: "Weekly Digest",
      items: [item({ title: "A Movie" }), item({ title: "Another Movie" })],
      generatedAt: new Date("2026-01-20T12:00:00Z"),
    });

    expect(html).toContain("<!doctype html");
    expect(html).toContain("Weekly Digest — Custom");
    expect(html).toContain("A Movie");
    expect(html).toContain("Another Movie");
  });

  it("HTML-escapes item text so a malicious title can't inject markup", async () => {
    const html = await renderMjmlTemplate(MJML_SOURCE, {
      newsletterName: "Weekly Digest",
      items: [item({ title: "<script>alert(1)</script>" })],
      generatedAt: new Date("2026-01-20T12:00:00Z"),
    });

    expect(html).not.toContain("<script>alert(1)</script>");
    expect(html).toContain("&lt;script&gt;");
  });

  it("still returns best-effort HTML for a malformed MJML template instead of throwing", async () => {
    const malformed = `<mjml><mj-body><mj-section><mj-column><mj-not-a-real-tag/></mj-column></mj-section></mj-body></mjml>`;

    const html = await renderMjmlTemplate(malformed, {
      newsletterName: "Weekly Digest",
      items: [],
      generatedAt: new Date("2026-01-20T12:00:00Z"),
    });

    expect(typeof html).toBe("string");
  });

  it("wraps a bare fragment with no <mjml> root instead of throwing (a template saved before its first design load)", async () => {
    const bareFragment = `<mj-section><mj-column><mj-text>{{newsletterName}}</mj-text></mj-column></mj-section>`;

    const html = await renderMjmlTemplate(bareFragment, {
      newsletterName: "Weekly Digest",
      items: [],
      generatedAt: new Date("2026-01-20T12:00:00Z"),
    });

    expect(html).toContain("<!doctype html");
    expect(html).toContain("Weekly Digest");
  });
});

const MEDIA_LIST_MJML = `
<mjml>
  <mj-body>
    <mj-section>
      <mj-column>
        {{#mediaList contentType="movie" sort="added" count="2"}}
        <mj-text>{{title}}</mj-text>
        {{/mediaList}}
      </mj-column>
    </mj-section>
  </mj-body>
</mjml>
`;

const CARD_MJML = `
<mjml>
  <mj-body>
    <mj-section>
      <mj-column>
        <mj-raw>
        {{#mediaList contentType="movie" sort="added" count="5"}}
        <table><tr>
        {{#if posterUrl}}<td><img src="{{posterUrl}}" alt="{{title}} cover art" /></td>{{/if}}
        <td>{{title}} {{#if runtimeFormatted}}{{runtimeFormatted}}{{/if}}{{#if rating}} · {{rating}}{{/if}}</td>
        </tr></table>
        {{/mediaList}}
        </mj-raw>
      </mj-column>
    </mj-section>
  </mj-body>
</mjml>
`;

describe("poster and metadata fields on rendered items", () => {
  it("exposes posterUrl, a formatted runtime, and a formatted rating to the template", async () => {
    const html = await renderMjmlTemplate(CARD_MJML, {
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

  it("omits the poster image entirely when an item has no posterUrl", async () => {
    const html = await renderMjmlTemplate(CARD_MJML, {
      newsletterName: "Weekly Digest",
      items: [item({ title: "No Poster Movie" })],
      generatedAt: new Date("2026-01-20T12:00:00Z"),
    });

    expect(html).not.toContain("<img");
    expect(html).toContain("No Poster Movie");
  });

  it("formats a runtime under an hour as minutes only", async () => {
    const html = await renderMjmlTemplate(CARD_MJML, {
      newsletterName: "Weekly Digest",
      items: [item({ title: "Short Film", runtimeMinutes: 45 })],
      generatedAt: new Date("2026-01-20T12:00:00Z"),
    });

    expect(html).toContain("45m");
    expect(html).not.toContain("0h");
  });
});

// Mirrors the shape the old drag-and-drop editor's media-list block
// exported, which migrated code designs still contain (one <mj-raw> pair per rendered item, nested right
// inside the {{#mediaList}}/{{/mediaList}} block), rather than hand-writing
// a fixture that's already careful to wrap things correctly — this is the
// regression guard for a real bug: MJML's compiler silently drops a bare
// <table> placed directly under <mj-column> (it isn't one of MJML's own
// recognized component tags there) instead of raising an error under
// "soft" validation, so the previous, unwrapped version of this markup
// compiled without any thrown error yet produced a template that rendered
// with an empty section in the actually-sent email.
const UNWRAPPED_TABLE_MJML = `
<mjml>
  <mj-body>
    <mj-section>
      <mj-column>
        {{#mediaList contentType="movie" sort="added" count="5"}}
        <table><tr><td>{{title}}</td></tr></table>
        {{/mediaList}}
      </mj-column>
    </mj-section>
  </mj-body>
</mjml>
`;

const MJ_RAW_WRAPPED_TABLE_MJML = UNWRAPPED_TABLE_MJML.replace(
  "<table><tr><td>{{title}}</td></tr></table>",
  "<mj-raw><table><tr><td>{{title}}</td></tr></table></mj-raw>",
);

describe("mediaList output must survive real MJML compilation, not just look right pre-compile", () => {
  it("silently drops a <table> placed directly under <mj-column> with no thrown error (the bug)", async () => {
    const html = await renderMjmlTemplate(UNWRAPPED_TABLE_MJML, {
      newsletterName: "Weekly Digest",
      items: [item({ title: "Ghost Movie" })],
      generatedAt: new Date("2026-01-20T12:00:00Z"),
    });

    expect(html).not.toContain("Ghost Movie");
  });

  it("passes the <table> through untouched once it's wrapped in <mj-raw> (the fix)", async () => {
    const html = await renderMjmlTemplate(MJ_RAW_WRAPPED_TABLE_MJML, {
      newsletterName: "Weekly Digest",
      items: [item({ title: "Real Movie" })],
      generatedAt: new Date("2026-01-20T12:00:00Z"),
    });

    expect(html).toContain("Real Movie");
  });
});

describe("the mediaList block helper", () => {
  it("filters the 'added' pool by content type and truncates to count", async () => {
    const html = await renderMjmlTemplate(MEDIA_LIST_MJML, {
      newsletterName: "Weekly Digest",
      items: [
        item({ title: "Movie One", kind: "movie" }),
        item({ title: "A Show", kind: "tv_episode" }),
        item({ title: "Movie Two", kind: "movie" }),
        item({ title: "Movie Three", kind: "movie" }),
      ],
      generatedAt: new Date("2026-01-20T12:00:00Z"),
    });

    expect(html).toContain("Movie One");
    expect(html).toContain("Movie Two");
    expect(html).not.toContain("Movie Three");
    expect(html).not.toContain("A Show");
  });

  it("reads from the popularItems pool when sort is mostWatched", async () => {
    const mostWatchedMjml = MEDIA_LIST_MJML.replace('sort="added"', 'sort="mostWatched"');

    const html = await renderMjmlTemplate(mostWatchedMjml, {
      newsletterName: "Weekly Digest",
      items: [item({ title: "Recently Added Movie", kind: "movie" })],
      popularItems: [item({ title: "Most Watched Movie", kind: "movie" })],
      generatedAt: new Date("2026-01-20T12:00:00Z"),
    });

    expect(html).toContain("Most Watched Movie");
    expect(html).not.toContain("Recently Added Movie");
  });

  it("renders nothing for a content type with no matches instead of throwing", async () => {
    const html = await renderMjmlTemplate(MEDIA_LIST_MJML, {
      newsletterName: "Weekly Digest",
      items: [item({ title: "A Show", kind: "tv_episode" })],
      generatedAt: new Date("2026-01-20T12:00:00Z"),
    });

    expect(html).not.toContain("A Show");
  });
});

describe("the mediaList block helper's showAll variant", () => {
  it("ignores count entirely and renders every matching item when showAll is true", async () => {
    const mjml = MEDIA_LIST_MJML.replace('count="2"', 'count="2" showAll="true"');

    const html = await renderMjmlTemplate(mjml, {
      newsletterName: "Weekly Digest",
      items: [
        item({ title: "Movie One", kind: "movie" }),
        item({ title: "Movie Two", kind: "movie" }),
        item({ title: "Movie Three", kind: "movie" }),
      ],
      generatedAt: new Date("2026-01-20T12:00:00Z"),
    });

    expect(html).toContain("Movie One");
    expect(html).toContain("Movie Two");
    expect(html).toContain("Movie Three");
  });
});

describe("the mediaList block helper's count handling", () => {
  it("treats a non-numeric count (e.g. an 'all' sentinel) as unbounded, same as showAll", async () => {
    // The old drag-and-drop editor never wrote a literal count="all" (it used
    // the showAll="true" hash arg instead — see the "showAll variant"
    // describe block above), but the helper's own count coercion already
    // falls back to "show everything" for any non-numeric count, so this
    // is a plain regression guard on that fallback rather than a feature
    // this PR added.
    const mjml = MEDIA_LIST_MJML.replace('count="2"', 'count="all"');

    const html = await renderMjmlTemplate(mjml, {
      newsletterName: "Weekly Digest",
      items: [
        item({ title: "Movie One", kind: "movie" }),
        item({ title: "Movie Two", kind: "movie" }),
        item({ title: "Movie Three", kind: "movie" }),
      ],
      generatedAt: new Date("2026-01-20T12:00:00Z"),
    });

    expect(html).toContain("Movie One");
    expect(html).toContain("Movie Two");
    expect(html).toContain("Movie Three");
  });
});

describe("the ifAnyItems block helper", () => {
  // Backs the old editor's "All New (This Period)" block, still in migrated designs: a heading
  // wrapped in {{#ifAnyItems}} right above a {{#mediaList}} call with the
  // same contentType/sort, so the heading disappears along with an empty
  // list instead of sitting above nothing.
  const IF_ANY_ITEMS_MJML = `
<mjml>
  <mj-body>
    <mj-section>
      <mj-column>
        {{#ifAnyItems contentType="movie" sort="added"}}
        <mj-text>Movies heading</mj-text>
        {{/ifAnyItems}}
      </mj-column>
    </mj-section>
  </mj-body>
</mjml>
`;

  it("renders its block when the filtered pool has at least one match", async () => {
    const html = await renderMjmlTemplate(IF_ANY_ITEMS_MJML, {
      newsletterName: "Weekly Digest",
      items: [item({ title: "A Movie", kind: "movie" })],
      generatedAt: new Date("2026-01-20T12:00:00Z"),
    });

    expect(html).toContain("Movies heading");
  });

  it("renders nothing when the filtered pool is empty", async () => {
    const html = await renderMjmlTemplate(IF_ANY_ITEMS_MJML, {
      newsletterName: "Weekly Digest",
      items: [item({ title: "A Show", kind: "tv_episode" })],
      generatedAt: new Date("2026-01-20T12:00:00Z"),
    });

    expect(html).not.toContain("Movies heading");
  });

  it("reads from popularItems instead of items when sort is mostWatched", async () => {
    const mjml = IF_ANY_ITEMS_MJML.replace('sort="added"', 'sort="mostWatched"');

    const emptyHtml = await renderMjmlTemplate(mjml, {
      newsletterName: "Weekly Digest",
      items: [item({ title: "A Movie", kind: "movie" })],
      popularItems: [],
      generatedAt: new Date("2026-01-20T12:00:00Z"),
    });
    expect(emptyHtml).not.toContain("Movies heading");

    const populatedHtml = await renderMjmlTemplate(mjml, {
      newsletterName: "Weekly Digest",
      items: [],
      popularItems: [item({ title: "A Movie", kind: "movie" })],
      generatedAt: new Date("2026-01-20T12:00:00Z"),
    });
    expect(populatedHtml).toContain("Movies heading");
  });
});

// Mirrors what the old drag-and-drop editor's "All New (This Period)"
// composite block actually exports: one {{#ifAnyItems}}-gated heading +
// {{#mediaList ... showAll="true"}} pair per content kind, all sharing the
// same lookback-scoped `items` pool. This is the end-to-end regression
// guard that kinds with matches are grouped under their own heading and
// kinds with none are skipped entirely — not just each helper in isolation.
const ALL_NEW_MJML = `
<mjml>
  <mj-body>
    <mj-section>
      <mj-column>
        {{#ifAnyItems contentType="movie" sort="added"}}<mj-text>Movies</mj-text>{{/ifAnyItems}}
        {{#mediaList contentType="movie" sort="added" count="5" showAll="true"}}<mj-text>{{title}}</mj-text>{{/mediaList}}
        {{#ifAnyItems contentType="game" sort="added"}}<mj-text>Games</mj-text>{{/ifAnyItems}}
        {{#mediaList contentType="game" sort="added" count="5" showAll="true"}}<mj-text>{{title}}</mj-text>{{/mediaList}}
      </mj-column>
    </mj-section>
  </mj-body>
</mjml>
`;

describe("the All New (This Period) composite block's exported shape", () => {
  it("groups every matching item under its kind's heading and shows all of them, uncapped", async () => {
    const html = await renderMjmlTemplate(ALL_NEW_MJML, {
      newsletterName: "Weekly Digest",
      items: [
        item({ title: "Movie One", kind: "movie" }),
        item({ title: "Movie Two", kind: "movie" }),
        item({ title: "Movie Three", kind: "movie" }),
        item({ title: "Movie Four", kind: "movie" }),
        item({ title: "Movie Five", kind: "movie" }),
        item({ title: "Movie Six", kind: "movie" }),
      ],
      generatedAt: new Date("2026-01-20T12:00:00Z"),
    });

    expect(html).toContain("Movies");
    for (const title of ["Movie One", "Movie Two", "Movie Three", "Movie Four", "Movie Five", "Movie Six"]) {
      expect(html).toContain(title);
    }
    expect(html).not.toContain("Games");
  });

  it("omits a content kind's heading entirely when nothing matches it this period", async () => {
    const html = await renderMjmlTemplate(ALL_NEW_MJML, {
      newsletterName: "Weekly Digest",
      items: [item({ title: "Movie One", kind: "movie" })],
      generatedAt: new Date("2026-01-20T12:00:00Z"),
    });

    expect(html).toContain("Movies");
    expect(html).toContain("Movie One");
    expect(html).not.toContain("Games");
  });
});

describe("the mediaList block helper's order=\"random\" variant", () => {
  it("still renders exactly `count` items, just not necessarily the first ones", async () => {
    const mjml = MEDIA_LIST_MJML.replace('count="2"', 'count="2" order="random"');

    const html = await renderMjmlTemplate(mjml, {
      newsletterName: "Weekly Digest",
      items: [
        item({ title: "Movie One", kind: "movie" }),
        item({ title: "Movie Two", kind: "movie" }),
        item({ title: "Movie Three", kind: "movie" }),
      ],
      generatedAt: new Date("2026-01-20T12:00:00Z"),
    });

    const renderedCount = ["Movie One", "Movie Two", "Movie Three"].filter((title) =>
      html.includes(title),
    ).length;
    expect(renderedCount).toBe(2);
  });
});

describe("the mediaList block helper's emptyFallback variant", () => {
  const FALLBACK_MJML = `
<mjml>
  <mj-body>
    <mj-section>
      <mj-column>
        {{#mediaList contentType="game" sort="added" count="5" emptyFallback="random" fallbackCount="2"}}
        <mj-text>{{title}}{{#if isFallback}} (suggested){{/if}}</mj-text>
        {{/mediaList}}
      </mj-column>
    </mj-section>
  </mj-body>
</mjml>
`;

  it("substitutes random items from fallbackItems when the normal pool is empty", async () => {
    const html = await renderMjmlTemplate(FALLBACK_MJML, {
      newsletterName: "Weekly Digest",
      items: [],
      fallbackItems: [
        item({ title: "Old Game One", kind: "game" }),
        item({ title: "Old Game Two", kind: "game" }),
        item({ title: "Old Game Three", kind: "game" }),
      ],
      generatedAt: new Date("2026-01-20T12:00:00Z"),
    });

    const renderedCount = ["Old Game One", "Old Game Two", "Old Game Three"].filter((title) =>
      html.includes(title),
    ).length;
    expect(renderedCount).toBe(2);
    expect(html).toContain("(suggested)");
  });

  it("does not use the fallback pool when the normal pool already has items", async () => {
    const html = await renderMjmlTemplate(FALLBACK_MJML, {
      newsletterName: "Weekly Digest",
      items: [item({ title: "New Game", kind: "game" })],
      fallbackItems: [item({ title: "Old Game", kind: "game" })],
      generatedAt: new Date("2026-01-20T12:00:00Z"),
    });

    expect(html).toContain("New Game");
    expect(html).not.toContain("Old Game");
    expect(html).not.toContain("(suggested)");
  });

  it("renders nothing when both the normal and fallback pools are empty", async () => {
    const html = await renderMjmlTemplate(FALLBACK_MJML, {
      newsletterName: "Weekly Digest",
      items: [],
      fallbackItems: [],
      generatedAt: new Date("2026-01-20T12:00:00Z"),
    });

    expect(html).not.toContain("(suggested)");
  });

  const LINK_MJML = `
<mjml>
  <mj-body>
    <mj-section>
      <mj-column>
        {{#mediaList contentType="game" sort="added" count="5" emptyFallback="link" fallbackLinkLabel="Browse RomM"}}
        <mj-text>{{title}}</mj-text>
        {{/mediaList}}
      </mj-column>
    </mj-section>
  </mj-body>
</mjml>
`;

  it("renders a link to the source when emptyFallback is link and a source URL is known", async () => {
    const html = await renderMjmlTemplate(LINK_MJML, {
      newsletterName: "Weekly Digest",
      items: [],
      sourceLinksByContentType: { game: "http://romm.local:3000" },
      generatedAt: new Date("2026-01-20T12:00:00Z"),
    });

    expect(html).toContain('href="http://romm.local:3000"');
    expect(html).toContain("Browse RomM");
  });

  it("renders nothing when emptyFallback is link but no source URL is known for that content type", async () => {
    const html = await renderMjmlTemplate(LINK_MJML, {
      newsletterName: "Weekly Digest",
      items: [],
      generatedAt: new Date("2026-01-20T12:00:00Z"),
    });

    expect(html).not.toContain("<a href");
  });
});

describe("releaseDateFormatted and contentLabel on rendered items", () => {
  const CARD_WITH_DETAILS_MJML = `
<mjml>
  <mj-body>
    <mj-section>
      <mj-column>
        {{#mediaList contentType="book" sort="added" count="5"}}
        <mj-text>{{title}} {{#if contentLabel}}[{{contentLabel}}]{{/if}} - Added {{addedAtFormatted}}{{#if releaseDateFormatted}}, released {{releaseDateFormatted}}{{/if}}</mj-text>
        {{/mediaList}}
      </mj-column>
    </mj-section>
  </mj-body>
</mjml>
`;

  it("exposes both a formatted release date and the added date", async () => {
    const html = await renderMjmlTemplate(CARD_WITH_DETAILS_MJML, {
      newsletterName: "Weekly Digest",
      items: [
        item({
          title: "Some Comic",
          kind: "book",
          contentLabel: "Comic",
          releaseDate: new Date("2020-05-01T12:00:00Z"),
        }),
      ],
      generatedAt: new Date("2026-01-20T12:00:00Z"),
    });

    expect(html).toContain("[Comic]");
    expect(html).toContain("released May 1, 2020");
    expect(html).toContain("Added January 15, 2026");
  });

  it("falls back to a kind-based label when the item has no contentLabel", async () => {
    const html = await renderMjmlTemplate(
      `<mjml><mj-body><mj-section><mj-column>
        {{#each items}}<mj-text>{{title}} [{{contentLabel}}]</mj-text>{{/each}}
      </mj-column></mj-section></mj-body></mjml>`,
      {
        newsletterName: "Weekly Digest",
        items: [
          item({ title: "A Movie", kind: "movie" }),
          item({ title: "An Episode", kind: "tv_episode" }),
          item({ title: "A Season", kind: "tv_season" }),
          item({ title: "A Game", kind: "game" }),
        ],
        generatedAt: new Date("2026-01-20T12:00:00Z"),
      },
    );

    expect(html).toContain("[Movie]");
    expect(html).toContain("[TV Episode]");
    expect(html).toContain("[TV Season]");
    expect(html).toContain("[Game]");
  });

  it("prefers an adapter-set contentLabel over the kind fallback", async () => {
    const html = await renderMjmlTemplate(
      `<mjml><mj-body><mj-section><mj-column>
        {{#each items}}<mj-text>{{title}} [{{contentLabel}}]</mj-text>{{/each}}
      </mj-column></mj-section></mj-body></mjml>`,
      {
        newsletterName: "Weekly Digest",
        items: [item({ title: "A Podcast", kind: "audiobook", contentLabel: "Podcast" })],
        generatedAt: new Date("2026-01-20T12:00:00Z"),
      },
    );

    expect(html).toContain("[Podcast]");
    expect(html).not.toContain("[Audiobook]");
  });
});

describe("the summary, grouping, and section helpers", () => {
  const generatedAt = new Date("2026-09-28T12:00:00Z");
  const render = (source: string, items: NewItem[], extra: Record<string, unknown> = {}) =>
    renderMjmlTemplate(`<mjml><mj-body><mj-section><mj-column>${source}</mj-column></mj-section></mj-body></mjml>`, {
      newsletterName: "Weekly Digest",
      items,
      generatedAt,
      ...extra,
    });
  const episode = (n: number, series = "The Daily Show") =>
    item({ id: `${series}-${n}`, title: series, kind: "tv_episode", subtitle: `S31E10${n} - Guest ${n}` });

  it("links a folded row to the season when its episodes share one, else to the show", async () => {
    const linked = (n: number, season: string) => ({
      ...episode(n),
      externalUrl: `ep-${n}`,
      seasonUrl: `season-${season}`,
      seriesUrl: "show",
    });
    const template = `{{#mediaList groupEpisodes="true"}}<mj-text>@@{{externalUrl}}|{{#each episodes}}{{externalUrl}};{{/each}}@@</mj-text>{{/mediaList}}`;
    const rows = async (items: NewItem[]) =>
      [...(await render(template, items)).matchAll(/@@([^@]*)@@/g)].map((m) => m[1]);

    expect(await rows([linked(1, "31"), linked(2, "31")])).toEqual(["season-31|ep-1;ep-2;"]);
    expect(await rows([linked(1, "31"), linked(2, "32")])).toEqual(["show|ep-1;ep-2;"]);
    expect(await rows([{ ...episode(1), externalUrl: "ep-1" }, { ...episode(2), externalUrl: "ep-2" }])).toEqual(["ep-1|ep-1;ep-2;"]);
  });

  it("never lists more than 100, even with no count or showAll", async () => {
    const many = Array.from({ length: 150 }, (_, n) => item({ id: `m${n}`, title: `Film ${n}` }));
    const rows = async (hash: string) =>
      [...(await render(`{{#mediaList ${hash}}}<mj-text>@@{{title}}@@</mj-text>{{/mediaList}}`, many)).matchAll(/@@/g)].length / 2;
    expect(await rows("")).toBe(100);
    expect(await rows('showAll="true"')).toBe(100);
    expect(await rows('count="7"')).toBe(7);
  });

  it("caps the random fallback at 100 too", async () => {
    const library = Array.from({ length: 150 }, (_, n) => item({ id: `l${n}`, title: `Old film ${n}` }));
    const html = await render(
      `{{#mediaList emptyFallback="random" fallbackCount="500"}}<mj-text>@@{{title}}@@</mj-text>{{/mediaList}}`,
      [],
      { fallbackItems: library },
    );
    expect([...html.matchAll(/@@/g)].length / 2).toBe(100);
  });

  it("folds several episodes of one series into one row, keeping the order and listing up to five", async () => {
    const items = [
      episode(1),
      item({ title: "A Movie" }),
      episode(2),
      episode(1, "Futurama"),
      ...[3, 4, 5, 6, 7].map((n) => episode(n)),
    ];
    const html = await render(
      `{{#mediaList groupEpisodes="true"}}<mj-text>@@{{title}}|{{episodeCount}}|{{#each episodes}}{{subtitle}};{{/each}}|{{moreEpisodes}}@@</mj-text>{{/mediaList}}`,
      items,
    );
    const rows = [...html.matchAll(/@@([^@]*)@@/g)].map((m) => m[1]);
    expect(rows).toEqual([
      "The Daily Show|7|S31E101 - Guest 1;S31E102 - Guest 2;S31E103 - Guest 3;S31E104 - Guest 4;S31E105 - Guest 5;|2",
      "A Movie|||",
      "Futurama|||",
    ]);
  });

  it("folds a podcast's new episodes into one row, apart from a TV show of the same name (#511)", async () => {
    const podcastEpisode = (n: number) =>
      item({ id: `p${n}`, title: "The Daily Show", kind: "podcast_episode", subtitle: `Bonus ${n}` });
    const html = await render(
      `{{#mediaList groupEpisodes="true"}}<mj-text>@@{{kind}}|{{episodeCount}}|{{#each episodes}}{{subtitle}};{{/each}}@@</mj-text>{{/mediaList}}`,
      [podcastEpisode(2), episode(1), podcastEpisode(1), episode(2)],
    );
    expect([...html.matchAll(/@@([^@]*)@@/g)].map((m) => m[1])).toEqual([
      "podcast_episode|2|Bonus 2;Bonus 1;",
      "tv_episode|2|S31E101 - Guest 1;S31E102 - Guest 2;",
    ]);
  });

  it("lists a folded row's episodes in season and episode order, whatever order they arrive in", async () => {
    const numbered = (season: number, n: number) =>
      item({ id: `s${season}e${n}`, title: "Severance", kind: "tv_episode", subtitle: `S0${season}E0${n} - Part ${n}` });
    const unnumbered = item({ id: "special", title: "Severance", kind: "tv_episode", subtitle: "Special" });
    const html = await render(
      `{{#mediaList groupEpisodes="true"}}<mj-text>@@{{#each episodes}}{{subtitle}};{{/each}}@@</mj-text>{{/mediaList}}`,
      [numbered(1, 4), unnumbered, numbered(2, 1), numbered(1, 1), numbered(1, 2)],
    );
    expect([...html.matchAll(/@@([^@]*)@@/g)].map((m) => m[1])).toEqual([
      "S01E01 - Part 1;S01E02 - Part 2;S01E04 - Part 4;S02E01 - Part 1;Special;",
    ]);
  });

  it("lists an episode once in a folded row when two servers both have it", async () => {
    const copy = (n: number, server: string) =>
      item({ id: `${server}-${n}`, title: "Severance", kind: "tv_episode", subtitle: `S01E0${n} - Part ${n}`, externalUrl: `${server}-${n}` });
    const html = await render(
      `{{#mediaList groupEpisodes="true"}}<mj-text>@@{{episodeCount}}|{{#each episodes}}{{subtitle}}={{externalUrl}};{{/each}}@@</mj-text>{{/mediaList}}`,
      [copy(1, "plex"), copy(1, "jellyfin"), copy(2, "jellyfin"), copy(2, "plex")],
    );
    expect([...html.matchAll(/@@([^@]*)@@/g)].map((m) => m[1])).toEqual([
      "2|S01E01 - Part 1=plex-1;S01E02 - Part 2=jellyfin-2;",
    ]);
  });

  it("filters on several content types at once", async () => {
    const html = await render(
      `{{#mediaList contentType="tv_episode,tv_season"}}<mj-text>({{title}})</mj-text>{{/mediaList}}{{#ifAnyItems contentType="book,game"}}<mj-text>(books)</mj-text>{{/ifAnyItems}}`,
      [item({ title: "A Movie" }), item({ title: "Ep", kind: "tv_episode" }), item({ title: "Se", kind: "tv_season" })],
    );
    expect(html).toContain("(Ep)");
    expect(html).toContain("(Se)");
    expect(html).not.toContain("(A Movie)");
    expect(html).not.toContain("(books)");
  });

  it("shows a type's section when a source provides it, or when it has items anyway", async () => {
    const source = `{{#ifKindLinked contentType="book"}}<mj-text>(books)</mj-text>{{/ifKindLinked}}`;
    expect(await render(source, [])).not.toContain("(books)");
    expect(await render(source, [], { sourceLinksByContentType: { book: "https://books.example" } })).toContain("(books)");
    expect(await render(source, [item({ kind: "book" })])).toContain("(books)");
  });

  it("gives the date range, the item count, and counts per type, largest first", async () => {
    const source = `<mj-text>[{{periodFormatted}}|{{itemCount}}|{{#each kindCounts}}{{this}};{{/each}}]</mj-text>`;
    const items = [item(), episode(1), episode(2), item({ kind: "tv_season" })];
    expect(await render(source, items, { lookbackDays: 7 })).toContain("[Sep 21 – 28, 2026|4|2 episodes;1 movie;1 season;]");
    expect(await render(source, [], { lookbackDays: 30 })).toContain("[Aug 29 – Sep 28, 2026|0|]");
  });

  // #461: the email showed an Audiobookshelf summary's tags as text.
  it("shows an HTML summary as plain words, in every length", async () => {
    const overview = "<p>A <b>gripping</b> tale.</p><p>Second &amp; last.</p>";
    const html = await render(
      `{{#each items}}<mj-text>@@{{overview}}|{{overviewShort}}|{{overviewLong}}@@</mj-text>{{/each}}`,
      [item({ overview })],
    );
    const [shown] = [...html.matchAll(/@@([^@]*)@@/g)].map((m) => m[1]!);
    expect(shown).toBe("A gripping tale. Second &amp; last.|A gripping tale. Second &amp; last.|A gripping tale. Second &amp; last.");
    expect(html).not.toContain("&lt;p&gt;");
  });

  it("cuts a long overview to about two lines at a word, and leaves a short one alone", async () => {
    const long = "word ".repeat(60).trim();
    const html = await render(`{{#each items}}<mj-text>@@{{overviewShort}}@@</mj-text>{{/each}}`, [
      item({ overview: long }),
      item({ overview: "Short." }),
    ]);
    const [cut, short] = [...html.matchAll(/@@([^@]*)@@/g)].map((m) => m[1]!);
    expect(cut.endsWith("word…")).toBe(true);
    expect(cut.length).toBeLessThanOrEqual(181);
    expect(short).toBe("Short.");
  });
});
