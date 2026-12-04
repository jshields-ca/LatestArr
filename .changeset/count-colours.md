---
"@latestarr/server": patch
"@latestarr/web": patch
---

**New:** Designs can choose the colours of the count bubbles under the date range (**23 episodes**, **9 movies**). **Count text** and **Count background** are under **Colours and font → More colours**. Until you set them, they follow **Secondary text** and the page tint, so existing designs look exactly as they did. Each bubble also has a `latestarr-count` class you can target from **Custom CSS**. ([#518](https://github.com/jshields-ca/LatestArr/issues/518))

<details>
<summary>Technical details</summary>

- New `colors.countText` and `colors.countBackground` design settings, each a 6-digit hex colour or `null` for the default. They use the same strict hex check as the rest of the palette, as they reach the email's `style` attribute; anything else is rejected with 400.
- When Count text is set, the bubble's outline is drawn from it the way the default outline is drawn from Secondary text. The design editor checks the pair's contrast once either colour is set.
- In dark mode, chosen colours get dark versions like Secondary text and the label background do. These rules are scoped to `.latestarr-count`, so a colour the bubbles share with other text only changes the bubbles.
- Custom CSS needs `!important` to override the bubbles' inline colours, for example `.latestarr-count { color: #0b5394 !important; }`. Colours set this way aren't adjusted for dark mode.
- Applies to designs built from options. Designs switched to code keep the markup they have.

</details>
