---
"@latestarr/web": minor
---

**Changed:** the design editor is easier to find your way around (#498).

- **A list of the email's parts,** in the order the email shows them: top edge, logo, title, intro, notice, sections, most watched, buttons, footer note. Colours, font and items are above it, and custom CSS below. Each row says what's set, and one part opens at a time with the preview beside it.
- **A warning on the row** when something in it needs a look, such as text that's hard to read, or a button that has to be finished before you can save.
- **One Colours part.** The four main colours come first, then the ones you've changed. The rest are folded away, each saying what it follows until you change it. A part with its own colours, such as Buttons, shows the same ones too.
- **Section order and names are one list,** in Sections.
- **A new colour picker.** Click a swatch for a saturation and brightness area, a hue slider, the design's own colours, your recent colours, and **Pick from screen** where the browser has an eyedropper (Chrome and Edge). It works by keyboard too. The hex box stays.
- **Contrast beside every colour:** "Aa 5.8:1", marked when text in that colour would be hard to read (under 4.5:1).
- **A formatting toolbar** on the intro, notice and footer note: bold, italic, link and list, with Ctrl+B, Ctrl+I and Ctrl+K. Alignment is a set of buttons on the same toolbar, and the Markdown hint is said once.
- Smaller fixes: the date range example matches the sample preview; "Most items per section" says it takes 1 to 100.

<details><summary>Technical details</summary>

- New `components/design-parts.tsx` (the list and the open part). A design that's edited as code keeps its panels beside the code.
- New `components/colour-field.tsx` (`ColourField`, `ContrastChip`), using the existing Radix popover. Recent colours are kept in `localStorage` (`latestarr.recentColours`, up to 8).
- `lib/colour.ts` gains `hexToHsv` and `hsvToHex`.
- No settings or API changes: saved designs are untouched.

</details>
