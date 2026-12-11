---
"@latestarr/server": patch
---

**Security:** Cleared GitHub's three moderate advisories for `css-what` ([GHSA-4x64-245j-54h4](https://github.com/advisories/GHSA-4x64-245j-54h4), [GHSA-2xp8-p559-r942](https://github.com/advisories/GHSA-2xp8-p559-r942), [GHSA-9j36-46c5-8qff](https://github.com/advisories/GHSA-9j36-46c5-8qff)). `css-what` reads CSS selectors while newsletters are rendered. In LatestArr, the only selectors it sees come from a design's Custom CSS, which only editors and admins can write. They can already write any CSS they like, so this gave nobody new access. The worst a very unusual selector could do was make that design fail to render. No action is needed beyond updating as usual.

<details>
<summary>Technical details</summary>

- `pnpm.overrides` now sets `css-what` to `^8.1.0`. Before, `mjml-core` pulled in 6.2.2 through `cheerio-select` and 7.0.0 through `svgo`, and neither has a release that allows 8.1 yet. css-what 8 is ESM-only, has the same API, and loads through `require()` on Node 24. `pnpm audit` reports no known vulnerabilities, and the render snapshots haven't changed. The override can go once `cheerio-select` and `svgo` require 8.1 or later themselves.
- Removed the `cross-spawn@7` override from 0.13.2. ESLint's own `^7.0.6` range now resolves to 7.1.2.

</details>
