---
"@latestarr/server": minor
"@latestarr/web": minor
"@latestarr/db": minor
---

**New:** Choose where each source's **Where to watch** button appears. Edit a source on **Sources** and turn sections off under **Where to watch**: for example, turn off Books and Audiobooks on Jellyfin when your books live in BookOrbit, and only **Read on BookOrbit** shows there. The choice applies to every newsletter and doesn't change what's read from the source. Sources you don't change keep the buttons they have today. Thanks to [chiefcastor](https://github.com/chiefcastor) for asking (#540).

<details>
<summary>Technical details</summary>

- New nullable `source_connections.watch_kinds` (migration `0016_where_to_watch`). Null means every kind, as before. `POST` and `PATCH /api/sources` take `watchKinds` (media kinds, or `null` to reset); kinds the source doesn't have are dropped, and a choice of all of them is stored as `null` so a kind the source gains later shows its button too.
- `buildSourceButtons` keeps only the chosen kinds. A source left with none gets no button anywhere, including the top and end placements. Sources sharing a Public URL (Plex and its Tautulli) still make one button, under every kind either one keeps.
- The design editor's sample uses the same choice.
</details>
