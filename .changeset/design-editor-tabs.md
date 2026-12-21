---
"@latestarr/web": minor
---

**Changed:** the design editor is easier to find your way around (#498).

- **Three tabs:** **Look** (colours, font and top edge, logo, layout, buttons, custom CSS), **Content** (intro, notice, footer note, wording) and **Sections** (item details, grouping and order). Each tab fits on a screen, with the preview beside it.
- **One Colours panel.** The four main colours come first, then every colour worked out from them (top edge, buttons, type labels, links, counts), each saying what it follows until you change it. Button and top edge colours moved here from their own panels.
- **A new colour picker.** Click a swatch for a saturation and brightness area, a hue slider, the design's own colours, your recent colours, and **Pick from screen** where the browser has an eyedropper (Chrome and Edge). It works by keyboard too. The hex box stays.
- **Contrast beside every colour:** "Aa 5.8:1", marked when text in that colour would be hard to read (under 4.5:1).
- **A formatting toolbar** on the intro, notice and footer note: bold, italic, link and list, with Ctrl+B, Ctrl+I and Ctrl+K. Alignment is a set of buttons on the same toolbar, and the Markdown hint is said once.
- Smaller fixes: the Wording panel's summary says "Dates: Sep 29, 2026 style" instead of looking like a date; the date range example matches the sample preview; "Most items per section" says it takes 1 to 100.

<details><summary>Technical details</summary>

- New `components/colour-field.tsx` (`ColourField`, `ContrastChip`), using the existing Radix popover. Recent colours are kept in `localStorage` (`latestarr.recentColours`, up to 8).
- `lib/colour.ts` gains `hexToHsv` and `hsvToHex`.
- No settings or API changes: saved designs are untouched.

</details>
