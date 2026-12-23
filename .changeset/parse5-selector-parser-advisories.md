---
"@latestarr/server": patch
---

**Security:** Cleared GitHub's advisories for `parse5` ([GHSA-wp8c-jm64-5g84](https://github.com/advisories/GHSA-wp8c-jm64-5g84), high) and `postcss-selector-parser` ([GHSA-67xj-gfww-g738](https://github.com/advisories/GHSA-67xj-gfww-g738), moderate), both ways to make the server spend a long time on specially crafted input. Both come in through MJML, which LatestArr uses to build each email: `parse5` reads the email's HTML and `postcss-selector-parser` reads a design's Custom CSS. The worst case was a slow or stuck render, not access to anything. MJML hasn't updated them yet, so LatestArr now asks for the fixed versions itself (`parse5` 8.1.1, `postcss-selector-parser` 7.2.1); emails come out byte-for-byte the same. No action is needed beyond updating as usual.
