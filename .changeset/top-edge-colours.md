---
"@latestarr/server": patch
"@latestarr/web": patch
---

**New:** Designs can choose the colours of the card's **Top edge**: one for a solid line, two for the airmail stripe's dashes. Each starts out following the accent (and airmail blue, or rose when the first dash is blue), and **Use default** puts it back. Switching between Solid and Airmail keeps the colours you chose. Existing designs look exactly as they did. The style options are now named **Solid line** and **Airmail stripe**.

<details>
<summary>Technical details</summary>

- New `topEdgeColors: { first, second }` design setting, each a 6-digit hex colour or `null` for the default. Values are validated with the same strict hex check as the palette, as they reach the email's `style` and `bgcolor` attributes; anything else is rejected with 400.
- In dark mode, chosen colours lighten the way the accent does (35% towards white), so the edge keeps its contrast on the dark card. The default colours are unchanged in dark mode, as before.
- Applies to designs built from options. Designs switched to code keep the markup they have.

</details>
