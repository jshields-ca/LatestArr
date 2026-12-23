# @latestarr/adapter-tautulli

## 0.14.0

### Patch Changes

- Updated dependencies [[`ecf88e5`](https://github.com/jshields-ca/LatestArr/commit/ecf88e5af501d9b27f8555c3942c3dfcad032b27), [`e459a2e`](https://github.com/jshields-ca/LatestArr/commit/e459a2e8cd70ffc4619f776853b0f6d6320d140a), [`2cb48fd`](https://github.com/jshields-ca/LatestArr/commit/2cb48fd24a7cf5abe16b608b88b3d622f83e0cfa), [`5f5cb05`](https://github.com/jshields-ca/LatestArr/commit/5f5cb056596c06784cfcd17cf391317a1c4f08c4)]:
  - @latestarr/adapter-core@0.14.0

## 0.13.3

### Patch Changes

- Updated dependencies []:
  - @latestarr/adapter-core@0.13.3

## 0.13.2

### Patch Changes

- Updated dependencies []:
  - @latestarr/adapter-core@0.13.2

## 0.13.1

### Patch Changes

- Updated dependencies []:
  - @latestarr/adapter-core@0.13.1

## 0.13.0

### Minor Changes

- [#458](https://github.com/jshields-ca/LatestArr/pull/458) [`4c40059`](https://github.com/jshields-ca/LatestArr/commit/4c40059ff65eb616934d32ae7d4bfc034980ebf5) - **New:** Music from Plex and Tautulli. New albums appear in a **Music** section, with the cover, the artist underneath and, from Plex, the number of tracks. Singles and EPs are included, since Plex treats them as albums too.

  - **Choose what each newsletter includes.** On a newsletter, each linked source lists what it has (Movies, TV, Music, ...) as toggles that save straight away. Music is off until you turn it on, so existing newsletters don't change, and you can leave it off for people who can't see your music library.
  - **A summary for each album:** its own description, or, where it has none (as most don't), the artist's bio, as in Tautulli's own newsletter.
  - **Albums only.** Plex and Tautulli both list new albums, not tracks. Tracks added later to an album that's already in your library don't bring it back up, so they aren't in the newsletter.
  - **Designs** have a Music section with a **Listen on Plex** button, and the editor's sample shows two albums.

  <details>
  <summary>Technical details</summary>

  Closes [#354](https://github.com/jshields-ca/LatestArr/issues/354). Built from what a real Plex 1.43 and Tautulli report for a test library: a new album, a single, an EP, two albums by one artist, a compilation, and tracks added to an existing album.

  - `MediaKind` gains `album`, exported as `MEDIA_KINDS`. `NewItem` gains `trackCount`. `SourceCapabilities` gains optional `defaultMediaKinds`, and `mediaKindsFor()` works out a link's kinds.
  - **Plex and Tautulli** map `album` entries in their recently-added lists, and `artist` libraries as music. The artist (`parentTitle`) is the subtitle. Plex's `leafCount` is the track count; Tautulli doesn't give one. Both list `album` as a kind, with music left out of `defaultMediaKinds`.
  - **Release dates:** music tagged with only a year gets 1 January from Plex, so an album's release date is left out when it's exactly 1 January (`albumReleaseDate()`).
  - `PATCH /api/newsletters/:id/sources/:sourceConnectionId` sets `mediaTypeFilter`, where null means the source's defaults. Filters are validated against the source's kinds, here and on linking. An empty filter, which linking used to accept, now means the defaults rather than nothing. Sources in API responses carry `mediaKinds` and `defaultMediaKinds`.
  - **Album summaries ([#476](https://github.com/jshields-ca/LatestArr/issues/476)):** an album with no `summary` gets its artist's, from Plex's `/library/metadata/{parentRatingKey}` or Tautulli's `get_metadata`. `fillAlbumOverviews()` in adapter-core looks each artist up once, for at most 25 artists per fetch, newest albums first; a failed lookup leaves the album without one.
  - The wording key `music` defaults to "Music"; the album kind is counted as albums. Most-watched lists stay movies and TV.

  </details>

### Patch Changes

- [#484](https://github.com/jshields-ca/LatestArr/pull/484) [`3b91fa8`](https://github.com/jshields-ca/LatestArr/commit/3b91fa8908bc05b162b5c865b416720a793236a5) - **Fixed:** A newsletter included every library on a source, including ones your recipients can't see: a 4K copy of a movie appeared twice, with a link that didn't work for them, and titles from a library you keep to yourself were emailed to everyone. Each source linked to a newsletter now has **Libraries: Change**, where you choose **All libraries** or **Only these**. With **Only these**, a library added later stays out until you tick it. The choice also applies to **Most watched**, and a Plex server and the Tautulli reading it keep to the same libraries. ([#483](https://github.com/jshields-ca/LatestArr/issues/483))

  <details>
  <summary>Technical details</summary>

  - **API:** `PATCH /api/newsletters/:id/sources/:sourceId` now takes `libraryFilter` (an array of library ids, or `null` for all) alongside `mediaTypeFilter`; each is optional, but one is required. Ids must be letters, digits, `-` and `_` (they go into source URLs), at least one is needed, and a BookLore-family source, whose OPDS feed can't read only some libraries, refuses a choice. `POST /api/newsletters/:id/sources` validates `libraryFilter` the same way. Sources now report `libraryChoice`. The Plex and Audiobookshelf clients also URL-encode library ids.
  - **Shared servers:** for sources reporting the same server id (Plex and its Tautulli), each reads only libraries every one of them allows (`pipeline/library-choice.ts`). If a Plex or Tautulli source can't say which server it reads while another has libraries chosen, it's skipped for that send, with a warning on the Logs page, rather than read in full.
  - **Most watched:** Tautulli's `get_home_stats` rows are kept only when their `section_id` is a chosen library; a row without one is dropped while a choice is set. The all-time fallback pool uses the same choice.
  - **Library lists:** Plex and Tautulli list only movie, show and music libraries, the ones a newsletter reads; photo libraries are left out.
  - An existing empty choice, which linking used to accept, still means all libraries.

  </details>

- [#471](https://github.com/jshields-ca/LatestArr/pull/471) [`a8cfa6d`](https://github.com/jshields-ca/LatestArr/commit/a8cfa6d007fa6ae3415d5563f84b59e4b738edfe) - **Fixed:** A new episode of a season already in your Plex library now appears in newsletters from a Plex source. Before, it could be left out as if it were old.

  <details>
  <summary>Technical details</summary>

  Closes [#466](https://github.com/jshields-ca/LatestArr/issues/466). With no libraries chosen, the Plex adapter read Plex's server-wide `/library/recentlyAdded`. That list folds new episodes into their season and gives the season its own `addedAt`, which is when the season first arrived, so an episode added to a season that's been there a while fell outside the lookback window. The adapter now reads each library's own `/library/sections/{key}/recentlyAdded`, which lists episodes with their own dates, as it already did when libraries were chosen. Only libraries holding a kind the newsletter wants are read (music is off by default), and items are sorted newest first across libraries. The safety cap is now per library for Plex too.

  Tautulli dates that season row by its newest episode, so it was never affected. When a Plex server and its Tautulli are both linked ([#391](https://github.com/jshields-ca/LatestArr/issues/391)), Tautulli's season row and Plex's episodes are now recognised as the same news, through a new `seasonId` on episodes, and the episodes are kept.

  </details>

- [#441](https://github.com/jshields-ca/LatestArr/pull/441) [`7a4b14a`](https://github.com/jshields-ca/LatestArr/commit/7a4b14afbab3026a110b8f29870d0ed11a813f83) - **Fixed:** A newsletter linked to both a Plex server and the Tautulli that watches it listed every new item twice, and doubled its counts. Each item is now listed once.

  - **Which copy is used:** Plex's, with its details and links. Anything only Tautulli knows, such as genres, is added to it.
  - **Most watched** still comes from Tautulli.
  - **Different servers are never merged,** even when their items share a number. If either app can't say which server it reads, both copies are listed as before.
  - **The newsletter's Sources list** says so when both are linked.
  - Two different servers reading the same files (Plex and Jellyfin, say) still list items twice; that's [#392](https://github.com/jshields-ca/LatestArr/issues/392).

  <details>
  <summary>Technical details</summary>

  Fixes [#391](https://github.com/jshields-ca/LatestArr/issues/391). Adapters gain an optional `getServerId(config)`: Plex returns its machine identifier from `/identity`, Tautulli the same value from `get_server_id`, both as `plex:<id>`. The pipeline asks only when two or more linked sources implement it, so a newsletter with one such source makes no extra requests. `mergeSharedServerItems` in `pipeline/shared-server-items.ts` keeps one copy of each `(server id, externalId)` across sources: the server's own copy over Tautulli's, otherwise the first, in the earlier copy's position. It applies to the new-items pool and the random fallback pool, so counts, sections and the cap warning all work on the merged list.

  The issue suggested the source listed first should win, and a shared Public URL as a fallback signal. Neither is used. Linked sources have no order a user sets (the link table has none), and two different Plex servers commonly share a Public URL such as `https://app.plex.tv`; with rating keys being small numbers, merging on the URL would drop real items.

  </details>

- [#460](https://github.com/jshields-ca/LatestArr/pull/460) [`5c204d5`](https://github.com/jshields-ca/LatestArr/commit/5c204d503824dcc8f2117443812b31eb21cf9eda) - **Fixed:** Items from Tautulli link to their own page in Plex again, rather than the Plex home page, when the source has a Public URL. A newsletter with both Plex and the Tautulli watching the same server now lists each item once, as intended, rather than twice.

  <details>
  <summary>Technical details</summary>

  Closes [#459](https://github.com/jshields-ca/LatestArr/issues/459). The Tautulli adapter asked which Plex server it watches with `get_server_id` and read `pms_identifier`, which that command never returns. Without a hostname and port it answers `{"identifier": null}`. The lookup always came back empty, so item links fell back to the Plex Web home page, and the Plex and Tautulli de-duplication from [#391](https://github.com/jshields-ca/LatestArr/issues/391) never matched. It now uses `get_server_info`, which returns the configured server's `pms_identifier` from Tautulli's own settings, so it answers even when Plex is down. Checked against Tautulli watching Plex 1.43, and the tests now answer each command the way a real Tautulli does.

  </details>

- Updated dependencies [[`3b91fa8`](https://github.com/jshields-ca/LatestArr/commit/3b91fa8908bc05b162b5c865b416720a793236a5), [`4c40059`](https://github.com/jshields-ca/LatestArr/commit/4c40059ff65eb616934d32ae7d4bfc034980ebf5), [`a8cfa6d`](https://github.com/jshields-ca/LatestArr/commit/a8cfa6d007fa6ae3415d5563f84b59e4b738edfe), [`7a4b14a`](https://github.com/jshields-ca/LatestArr/commit/7a4b14afbab3026a110b8f29870d0ed11a813f83)]:
  - @latestarr/adapter-core@0.13.0

## 0.12.8

### Patch Changes

- Updated dependencies []:
  - @latestarr/adapter-core@0.12.8

## 0.12.7

### Patch Changes

- [#409](https://github.com/jshields-ca/LatestArr/pull/409) [`e925d76`](https://github.com/jshields-ca/LatestArr/commit/e925d76d34da1905bb2c34825674322ebcdf078d) - **Fixed:** You can import a source's users from the Recipients page, and they're listed by name.

  - **From a source** next to **Import** on the Recipients page lists your connected sources that can share their users (Plex, Tautulli, Jellyfin, Emby, Audiobookshelf and RomM). With none connected, it points to the Sources page. Before, this was only on each source's row on the Sources page, which was easy to miss after the setup checklist sent you to Recipients.
  - The list of users is sorted by name instead of the order the source gives.
  - For Tautulli, a person's Plex username is used when Tautulli's display name is just their email, so the list and the imported recipients show names, not emails.

  <details>
  <summary>Technical details</summary>

  `ImportSourceUsersDialog` moves to `components/import-source-users-dialog.tsx`. It loads the groups itself when it opens, so the Sources page no longer loads them. `ImportFromSourceButton` filters `listSources()` by `KINDS_WITH_USER_IMPORT` and refreshes the page's lists after an import. The Tautulli adapter's `listUsers` picks the first of `friendly_name` and `username` that isn't an email. Fixes [#398](https://github.com/jshields-ca/LatestArr/issues/398).

  </details>

- Updated dependencies []:
  - @latestarr/adapter-core@0.12.7

## 0.12.6

### Patch Changes

- Updated dependencies []:
  - @latestarr/adapter-core@0.12.6

## 0.12.5

### Patch Changes

- [#373](https://github.com/jshields-ca/LatestArr/pull/373) [`38f6c83`](https://github.com/jshields-ca/LatestArr/commit/38f6c83da3098b58f095be2ff2b39ef172e6df6e) - **Fixed:** Follow-ups to 0.12.4's full reading of sources.

  - **No false warning for Audiobookshelf:** the "may have more new items" warning now appears only when a source really stopped at its 1,000-item cap. Several busy Audiobookshelf libraries could trigger it when none reached its own cap. ([#370](https://github.com/jshields-ca/LatestArr/issues/370))
  - **Most items per section accepts up to 100:** it was limited to 50, while leaving it blank shows up to 100. ([#371](https://github.com/jshields-ca/LatestArr/issues/371))
  - **Code designs stay a sensible length:** a Media List with no count, or set to show everything, now lists at most 100 items, like designs built from options. ([#372](https://github.com/jshields-ca/LatestArr/issues/372))

  <details>
  <summary>Technical details</summary>
  - **[#370](https://github.com/jshields-ca/LatestArr/issues/370):** `readNewest` takes an `onCapReached` callback, called only when reading stopped at `MAX_RECENT_ITEMS` without reaching older items, a short page or an error, and never for an explicit `limit`. `FetchRecentItemsParams.onCapReached` passes it through every adapter, and `run-newsletter.ts` warns from it instead of comparing the source's total with 1,000.
  - **[#371](https://github.com/jshields-ca/LatestArr/issues/371):** the design schema's `sections.limit` and the editor field allow 1–100.
  - **[#372](https://github.com/jshields-ca/LatestArr/issues/372):** the `mediaList` helper caps its selection at `MAX_SHOWN_ITEMS` (100), including `showAll="true"` and a missing `count`. `{{#each items}}` in hand-written MJML stays as written.
  - Found by the latestarr.app session while documenting 0.12.4.

  </details>

- Updated dependencies [[`38f6c83`](https://github.com/jshields-ca/LatestArr/commit/38f6c83da3098b58f095be2ff2b39ef172e6df6e), [`728a304`](https://github.com/jshields-ca/LatestArr/commit/728a304bb3acce9dcbdf2e1fc1dc9a06c0fa7625)]:
  - @latestarr/adapter-core@0.12.5

## 0.12.4

### Patch Changes

- [#366](https://github.com/jshields-ca/LatestArr/pull/366) [`54d3b43`](https://github.com/jshields-ca/LatestArr/commit/54d3b4331418dfd2aa17722308cf6693352b9d76) - **Fixed:** Newsletters no longer miss new items on a busy week.

  - **Everything in the lookback window:** LatestArr read only the 100 newest items from each source, shared by all of its libraries. So on a Plex server, a big week of TV could push that week's movies out of the newsletter entirely. It now reads everything added in the newsletter's lookback window, page by page.
  - **A safety cap:** at most 1,000 items per source (per library for Audiobookshelf) on each check. Reaching it is logged as a warning on the Logs page.
  - **Emails stay a sensible length:** a section with no **Most items per section** limit shows up to 100 items, about the most it could before.

  <details>
  <summary>Technical details</summary>
  - **`adapter-core`:** `readNewest` pages newest-first (`RECENT_PAGE_SIZE` 100) until a page reaches items older than `since`, comes back short, adds nothing new (a source that ignores paging), or the total reaches `MAX_RECENT_ITEMS` (1,000). A first-page error is thrown as before; a later page's error keeps what was read.
  - **Adapters:**
    - Plex: `X-Plex-Container-Start`;
    - Tautulli: `start`;
    - Jellyfin and Emby: `StartIndex`;
    - Audiobookshelf: `page`, from 0;
    - RomM: `offset`;
    - BookLore, BookOrbit and Grimmory: OPDS `page`, from 1, since both BookOrbit and BookLore cap `size` at 100.

  An explicit `limit` still reads that many.

  - **Server:** `run-newsletter.ts` warns when a source returns `MAX_RECENT_ITEMS`. `design.ts` renders sections with `count="${limit ?? MAX_SHOWN_ITEMS}"` (100), and the design editor's placeholder reads "Up to 100". Designs written in code (`{{#each items}}`) aren't capped.
  - Found while documenting the limit for [#362](https://github.com/jshields-ca/LatestArr/issues/362); the "+ N more" line follows in 0.13.0.

  </details>

- Updated dependencies [[`54d3b43`](https://github.com/jshields-ca/LatestArr/commit/54d3b4331418dfd2aa17722308cf6693352b9d76)]:
  - @latestarr/adapter-core@0.12.4

## 0.12.3

### Patch Changes

- [#360](https://github.com/jshields-ca/LatestArr/pull/360) [`8b4f0b6`](https://github.com/jshields-ca/LatestArr/commit/8b4f0b6bb00276b68e741fbb7e10959f34f8bcf4) - **Fixed:** BookOrbit books and audiobooks now show their synopsis, like movies do.

  **Improved:** Buttons and TV links in newsletters fit what they point to.

  - **Listen on BookOrbit:** under Audiobooks, a source's button now says **Listen on**, under Books **Read on**, under Movies and TV **Watch on**, and under Games **Play on**. Before, one source had one label everywhere, so BookOrbit's audiobooks had a **Read on BookOrbit** button.
  - **TV rows link to the season or show:** a row that groups several new episodes now links to their season, or to the show when they're from different seasons, as Tautulli's newsletter does. Each episode listed under it still links to that episode. This works for Plex and Tautulli sources.

  <details>
  <summary>Technical details</summary>
  - **Synopsis:** BookOrbit puts an entry's description in `<content type="text">`; BookLore and Grimmory use `<summary>`. `getEntrySummaryText` now falls back to `<content>`, and ignores an empty one.
  - **Verbs:** `buildSourceButtons` adds `labelsByKind`, with the verb chosen by kind (`VERB_BY_KIND`), and the `sourceButtonsFor` helper uses the label for its section's kind. Buttons not under a section keep the app's own verb.
  - **TV links:** `NewItem` gains `seasonUrl` and `seriesUrl`. Plex fills them from `parentRatingKey` and `grandparentRatingKey`, and Tautulli from `parent_rating_key` and `grandparent_rating_key`, as Plex Web deep links. `groupEpisodes` links the row to the shared season, else the series, else the first episode.
  - Reported in [#353](https://github.com/jshields-ca/LatestArr/issues/353) and [#359](https://github.com/jshields-ca/LatestArr/issues/359).

  </details>

- [#364](https://github.com/jshields-ca/LatestArr/pull/364) [`51b9fad`](https://github.com/jshields-ca/LatestArr/commit/51b9fadc224064b035ac129fd253492540a0832f) - **Fixed:** Plex links through `https://app.plex.tv` now open the item, even when Plex first asks people to sign in or choose a profile.

  They opened the Plex home page instead. Links now use the same form as Tautulli's newsletter links, `https://app.plex.tv/desktop#!/…`, which a user confirmed in [#353](https://github.com/jshields-ca/LatestArr/issues/353) keeps the item through Plex's profile picker. Links to a self-hosted Plex address are unchanged.

  <details>
  <summary>Technical details</summary>

  `plexWebAppUrl` returns `https://app.plex.tv/desktop` (no trailing slash) for app.plex.tv. In [#353](https://github.com/jshields-ca/LatestArr/issues/353), `/desktop#!/…` reached the item after the profile picker, while `/desktop/#!/…` (0.12.2) and `/web/index.html#!/…` (0.12.1) both ended on the home page. Item, season and series links and the fallback link all use it.

  </details>

- Updated dependencies [[`8b4f0b6`](https://github.com/jshields-ca/LatestArr/commit/8b4f0b6bb00276b68e741fbb7e10959f34f8bcf4), [`51b9fad`](https://github.com/jshields-ca/LatestArr/commit/51b9fadc224064b035ac129fd253492540a0832f)]:
  - @latestarr/adapter-core@0.12.3

## 0.12.2

### Patch Changes

- [#355](https://github.com/jshields-ca/LatestArr/pull/355) [`3bf312b`](https://github.com/jshields-ca/LatestArr/commit/3bf312bf0183ced27ea078ad3d78a62aded159d7) - **Fixed:** Book and Plex links in newsletters open the right item, BookOrbit audiobooks show as audiobooks, and the OPDS sign-in hint is corrected.

  - **BookOrbit, BookLore and Grimmory links:** a book now links to its own page, at your Public URL. Before, every book linked to the library's front page, because these apps' feeds don't include a link to each book.
  - **BookOrbit audiobooks:** an item whose files are all audio now shows as an **Audiobook**, under Audiobooks, instead of as a book. A book with both an ebook and its audio stays a book, labelled **Ebook + audio**. MOBI, AZW3 and FB2 books now show as **Ebook**, and CB7 comics as **Comic**, instead of just "Book".
  - **Plex links on app.plex.tv:** with `https://app.plex.tv` as the Public URL, links now use Plex's own `/desktop/` address. The old link reached `/desktop/` through a redirect, and the item could be lost on the way, especially when Plex asked people to sign in first, leaving them on the Plex home page.
  - **OPDS hint:** BookLore, BookOrbit and Grimmory use separate OPDS accounts, not your normal sign-in. The hint now says so, and where to create one. It used to say to use your normal sign-in.

  <details>
  <summary>Technical details</summary>
  - **`booklore-client.ts`:** `getEntryBookId` reads `urn:booklore:book:<id>` and `urn:bookorbit:book:<id>`, and `isAudiobookEntry` is true when every acquisition link has an `audio/*` type. `getEntryFormatLabel` recognises the MIME types BookOrbit serves for MOBI, AZW and AZW3, FB2 and CB7, and adds " + audio" when an item also has audio files. BookOrbit serves `.m4b` as `audio/mp4` and `.mp3` as `audio/mpeg`.
  - **`booklore-adapter.ts`:** links are chosen in this order: `rel="alternate"`, then `/book/<id>` (the route in all three apps), then `rel="self"`, then the library root. `supportsMediaKinds` is now `["book", "audiobook"]`, and `mediaKinds` filters each item. The app always saves an empty filter, so existing newsletters keep their audiobooks.
  - **`adapter-core`:** a new `plexWebAppUrl` returns `https://app.plex.tv/desktop/` for app.plex.tv, and `<url>/web/index.html` otherwise. `buildPlexWebDeepLink` and the Plex and Tautulli fallback links use it.
  - Reported in [#353](https://github.com/jshields-ca/LatestArr/issues/353).

  </details>

- Updated dependencies [[`3bf312b`](https://github.com/jshields-ca/LatestArr/commit/3bf312bf0183ced27ea078ad3d78a62aded159d7)]:
  - @latestarr/adapter-core@0.12.2

## 0.12.1

### Patch Changes

- Updated dependencies []:
  - @latestarr/adapter-core@0.12.1

## 0.12.0

### Patch Changes

- [#301](https://github.com/jshields-ca/LatestArr/pull/301) [`85e9a55`](https://github.com/jshields-ca/LatestArr/commit/85e9a557399feaa32fca6d5fc06cb63b2eb00a7a) Thanks [@jshields-ca](https://github.com/jshields-ca)! - **Fixed:** A design with a **Most watched** section couldn't preview or send for newsletters using a Tautulli source. They failed with "Send failed: data.find is not a function". Most watched now shows Tautulli's most played movies and shows again.

  <details>
  <summary>Technical details</summary>
  - Fixes [#284](https://github.com/jshields-ca/LatestArr/issues/284).
  - With a `stat_id`, Tautulli's `get_home_stats` returns that one stat block as an object, or `[]` when there are no stats. `getHomeStats` expected an array of blocks, so `.find` threw.
  - It now accepts the single block, still searches an array by `stat_id`, and returns `[]` for an empty result.
  - Any other shape (null, a different stat, `rows` that isn't a list) throws a clear "unexpected response" error instead of a `TypeError`.
  - Client, adapter and send-route tests now use Tautulli's real response shape, with tests for the array and unexpected cases.

  </details>

- Updated dependencies []:
  - @latestarr/adapter-core@0.12.0

## 0.11.2

### Patch Changes

- Updated dependencies []:
  - @latestarr/adapter-core@0.11.2

## 0.11.1

### Patch Changes

- Updated dependencies []:
  - @latestarr/adapter-core@0.11.1

## 0.11.0

### Patch Changes

- [#221](https://github.com/jshields-ca/LatestArr/pull/221) [`f8224b7`](https://github.com/jshields-ca/LatestArr/commit/f8224b70fe1687e38dc3fee2408168929908d058) Thanks [@jshields-ca](https://github.com/jshields-ca)! - **Fixed:** TV episodes from Plex and Tautulli now show the show's poster instead of a wide video still, so every image in the newsletter is the same shape. Items with no runtime, page count, or rating no longer leave an empty line, and a rating on its own no longer starts with a stray "·".

  <details>
  <summary>Technical details</summary>

  Closes [#217](https://github.com/jshields-ca/LatestArr/issues/217).

  - Plex uses `grandparentThumb` for episodes, and Tautulli uses `grandparent_thumb`, each falling back to the episode's own `thumb`. Seasons already use their own portrait art.
  - The render context gains `detailsLine`: runtime, pages, length, or platform, then rating, joined with " · ". Designs render the details line only when it has content. The code-mode reference lists `detailsLine`, and the individual fields are unchanged for existing code designs.

  </details>

- [#239](https://github.com/jshields-ca/LatestArr/pull/239) [`03d9f31`](https://github.com/jshields-ca/LatestArr/commit/03d9f3130f9fc28d1f51663107b7e5a346b4d3d6) Thanks [@jshields-ca](https://github.com/jshields-ca)! - **Improved:** A security review for installs exposed to the internet. The container no longer runs as root, and someone given a temporary password must change it before they can do anything else. Sources and mail servers that stop responding now time out instead of holding up a send, and server errors no longer show internal details. A new guide covers exposing LatestArr safely.

  <details>
  <summary>Technical details</summary>

  Found and fixed in the review for [#237](https://github.com/jshields-ca/LatestArr/issues/237):

  **Authentication and sessions**
  - `requireAuth` answers `403 password_change_required` to a user with `mustChangePassword`. Before, only the web UI enforced it, and the API still worked.
  - Signing in to an account that doesn't exist now takes as long as a real password check (`verifyDummyPassword`), so response times don't reveal which emails have accounts.
  - First-run setup checks for existing users and creates the admin in one transaction, so two simultaneous requests can't both create an admin.

  **Requests and responses**
  - The same-origin (CSRF) check rejects `Origin: null`, which a sandboxed iframe or `data:` page sends.
  - A new error handler logs server errors in full and returns a generic message, so SQL errors, file paths and stack details never reach the client. Client errors still say what went wrong.
  - A stored copy of a sent email is served with a `sandbox` Content Security Policy.
  - Pino redacts cookies, authorization headers, and password, token, API key and secret fields as a precaution.

  **Outbound requests and content from sources**
  - Every adapter's API requests time out after 30s (`SOURCE_REQUEST_TIMEOUT_MS`); only the Jellyfin/Emby adapter had a timeout before.
  - Poster downloads are capped at 20 MB (`readBytesCapped`), and sharp refuses images over 40 megapixels.
  - BookLore-family covers linked on another host no longer receive the OPDS Basic credentials.
  - SMTP connections time out after 30s (connect and greeting) and 60s (idle socket), down from Nodemailer's 2 and 10 minutes.
  - MJML `ignoreIncludes` is pinned on, so a code-mode design can't use `<mj-include>` to read server files. MJML 5 already defaults to this.

  **Container**
  - The Docker image runs as the `node` user. An entrypoint uses `su-exec` to hand `/app/data` to that user first, so volumes created by older images keep working. The CI smoke test checks both.

  **Tests and docs**
  - `security.test.ts` walks every registered route and requires a 401 without a session, except an explicit public list. It also covers temporary passwords, the bootstrap race, cross-origin and null-origin writes, error hiding, security headers and cookie flags.
  - `docs/self-hosting.md` has a new "Exposing LatestArr to the internet" section.

  Reviewed with no change needed:
  - OIDC: PKCE, state and nonce are checked and the redirect target is fixed.
  - Queries are parameterized.
  - Handlebars (4.7.9) has prototype access off, and every value is escaped.
  - Credentials are encrypted and stripped from responses.
  - Helmet sets a CSP with `frame-ancestors 'self'`.
  - Sign-in and setup are rate-limited.
  - `pnpm audit` finds no known vulnerabilities.

  </details>

- Updated dependencies [[`03d9f31`](https://github.com/jshields-ca/LatestArr/commit/03d9f3130f9fc28d1f51663107b7e5a346b4d3d6)]:
  - @latestarr/adapter-core@0.11.0

## 0.10.0

### Minor Changes

- [#147](https://github.com/jshields-ca/LatestArr/pull/147) [`d2c7c33`](https://github.com/jshields-ca/LatestArr/commit/d2c7c33833d4ab6a2eb802e7270b51a9a83113be) Thanks [@jshields-ca](https://github.com/jshields-ca)! - **New:** Import a Plex or Tautulli source's known users as recipients, grouped together, from the Sources page.

  <details>
  <summary>Technical details</summary>

  `SourceAdapter` (`packages/adapters/core/src/source-adapter.ts`) gains an optional `listUsers?(config): Promise<SourceUser[]>`, the same optional-capability pattern as `fetchPopularItems`/`fetchImageBytes`. Implemented for:

  - **Tautulli**, via its `get_users` API (`getUsers` in `tautulli-client.ts`) — includes each user's `email` when Tautulli has it (synced from the underlying Plex server's shared-user list), filtering out its "Local" pseudo-user (id 0).
  - **Plex**, via the local server's own `/accounts` endpoint (`getAccounts` in `plex-client.ts`) — usernames only, no email. A local server token can't reach plex.tv's own account API, which is the only place a shared user's email is visible; `SourceUser.email` is optional specifically to let a caller (and `NewItem`'s doc comment) handle this per-source gap rather than assuming every source can supply one.

  New `GET /sources/:id/users` (`apps/server/src/http/routes/sources.ts`) 404s (not a 200 with an empty array) when the adapter doesn't implement `listUsers`, so the web UI can tell "unsupported" apart from "zero users right now."

  New "Import users" action on a Plex/Tautulli source row (`apps/web/src/pages/sources-page.tsx`) opens a dialog listing the source's users — pre-checked when they have an email, disabled when they don't (a recipient can't exist without one) — and imports the selected ones via the existing bulk-import endpoint (`POST /recipients/import`, from the CSV/text-paste import feature), then adds each newly-created recipient to a group named after the source, reusing an existing group of that name on a repeat import rather than creating a duplicate.

  </details>

### Patch Changes

- [#172](https://github.com/jshields-ca/LatestArr/pull/172) [`1484a0c`](https://github.com/jshields-ca/LatestArr/commit/1484a0cd44987df71261be17bbb4429fe20d1e4a) Thanks [@jshields-ca](https://github.com/jshields-ca)! - **Fixed:** A flaky test in the Tautulli adapter (`fetchPopularItems` > "converts the since date into a whole number of days for time_range") that occasionally failed in CI with `time_range` computed as `8` instead of `7`.

  <details>
  <summary>Technical details</summary>

  The test built `since` as `Date.now() - 7 * 24h` and the adapter separately computes `Math.ceil((Date.now() - since) / oneDay)` a moment later — any scheduling delay between those two `Date.now()` calls (more likely on a loaded CI runner) pushes the elapsed time just over 7 days, rounding up to 8. Gave the fixture a minute of slack (`7 * 24h - 60s`) so normal test-execution latency can't cross the boundary.

  </details>

- Updated dependencies [[`d2c7c33`](https://github.com/jshields-ca/LatestArr/commit/d2c7c33833d4ab6a2eb802e7270b51a9a83113be)]:
  - @latestarr/adapter-core@0.10.0

## 0.9.0

### Patch Changes

- @latestarr/adapter-core@0.9.0

## 0.8.0

### Patch Changes

- @latestarr/adapter-core@0.8.0

## 0.7.1

### Patch Changes

- 51311b4: Bump eslint (9 → 10) and @eslint/js (9 → 10) across every package, and jsdom (25 → 29.1.1) in apps/web's test environment. Dev-tooling only, no runtime dependency changes.

  The Dependabot PRs for eslint/@eslint/js (#97, #105) failed CI with a stale, out-of-sync pnpm-lock.yaml on their branch — reproduced locally with a freshly regenerated lockfile and confirmed all 40 lint/typecheck/build/test tasks pass cleanly; `eslint-plugin-jsx-a11y`'s declared peer range hasn't caught up to eslint 10 yet, but it lints without error in practice.

  jsdom's own Dependabot PR (#104) proposed 25 → 30, but jsdom 30 dropped Node 20 support entirely (`engines: "^22.22.2 || ^24.15.0 || >=26.0.0"`), which broke this repo's Node 20.x CI job with `TypeError: webidl.util.markAsUncloneable is not a function` — a real Node-runtime incompatibility, not a lockfile issue. Landing on 29.1.1 instead (the latest jsdom release that still supports Node 20.19+) gets most of the version currency without dropping Node 20 CI support, which is a bigger call than a routine dependency bump.

- 73a6d37: Bump vite (6 → 8, apps/web only), vitest (4 → 5, every package), and @vitejs/plugin-react (4 → 6, apps/web only). Dev-tooling only, no runtime dependency changes.

  Bumped all three together since they're an interlocking build/test toolchain — vitest 5 pins a vite 6+ peer, and @vitejs/plugin-react needs to track the vite major it's paired with. `pnpm turbo run lint typecheck build test` is fully green (40/40 tasks, 189 server tests, 225 web tests); no config changes needed in `apps/web/vite.config.ts` or any `vitest.config`.

- Updated dependencies [51311b4]
- Updated dependencies [73a6d37]
  - @latestarr/adapter-core@0.7.1

## 0.7.0

### Patch Changes

- f18f469: Addresses the most common piece of v0.6.0 production feedback: newsletters rendering "very plain, no images/posters/covers." Only the RomM adapter ever populated `posterUrl` — Plex, Tautulli, Audiobookshelf, and the BookLore family all left it empty, so their items never got a poster in the default template or a Media List block, even though the rendering side already supported one.

  Wires poster/cover art through for all four remaining adapters: Plex maps its `thumb` field to a token-bearing absolute URL; Tautulli adds the `thumb`/`art` fields its API was already returning but the client wasn't reading, resolved through its own `pms_image_proxy` command; Audiobookshelf maps `media.coverPath` to its token-bearing cover endpoint; and the BookLore-family client gains real OPDS `<link rel="...image">` parsing (preferring the full image over the thumbnail), which it had none of before.

  Rather than putting a source's own URL (frequently LAN-only, and often carrying that source's credentials as a query param) directly into a sent email, a new pipeline step (`apps/server/src/pipeline/embed-images.ts`) fetches each item's image server-side at send time — using the same stored, decrypted credentials the pipeline already polls that source with, via a new `SourceAdapter.fetchImageBytes()` (replacing the previously unimplemented `resolveImageUrl`) — resizes it to a thumbnail with `sharp`, and attaches it to the outgoing email as a Nodemailer CID attachment. The rendered HTML references it with `<img src="cid:...">`; a recipient's mail client never makes an outbound request of its own. This is applied uniformly to the default template and to the GrapesJS Media List block. Every step fails soft, per item: an unreachable source, a failed fetch, or an image `sharp` can't decode falls back to a small blank-pixel data URI for that one item rather than failing the whole send.

  Embedding only ever happens for images a Media List block's own selection (count/order/showAll/emptyFallback) actually renders — real `posterUrl`s are swapped for opaque placeholder tokens before the template renders, and only the tokens that survive into the compiled HTML get fetched, resized, and attached afterward. Otherwise a block showing 5 items out of an 80-item library would fetch, resize, and attach all 80 posters even though only 5 ever appear in the email, undermining the whole "keep message size sane" point of CID embedding. Referenced images are also fetched/resized concurrently rather than one at a time, and the "most watched" and "empty-pool fallback" item pools are fetched concurrently with each other rather than sequentially. Every adapter's image fetch (`fetchImage`/`fetchOpdsImage`) is also now bounded by a 10s `AbortSignal.timeout()` — since `resolvePosterPlaceholders` awaits every referenced item's image via `Promise.all`, one source that hangs instead of erroring would otherwise stall the whole send indefinitely rather than failing that one item's poster softly.

  Also replaces every adapter client's `baseUrl.replace(/\/+$/, "")` trailing-slash trim with a new shared `trimTrailingSlashes()` helper (`@latestarr/adapter-core`) — a plain linear scan instead of a regex CodeQL flagged as a polynomial-time ("catastrophic backtracking") pattern on uncontrolled input.

  Also, from the same feedback:
  - **TV episode titles**: a `tv_episode` item's prominent title was just the bare episode name (e.g. "Winter Is Coming"), with the series name buried in the subtitle — it now leads with the series title, with "SxxExx - Episode Name" as the subtitle, for both Plex and Tautulli. Rendered items also now show a release date alongside the added date when the source provides one.
  - **Content-kind labeling**: BookLore-family items are now labeled "Ebook", "Comic", or "Book" (derived from the OPDS acquisition link's MIME type), and Audiobookshelf items "Audiobook" or "Podcast", surfaced as a small badge next to the title in both the default template and the Media List block — without widening the shared `MediaKind` enum for it.
  - **Smarter Media List blocks**: a new "Random order" trait picks random items from the matching pool instead of always the first N; a new "Show all items in the period" trait removes the count cap entirely; and a new "When nothing matches this period" trait offers a random-items-instead fallback (sampled from an all-time pool, only fetched when a block actually needs it) or a plain link back to the source, instead of silently rendering an empty section.

- Updated dependencies [f18f469]
  - @latestarr/adapter-core@0.7.0

## 0.6.0

### Patch Changes

- @latestarr/adapter-core@0.6.0

## 0.5.0

### Patch Changes

- @latestarr/adapter-core@0.5.0

## 0.4.6

### Patch Changes

- @latestarr/adapter-core@0.4.6

## 0.4.5

### Patch Changes

- @latestarr/adapter-core@0.4.5

## 0.4.4

### Patch Changes

- @latestarr/adapter-core@0.4.4

## 0.4.3

### Patch Changes

- @latestarr/adapter-core@0.4.3

## 0.4.2

### Patch Changes

- @latestarr/adapter-core@0.4.2

## 0.4.1

### Patch Changes

- @latestarr/adapter-core@0.4.1

## 0.4.0

### Patch Changes

- @latestarr/adapter-core@0.4.0

## 0.3.0

### Patch Changes

- @latestarr/adapter-core@0.3.0

## 0.2.0

### Minor Changes

- dc5a521: Add an optional `fetchPopularItems` capability to the `SourceAdapter` contract for ranking items by watch activity ("most watched this week") instead of recency, and implement it for Tautulli via `get_home_stats`. This lays the data groundwork for the newsletter builder's "Most Watched" sort option.

### Patch Changes

- Updated dependencies [dc5a521]
  - @latestarr/adapter-core@0.2.0
