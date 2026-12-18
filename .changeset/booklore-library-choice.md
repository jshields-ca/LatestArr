---
"@latestarr/adapter-booklore-family": minor
---

**New:** BookLore, BookOrbit and Grimmory sources can now read only the libraries you choose, the same way Plex, Jellyfin and the other sources do: on a newsletter, under **Sources**, pick **Only these** and tick the libraries to include. Useful for leaving out a comics or magazines library. Thanks to [crispybegs](https://github.com/crispybegs) for the sample feeds that made this possible. (#543)

For this to pick up the newest books, leave the OPDS account's sort order at its default, **Recent**.

<details><summary>Technical details</summary>

With libraries chosen, the adapter reads each one's `/api/v1/opds/catalog?libraryId=N` feed (the link from `/api/v1/opds/libraries`, numeric id only, always requested on the source's own base URL) newest first back to the lookback window, then merges them newest first, each book once, capped at the newsletter's item limit. With **All libraries** it reads `/api/v1/opds/recent` as before. Libraries are listed and saved by that catalog number, since the entry ids (`urn:bookorbit:library:5`) don't fit a library filter; one with no catalog link isn't offered. A chosen library that no longer exists is skipped.

</details>
