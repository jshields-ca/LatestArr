---
"@latestarr/server": patch
"@latestarr/web": patch
---

**Changed:** easier-to-read small text in emails (#499), and help for Gmail's phone apps in dark mode (#384). The Default design otherwise looks the same.

- Dates, "and 3 more", "From the library" and the footer now read at 4.5:1 or better (WCAG AA). On the Default design they use Secondary text (#7c5a68 in place of #9c8290, which was 3.5:1). A custom design keeps its fainter shade wherever that already passes.
- The date line under each item is shorter, so it no longer wraps mid-date on a phone: "Added Dec 20 · Out Jun 4, 2026".
- Type badges (Movie, Ebook, "3 new episodes") are 12px, up from 11px.
- The design editor warns when a logo looks like dark lettering on a transparent background and has no dark mode version, and a dark design's hint now says Gmail's iPhone app may still turn it light.
- The README's known-gaps line now says what Gmail's apps do and what to avoid in a custom design.

<details><summary>Technical details</summary>

- `render/design.ts`: the palette's `subtle` colour is Secondary text faded 30% only when that clears 4.5:1 on both the card and the page tint, otherwise Secondary text itself. The hand-tuned `#9c8290` is gone, and the dark-mode rule for `subtle` is left out when it's the same colour as Secondary text. `default-design.snapshot.test.ts` was updated on purpose.
- New item variables `{{addedAtShort}}` ("Dec 20") and `{{releaseDateShort}}` ("Jun 4, 2026"), following the design's date order, for code designs too. `{{addedAtFormatted}}` and `{{releaseDateFormatted}}` are unchanged.
- The logo check (`lib/logo-tone.ts`) samples the image on a 64px canvas in the browser. A logo URL on a site that doesn't allow cross-origin reads can't be checked, so it gets no warning.

</details>
