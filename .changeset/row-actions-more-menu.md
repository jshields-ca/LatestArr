---
"@latestarr/web": minor
---

**Changed:** every list keeps one or two actions in view and the rest under **More** (#512), and the Designs page shows each design as a card (#498).

- **More menu** (the ⋯ button) on Sources, Email servers, Newsletters, Designs, Users and Backups. Delete is always last in it, behind the same confirmation as before, and never beside an everyday action: on Newsletters it used to sit next to Send now.
  - Sources: **Test connection** and **Edit** in view; Import users and Delete in More.
  - Email servers: **Test connection** and **Edit**; Delete in More.
  - Newsletters: **Preview** and **Send now**; Delete in More.
  - Users: the role; Reset password, Deactivate or Reactivate, and Delete in More.
  - Backups: **Download**; Delete in More.
- **Newsletters on a phone:** Scheduled sits on its own line, then Preview and Send now side by side at equal width, instead of two uneven rows.
- **Designs page:** each design is a card with a drawing of its email's top (colours, top edge, layout), who uses it, and **Edit** (**Duplicate to edit** for Default). Duplicate and Delete are in More. Deleting a design in use names the newsletter that falls back to Default.

<details><summary>Technical details</summary>

- New `RowMoreMenu` in `components/list-row.tsx` and `components/ui/dropdown-menu.tsx` (new dependency `@radix-ui/react-dropdown-menu`). The menu is non-modal, so a dialog opened from it (Import users, Reset password) keeps the page hidden from screen readers.
- `components/design-thumbnail.tsx` draws the thumbnail from the design's settings; it doesn't render the email. Code designs get a plain "Code design" tile.
- Recipients keeps its own actions until the Recipients rework (#512).

</details>
