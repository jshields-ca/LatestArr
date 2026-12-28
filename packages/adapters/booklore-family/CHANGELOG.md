# @latestarr/adapter-booklore-family

## 0.14.0

### Minor Changes

- [#552](https://github.com/jshields-ca/LatestArr/pull/552) [`5a2512f`](https://github.com/jshields-ca/LatestArr/commit/5a2512f536a0da2fec03a29d2c2c1e87b9aef174) - **New:** BookLore, BookOrbit and Grimmory sources can now read only the libraries you choose, the same way Plex, Jellyfin and the other sources do: on a newsletter, under **Sources**, pick **Only these** and tick the libraries to include. Useful for leaving out a comics or magazines library. Thanks to [crispybegs](https://github.com/crispybegs) for the sample feeds that made this possible. ([#543](https://github.com/jshields-ca/LatestArr/issues/543))

  For this to pick up the newest books, leave the OPDS account's sort order at its default, **Recent**.

  <details><summary>Technical details</summary>

  With libraries chosen, the adapter reads each one's `/api/v1/opds/catalog?libraryId=N` feed (the link from `/api/v1/opds/libraries`, numeric id only, always requested on the source's own base URL) newest first back to the lookback window, then merges them newest first, each book once, capped at the newsletter's item limit. With **All libraries** it reads `/api/v1/opds/recent` as before. Libraries are listed and saved by that catalog number, since the entry ids (`urn:bookorbit:library:5`) don't fit a library filter; one with no catalog link isn't offered. A chosen library that no longer exists is skipped.

  </details>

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

### Patch Changes

- [#423](https://github.com/jshields-ca/LatestArr/pull/423) [`1641b29`](https://github.com/jshields-ca/LatestArr/commit/1641b298992b30ee0cc052419ac23013217a59da) - **Improved:** Updated the library that reads BookLore, BookOrbit and Grimmory feeds, clearing a low-severity security alert. LatestArr wasn't exposed: the problem needs a parser option it doesn't use.

  <details>
  <summary>Technical details</summary>

  fast-xml-parser 5.11.2 → 5.12.0 ([#423](https://github.com/jshields-ca/LatestArr/issues/423)), with strnum 2.5.1 and is-unsafe 2.0.3. Clears GHSA-474x-hrwr-fgx4 (quadratic CPU use on unterminated tags inside a stop node), which needs the non-default `stopNodes` option; `booklore-client.ts` sets only `ignoreAttributes` and `attributeNamePrefix`. No code change. Checked by parsing the same feed of 24 awkward values (numbers, leading zeros, exponents, CRLF line endings, entities, CDATA) with both versions and LatestArr's parser options: the output is identical.

  </details>

- [#442](https://github.com/jshields-ca/LatestArr/pull/442) [`cd3c79a`](https://github.com/jshields-ca/LatestArr/commit/cd3c79aab8930a130408118425a9602376c00dd5) - **Fixed:** BookLore, BookOrbit and Grimmory sources showed a book whose title is only digits wrongly: "007" appeared as "7" and "1.50" as "1.5". Titles, authors and descriptions now show exactly as the library has them.

  <details>
  <summary>Technical details</summary>

  Fixes [#426](https://github.com/jshields-ca/LatestArr/issues/426). The OPDS feed was parsed with fast-xml-parser's defaults, which turn a text node that looks like a number into a JavaScript number. `parseTagValue: false` keeps text as text, and `parseAttributeValue: false` is now set explicitly. `dc:issued` no longer needs converting back to a string. Entry ids were affected the same way (a numeric `<id>` such as `0042` became `42`); the three apps use `urn:` ids, so no links change.

  </details>

- Updated dependencies [[`3b91fa8`](https://github.com/jshields-ca/LatestArr/commit/3b91fa8908bc05b162b5c865b416720a793236a5), [`4c40059`](https://github.com/jshields-ca/LatestArr/commit/4c40059ff65eb616934d32ae7d4bfc034980ebf5), [`a8cfa6d`](https://github.com/jshields-ca/LatestArr/commit/a8cfa6d007fa6ae3415d5563f84b59e4b738edfe), [`7a4b14a`](https://github.com/jshields-ca/LatestArr/commit/7a4b14afbab3026a110b8f29870d0ed11a813f83)]:
  - @latestarr/adapter-core@0.13.0

## 0.12.8

### Patch Changes

- Updated dependencies []:
  - @latestarr/adapter-core@0.12.8

## 0.12.7

### Patch Changes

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

### Patch Changes

- [#170](https://github.com/jshields-ca/LatestArr/pull/170) [`59845f4`](https://github.com/jshields-ca/LatestArr/commit/59845f425654c5363990dbaaa4d06807bbac17c7) Thanks [@jshields-ca](https://github.com/jshields-ca)! - **Fixed:** A book's release year from Book Orbit/BookLore could show one year earlier than its actual publication year, for anyone self-hosting in a timezone west of UTC.

  <details>
  <summary>Technical details</summary>

  `mapEntry()` in `packages/adapters/booklore-family/src/booklore-adapter.ts` built `releaseDate` from OPDS's `dc:issued` field via `new Date(issued)`. `dc:issued` only ever appears as a bare 4-digit year (e.g. `"2020"`), and `new Date("2020")` parses that as UTC midnight — reading it back with local-time getters (`getFullYear()`, `toLocaleDateString()`, ...) in any negative-UTC-offset timezone rolls it back to December 31 of the previous year.

  Also the root cause of a flaky test (`booklore-adapter.test.ts`'s "maps entries and filters by the since cutoff", filed as [#164](https://github.com/jshields-ca/LatestArr/issues/164)) that only failed on a non-UTC-configured machine.

  Fixed by constructing the date in local time (`new Date(Number(issued), 0, 1)`) when `dc:issued` is a bare year, so the year survives the round trip regardless of the host's timezone. A full date string, should one ever appear, still goes through the plain `Date` parser unchanged.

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

- 20b13fd: Add a BookLore-family adapter (`@latestarr/adapter-booklore-family`) covering BookLore and its compatible forks BookOrbit and Grimmory. These expose their library through OPDS (a standardized Atom-based catalog format, HTTP Basic Auth) rather than a stable internal REST API, so this adapter parses OPDS feeds directly. Since all three forks share the same OPDS surface, this ships as a single adapter factory rather than three near-duplicate implementations — `bookloreAdapter`, `bookOrbitAdapter`, and `grimmoryAdapter` differ only in their `kind` identifier.

### Patch Changes

- Updated dependencies [dc5a521]
  - @latestarr/adapter-core@0.2.0
