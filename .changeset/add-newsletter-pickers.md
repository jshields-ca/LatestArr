---
"@latestarr/web": minor
---

**Changed:** the Add newsletter dialog now picks the newsletter's sources and who it goes to (#512), so a new newsletter can be ready to send without a second trip into its settings.

- **Sources** and **Send to** lists in the dialog. Every source and the first recipient group start ticked; untick any you don't want. If one can't be connected, the newsletter is still added and a message names what to connect from the newsletter.
- The **Add newsletter** button stays in view while the rest of the dialog scrolls, so it's never below the fold on a phone.
- **Lookback (days)** now reads **Include items added in the last [7] days**, in the dialog and in each newsletter's settings.
