---
"@latestarr/adapter-core": minor
"@latestarr/adapter-plex": minor
"@latestarr/adapter-jellyfin": minor
"@latestarr/adapter-audiobookshelf": minor
"@latestarr/db": minor
"@latestarr/server": minor
"@latestarr/web": minor
---

**New:** **Show each item once across servers** (#392), for two servers over the same files, like Plex and Jellyfin or Emby. Turn it on under a newsletter's sources: a film, episode or audiobook both servers have is listed once, from the source listed first, when they give it the same IMDb, TMDB, TVDB or ISBN. It's off unless you turn it on, so nobody's newsletter changes on upgrade.

<details><summary>Technical details</summary>

- New `NewItem.outsideIds` (`imdb`, `tmdb`, `tvdb`, `isbn`, `asin`) and `NewItem.show` (the show's IDs with season and episode numbers), normalised by `outsideIdsFrom` in adapter-core: IMDb ids lowercased, ISBN-10 written as ISBN-13, anything that doesn't look like an ID dropped.
- Plex asks for `includeGuids=1` on each library's recently added list. Jellyfin and Emby ask for the `ProviderIds` field. Audiobookshelf reads `isbn` and `asin` from a book's metadata.
- With the setting on (`fetchRecentItems({ outsideIds: true })`), Plex and Jellyfin/Emby also look up the shows of new episodes and seasons, 50 to a request and at most 150 shows per read. A failed lookup only loses the show's IDs.
- `mergeAcrossServers` runs after the same-server merge (#391). Items match when they're from different sources, of the same kind, and share any ID. An episode matches on its own IDs or on its show's IDs plus season and episode. A season row is left out when another source listed new episodes of it (#466). The kept copy gains details only the other had, as with Plex and Tautulli.
- New `newsletters.show_once_across_servers` column (migration 0019, default off), set with `PATCH /api/newsletters/:id`.
- Not yet covered: Tautulli and BookLore-family sources carry no outside IDs here, so their items are always listed. Most watched is not merged.

</details>
