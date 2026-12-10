---
"@latestarr/server": patch
---

**Improved:** Custom CSS no longer stops dark mode for the parts it styles. A design whose custom CSS styled, say, the count bubbles kept their light colours in a dark-mode email app, while the rest of the email turned dark.

<details>
<summary>Technical details</summary>

- Custom CSS is inlined with juice, which rewrites the whole `style` attribute of each element it touches as `color: #0b5394;` with spaces. The dark-mode rules match inline colours by value (`[style*="color:#0b5394"]`), so they missed those elements. With custom CSS, or in a design switched to code, each `[style*="prop:value"]` selector now also matches `prop: value`. Designs without custom CSS render exactly as before.

</details>
