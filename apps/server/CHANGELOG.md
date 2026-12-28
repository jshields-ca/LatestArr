# @latestarr/server

## 0.14.0

### Minor Changes

- [#557](https://github.com/jshields-ca/LatestArr/pull/557) [`7d9703d`](https://github.com/jshields-ca/LatestArr/commit/7d9703d6fd1a88e2015e6c7d5c7c58299713223f) - **New:** a **Settings** page for admins ([#496](https://github.com/jshields-ca/LatestArr/issues/496)), under **System** in the sidebar, with the settings that apply to the whole install:

  - **Alerts** for failed sends and backups, which had their own Notifications page until now. Old links to it still work.
  - **Check for new releases**, which you can now turn off here as well as with `LATESTARR_UPDATE_CHECK`. When that variable is set, it wins, and the switch is locked and says so.
  - **Stay signed in for**: how long a sign-in lasts, 30 days by default.
  - **Keep send history**: forever by default, or from 30 days to 5 years. Each newsletter's latest send is always kept.
  - **System email**, the email server for password reset links. It moved here from the Email servers page.

  Each change is recorded on the Logs page with who made it. Your own name, password and SSO link are on **Your account**.

  <details><summary>Technical details</summary>

  - `GET` and `PATCH /api/settings/app` are for admins only. They take `updateCheck`, `sessionDays` (1 to 365) and `sendHistoryDays` (30 to 3650, or null), each validated strictly. Unknown keys are refused, so a request can't write the settings table's other keys (version, backup status, migration markers). They return `{ settings, locked }`, where `locked` names the environment variable behind a setting.
  - Settings are stored under the `appSettings` key. A change is written to `audit_events`.
  - Send history is trimmed at startup, once a day, and when the setting is lowered. Only finished sends older than the limit are deleted (their per-recipient results and kept images go with them), never a newsletter's latest.
  - The sign-in length applies to sessions created after a change. Existing sessions keep their expiry.

  </details>

- [#574](https://github.com/jshields-ca/LatestArr/pull/574) [`5ed8c4f`](https://github.com/jshields-ca/LatestArr/commit/5ed8c4f49652914d6a06c1fd7378618fd49721ba) - **New:** icons on buttons ([#403](https://github.com/jshields-ca/LatestArr/issues/403)). Each of **Your buttons** can show a small icon before its words: an app's icon (Plex, Jellyfin, Emby, Audiobookshelf, BookLore, BookOrbit, Grimmory, RomM, Tautulli), a symbol (play, film, book, music, calendar, chat and more) drawn in the button's text colour, or an image from an address. **Where to watch** buttons can show each app's icon too, with **Show each app's icon** under Buttons.

  - Icons go in the email as small PNG images, like an uploaded logo, so they show in Gmail and Outlook and don't depend on another site. An image address is copied into each email when it's sent; the preview links to it instead.
  - Off unless you choose one, so existing newsletters look the same after updating.
  - Code designs can use `{{icon.src}}` and `{{icon.width}}` inside `{{#each ctas}}` and `{{#each sourceButtons}}`.

- [#556](https://github.com/jshields-ca/LatestArr/pull/556) [`9338c29`](https://github.com/jshields-ca/LatestArr/commit/9338c290441947865e64e2e4dd984223d0a94247) - **New:** a newsletter can have its own **From address** ([#491](https://github.com/jshields-ca/LatestArr/issues/491)), next to its From name and Reply-to under **Delivery**. Only admins can change it. It has to be at the email server's domain, so it stays covered by your SPF, DKIM and DMARC setup. To send from another domain, turn on **Allow any From address** under the email server's **Sender identity**. Leave it off unless that server is set up to send for that domain. The field warns you when an address will land in spam or be refused.

  **Updated:** a send that the mail server refused because of its From address now says so, and points to the newsletter's From address.

  <details><summary>Technical details</summary>

  - New `smtp_profiles.allow_any_from` column (migration 0017, default off), set through `POST`/`PATCH /api/smtp-profiles` as `allowAnyFrom`.
  - `senderIdentity.fromEmail` is checked on `POST /api/newsletters` and `PATCH /api/newsletters/:id` only when it changes. It needs the admin role (otherwise 403), a chosen email server, and the email server's domain unless that server has `allowAnyFrom` (otherwise 400, with what to do). An address saved before this release keeps sending and saving other fields doesn't touch it, though the web app shows a deliverability warning. Anyone who can edit the newsletter can clear it, which goes back to the email server's address.
  - Domains are compared case-insensitively on the part after the last `@`. Subdomains count as different domains.

  </details>

- [#551](https://github.com/jshields-ca/LatestArr/pull/551) [`00e1d3b`](https://github.com/jshields-ca/LatestArr/commit/00e1d3b9f6fdf58a93cc09343b6e03cd3850ab39) - **New:** A newsletter's **From name** and **Reply-to** can be set in its **Delivery** settings, when you create it or later. Left blank, the email server's are used, as before. Until now they could only be set through the API ([#489](https://github.com/jshields-ca/LatestArr/issues/489)).

  <details>
  <summary>Technical details</summary>

  - Both fields write `senderIdentity` on `POST`/`PATCH /api/newsletters`. A cleared field is left out of the object rather than sent as `""`, and a `PATCH` that leaves no fields stores `null`. A `fromEmail` set through the API is kept as it is ([#491](https://github.com/jshields-ca/LatestArr/issues/491) will add a field for it).
  - The From name only changes the display name, never the address: `fromHeader` passes them separately ([#414](https://github.com/jshields-ca/LatestArr/issues/414)). Editors could already set these through the API, so the form doesn't widen who can.
  - `docs/deliverability.md` and `docs/self-hosting.md` say where to set them.

  </details>

- [#564](https://github.com/jshields-ca/LatestArr/pull/564) [`ecf88e5`](https://github.com/jshields-ca/LatestArr/commit/ecf88e5af501d9b27f8555c3942c3dfcad032b27) - **New:** A Pley source can sign in on Pley's own page instead of with a password ([#526](https://github.com/jshields-ca/LatestArr/issues/526)). LatestArr never sees the password, and its token can only read the libraries. It needs LatestArr at a public https address (`WEB_ORIGIN`) and Pley's "apps by other publishers" turned on; the username-and-password sign-in still works everywhere else. Where Pley's page can be used, the Add source dialog picks it for you.

  <details><summary>Technical details</summary>

  - OAuth 2.1 with PKCE, as one of Pley's "apps by other publishers": each install is its own app, whose client ID is `WEB_ORIGIN/api/pley/client.json` (served publicly, scope `library`, grant types `authorization_code` and `refresh_token`), and Pley sends the browser back to `WEB_ORIGIN/api/pley/callback`. `GET /api/pley/oauth` and `POST /api/pley/authorize` are admin only. The sign-in waits in memory for 10 minutes, bound to the admin who started it, and the `iss` Pley sends back is checked. The browser signs in at the source's Public URL when it has one.
  - New optional `SourceConnectionConfig.saveCredentials`: an adapter that has to change its credentials saves them through it (and updates `credentials` in place for the rest of that use). The server passes it wherever it builds a source's config.
  - Pley's access tokens last an hour. Its refresh tokens each work once, and one used twice ends the sign-in, so refreshes are shared by everyone holding the same token, and a token's replacement is remembered for anyone who read it before it was saved. A refresh token goes out only after a fresh server proof. If Pley refuses an access token, LatestArr renews it and tries once more. Deleting the source revokes the grant.
  - Pley's sign-in metadata must name the Base URL's own origin as its issuer and keep its consent page on that origin. LatestArr keeps only the page's path and puts it on the Base URL's (or Public URL's) origin, so the browser only goes to an address the admin typed. A source's Base URL must now be `http://` or `https://` (other schemes were never usable).

  </details>

- [#563](https://github.com/jshields-ca/LatestArr/pull/563) [`e459a2e`](https://github.com/jshields-ca/LatestArr/commit/e459a2e8cd70ffc4619f776853b0f6d6320d140a) - **New:** Pley is a source ([#526](https://github.com/jshields-ca/LatestArr/issues/526)). Newsletters can list Pley's new movies, TV episodes, music and audiobooks, with Watch on Pley buttons, library choice, and user import. Pley has no API key for its own API, so you sign in with a Pley username and password (and a two-step code, if the account uses it): LatestArr keeps only the sign-in Pley gives back, never the password, and signs it out when you delete the source. Thanks to [buddhaCode](https://github.com/buddhaCode) for asking for it and explaining how Pley works.

  <details><summary>Technical details</summary>

  - New `packages/adapters/pley`, using Pley's native `/api` (session token as `Authorization: Bearer`, `X-Pley-Features: audiobooks` so audiobook libraries show). Movies, albums and audiobooks are read from `/api/libraries/{id}/items?sort=added`; TV walks shows in that order (by newest episode), reading each show's seasons and episodes, and stops at the first show whose newest episode is older than the window (at most 200 shows). Item links go to `/item/{id}` on the Public URL.
  - Before the token is sent, the server proves it's the one signed in to: an HMAC-SHA256 answer to a random challenge on `GET /api/server`, under the key from `GET /api/server/proof-key` (kept with the token), believed for 30 minutes. A Pley without proofs is not checked.
  - With "Show each item once across servers" on, episodes get their show's IMDb/TMDB IDs from `GET /api/items/{show}`. Movies get none: asking for a movie's details starts Pley reading its video ahead.
  - New optional adapter hooks: `prepareCredentials` (turns typed credentials into what's stored, at add and when credentials are typed again; `SignInError` with `needs` gives a 400 naming the field, an unreachable server a 502) and `releaseCredentials` (best-effort, on delete and on signing in again).

  </details>

- [#554](https://github.com/jshields-ca/LatestArr/pull/554) [`2cb48fd`](https://github.com/jshields-ca/LatestArr/commit/2cb48fd24a7cf5abe16b608b88b3d622f83e0cfa) - **New:** podcasts get their own **Podcasts** section ([#511](https://github.com/jshields-ca/LatestArr/issues/511)). Audiobookshelf podcast libraries now bring in each newly downloaded episode, not just shows added for the first time, and a design folds a podcast's new episodes into one row ("3 new episodes"), as it does for TV. It's off until you turn it on: on a newsletter's **Sources**, turn on **Podcasts** next to **Includes** under your Audiobookshelf source. The section can be renamed and moved in a design like the others. Raised by [crispybegs](https://github.com/crispybegs) in [#510](https://github.com/jshields-ca/LatestArr/issues/510).

  **Updated:** podcasts no longer appear in the **Audiobooks** section. Before, a podcast show added for the first time was listed there as an audiobook with a "Podcast" badge, and new episodes of shows you already had never showed up.

  <details><summary>Technical details</summary>

  - New media kind `podcast_episode` (section key `podcast` in a design's wording, counted as "podcast episodes"; renaming the section changes only its heading, as for TV). Missing from a saved design's section order, it goes last.
  - Audiobookshelf reads a podcast library's episodes from its home page **Newest Episodes** shelf (`GET /api/libraries/:id/personalized?limit=N`), the only list of episodes by date downloaded; Audiobookshelf limits it to the last 60 days. Each episode is titled with its podcast's name, with the episode title as subtitle, the podcast's cover, the episode length, and a link to the podcast's page (Audiobookshelf has no page per episode).
  - `supportsMediaKinds` is now `["audiobook", "podcast_episode"]` with `defaultMediaKinds: ["audiobook"]`, so existing newsletters don't change until a podcast kind is chosen. Podcast libraries list as `podcast_episode` in the library picker. Every read now lists the libraries first to tell book libraries from podcast ones.

  </details>

- [#559](https://github.com/jshields-ca/LatestArr/pull/559) [`5f5cb05`](https://github.com/jshields-ca/LatestArr/commit/5f5cb056596c06784cfcd17cf391317a1c4f08c4) - **New:** **Show each item once across servers** ([#392](https://github.com/jshields-ca/LatestArr/issues/392)), for two servers over the same files, like Plex and Jellyfin or Emby. Turn it on under a newsletter's sources: a film, episode or audiobook both servers have is listed once, from the source listed first, when they give it the same IMDb, TMDB, TVDB or ISBN. It's off unless you turn it on, so nobody's newsletter changes on upgrade.

  <details><summary>Technical details</summary>

  - New `NewItem.outsideIds` (`imdb`, `tmdb`, `tvdb`, `isbn`, `asin`) and `NewItem.show` (the show's IDs with season and episode numbers), normalised by `outsideIdsFrom` in adapter-core: IMDb ids lowercased, ISBN-10 written as ISBN-13, anything that doesn't look like an ID dropped.
  - Plex asks for `includeGuids=1` on each library's recently added list. Jellyfin and Emby ask for the `ProviderIds` field. Audiobookshelf reads `isbn` and `asin` from a book's metadata.
  - With the setting on (`fetchRecentItems({ outsideIds: true })`), Plex and Jellyfin/Emby also look up the shows of new episodes and seasons, 50 to a request and at most 150 shows per read. A failed lookup only loses the show's IDs.
  - `mergeAcrossServers` runs after the same-server merge ([#391](https://github.com/jshields-ca/LatestArr/issues/391)). Items match when they're from different sources, of the same kind, and share any ID. An episode matches on its own IDs or on its show's IDs plus season and episode. A season row is left out when another source listed new episodes of it ([#466](https://github.com/jshields-ca/LatestArr/issues/466)). The kept copy gains details only the other had, as with Plex and Tautulli.
  - New `newsletters.show_once_across_servers` column (migration 0019, default off), set with `PATCH /api/newsletters/:id`.
  - Not yet covered: Tautulli and BookLore-family sources carry no outside IDs here, so their items are always listed. Most watched is not merged.

  </details>

- [#555](https://github.com/jshields-ca/LatestArr/pull/555) [`e4a5416`](https://github.com/jshields-ca/LatestArr/commit/e4a5416376cdc6a2b98a2c0c00c58517ed75faec) - **New:** a failed send now says why ([#512](https://github.com/jshields-ca/LatestArr/issues/512)). Open the send's **Details** in **History**: each person who didn't get it shows the reason in plain words, such as "LatestArr couldn't connect to the email server", with the mail server's own message under it. When everyone failed for the same reason, it's said once at the top, with a link to **Email servers**.

  **New:** each newsletter's row shows its **next send** and how its **last send** went. Click **Last send** to open its History. A newsletter that can't send says so on its row, such as "Won't send: no email server", and turning on **Scheduled** for one warns you.

  **Updated:** a source counts as tested once a preview or send has read it, so it no longer shows as "Not yet tested" on Sources and the dashboard after it has worked.

  **Updated:** small headings are in sentence case rather than all caps, and the newsletter form no longer says "Schedule" twice. An email server that isn't picked reads "None chosen".

  **Fixed:** loading pages no longer counts toward the rate limit, so reloading a few pages quickly can't show a "Rate limit exceeded" error page. The limit still covers the API.

  <details><summary>Technical details</summary>

  - `GET /api/newsletters` adds a `summary` to each newsletter: `sourceCount`, `recipientCount` (active, subscribed people across its groups, each counted once), `nextSendAt` (null when paused) and `lastRun` (`id`, `status`, `startedAt`, `finishedAt`, `itemCountIncluded`, `recipientCount`). Other newsletter responses are unchanged.
  - A preview, test send or send that reads a source sets its status to `ok`, `lastCheckedAt` to now and clears `lastError`. A failure doesn't change the status. Only Test does that.
  - The global rate limit (300 requests a minute) now applies only to `/api/*`. The stricter limits on sign-in routes are unchanged.

  </details>

- [#550](https://github.com/jshields-ca/LatestArr/pull/550) [`7de849b`](https://github.com/jshields-ca/LatestArr/commit/7de849b60cb6d58e3163a0e707c56d3cd82a33bd) - **New:** Choose where each source's **Where to watch** button appears. Edit a source on **Sources** and turn sections off under **Where to watch**: for example, turn off Books and Audiobooks on Jellyfin when your books live in BookOrbit, and only **Read on BookOrbit** shows there. The choice applies to every newsletter and doesn't change what's read from the source. Sources you don't change keep the buttons they have today. Thanks to [chiefcastor](https://github.com/chiefcastor) for asking ([#540](https://github.com/jshields-ca/LatestArr/issues/540)).

  <details>
  <summary>Technical details</summary>

  - New nullable `source_connections.watch_kinds` (migration `0016_where_to_watch`). Null means every kind, as before. `POST` and `PATCH /api/sources` take `watchKinds` (media kinds, or `null` to reset); kinds the source doesn't have are dropped, and a choice of all of them is stored as `null` so a kind the source gains later shows its button too.
  - `buildSourceButtons` keeps only the chosen kinds. A source left with none gets no button anywhere, including the top and end placements. Sources sharing a Public URL (Plex and its Tautulli) still make one button, under every kind either one keeps.
  - The design editor's sample uses the same choice.

  </details>

- [#558](https://github.com/jshields-ca/LatestArr/pull/558) [`ed6e01e`](https://github.com/jshields-ca/LatestArr/commit/ed6e01e40b47a110486c329e1bb4fdb456cdb971) - **New:** a **Your account** page for your own settings ([#496](https://github.com/jshields-ca/LatestArr/issues/496)), in place of the Edit profile dialog. They're saved to your account so they follow you to any browser:

  - **Name, password and SSO link**, as before.
  - **Theme:** dark, light, or match your device. The theme button in the header saves to your account too.
  - **Time zone and clock:** show dates in a time zone of your choice, on a 12-hour or 24-hour clock. Newsletters keep their own time zone for sending.
  - **Sign-ins:** see each browser or device you're signed in on, when it was last used, and sign one out, or **Sign out everywhere else**.
  - **Update notices** (admins): turn off the new release notice. A security release still shows. Hiding a notice until the next release now holds in every browser, not just the one you hid it in.

  <details><summary>Technical details</summary>

  - New `users.preferences` (JSON) and `sessions.last_seen_at` columns (migration 0018). Preferences are checked one by one with a strict schema (`theme`, `timeZone`, `timeFormat`, `updateNotices`, `dismissedUpdate`), so an unknown key or time zone is refused, and a stored value that no longer parses falls back to its default.
  - `PATCH /api/auth/me` takes `preferences` (only the keys sent change). `GET /api/auth/me` and sign-in return them.
  - `GET /api/auth/sessions` lists your own sessions that haven't expired. `DELETE /api/auth/sessions/:id` signs one out, and `POST /api/auth/sessions/sign-out-others` signs out all but the current one. The id shown is a hash of the stored key, never the cookie or the key itself, and only your own sessions can be signed out. Sign-outs are logged.
  - `last_seen_at` is written at most every 5 minutes per session.
  - Until the account has a theme, each browser keeps its own, so nobody's theme changes on upgrade.

  </details>

### Patch Changes

- [#566](https://github.com/jshields-ca/LatestArr/pull/566) [`daca080`](https://github.com/jshields-ca/LatestArr/commit/daca080db4100c8d9daab20606c104f8b98b379d) - **Changed:** easier-to-read small text in emails ([#499](https://github.com/jshields-ca/LatestArr/issues/499)), and help for Gmail's phone apps in dark mode ([#384](https://github.com/jshields-ca/LatestArr/issues/384)). The Default design otherwise looks the same.

  - Dates, "and 3 more", "From the library" and the footer now read at 4.5:1 or better (WCAG AA). On the Default design they use Secondary text (#7c5a68 in place of #9c8290, which was 3.5:1). A custom design keeps its fainter shade wherever that already passes.
  - The date line under each item is shorter, so it no longer wraps mid-date on a phone: "Added Dec 20 · Out Jun 4, 2026".
  - Type badges (Movie, Ebook, "3 new episodes") are 12px, up from 11px.
  - The design editor warns when a logo looks like dark lettering on a transparent background and has no dark mode version, and a dark design's hint now says Gmail's iPhone app may still turn it light.
  - The README's known-gaps line now says what Gmail's apps do and what to avoid in a custom design.

  <details><summary>Technical details</summary>

  - `render/design.ts`: the palette's `subtle` colour is Secondary text faded 30% only when that clears 4.5:1 on both the card and the page tint, otherwise Secondary text itself. The hand-tuned `#9c8290` is gone, and the dark-mode rule for `subtle` is left out when it's the same colour as Secondary text. `default-design.snapshot.test.ts` was updated on purpose.
  - New item variables `{{addedAtShort}}` ("Dec 20") and `{{releaseDateShort}}` ("Jun 4, 2026"), following the design's date order, for code designs too. `{{addedAtFormatted}}` and `{{releaseDateFormatted}}` are unchanged.
  - The logo check (`lib/logo-tone.ts`) samples the image on a 64px canvas in the browser. A logo URL on a site that doesn't allow cross-origin reads can't be checked, so it gets no warning.

  </details>

- [#581](https://github.com/jshields-ca/LatestArr/pull/581) [`02878fd`](https://github.com/jshields-ca/LatestArr/commit/02878fdedf6e8fc1100567152a0a94bea5b35859) - **Security:** Building an email from a design now happens on its own thread, with a time and memory limit, so a very complex code design can no longer hold up the rest of LatestArr while it renders. One that goes past the limit is refused with a message saying so. Viewers can still preview every saved design, but previewing code that isn't saved now needs the Editor role, as writing it always has. Only someone signed in to your LatestArr could have caused this. Emails come out exactly the same.

- [#573](https://github.com/jshields-ca/LatestArr/pull/573) [`d539264`](https://github.com/jshields-ca/LatestArr/commit/d53926405ce7b7378275e5f4ff1aca9da649a382) - **Security:** Updated Fastify to 5.12.10 for GitHub's high advisory [GHSA-xf8g-mcp2-r5vm](https://github.com/advisories/GHSA-xf8g-mcp2-r5vm), along with Nodemailer 10.6.7 and the rest of [#565](https://github.com/jshields-ca/LatestArr/pull/565). Fastify could send a protected response after its sign-in check had already said no, if the client hung up at just the wrong moment and a later hook was still running. LatestArr's sign-in check and two of its recipient routes are built that way, so the advisory applies on paper; we couldn't make it happen against LatestArr, but there's no reason to wait on it. No action is needed beyond updating as usual.

- [#575](https://github.com/jshields-ca/LatestArr/pull/575) [`ecc9bc3`](https://github.com/jshields-ca/LatestArr/commit/ecc9bc35dc60456e51f58df46bd23bfaf88bc39d) - **Security:** Cleared GitHub's advisories for `parse5` ([GHSA-wp8c-jm64-5g84](https://github.com/advisories/GHSA-wp8c-jm64-5g84), high) and `postcss-selector-parser` ([GHSA-67xj-gfww-g738](https://github.com/advisories/GHSA-67xj-gfww-g738), moderate), both ways to make the server spend a long time on specially crafted input. Both come in through MJML, which LatestArr uses to build each email: `parse5` reads the email's HTML and `postcss-selector-parser` reads a design's Custom CSS. The worst case was a slow or stuck render, not access to anything. MJML hasn't updated them yet, so LatestArr now asks for the fixed versions itself (`parse5` 8.1.1, `postcss-selector-parser` 7.2.1); emails come out byte-for-byte the same. No action is needed beyond updating as usual.

- [#583](https://github.com/jshields-ca/LatestArr/pull/583) [`9d85560`](https://github.com/jshields-ca/LatestArr/commit/9d85560e27088f4feb6d1530eb849493cb855e52) - Two small email fixes found while testing 0.14.0. In the plain-text part of an email, the counts under the date range now read "3 movies, 2 episodes" instead of running together as "3 movies2 episodes". And a code design saved before 0.14.0 keeps the dark mode colour for its faintest text (the footer and dates), which the new Default readability changes had left out.

- [#576](https://github.com/jshields-ca/LatestArr/pull/576) [`e246e17`](https://github.com/jshields-ca/LatestArr/commit/e246e1759dce57c4956dedd1603c25d02e725a24) - **Improved:** the pages under **System** are easier to scan, and there's one fewer of them.

  - **Settings** and **Your account** share one layout: what each group is for on the left, its settings on the right, and one **Save changes** for the page.
  - **Backups:** the schedule reads as a sentence, with **Change** beside it. Each backup has its own **Restore steps**, with its file name already in the commands.
  - **Users:** what each role can do is above the list, before you choose one.

  <details><summary>Technical details</summary>

  - `/notifications` redirects to `/settings#alerts`. The API is unchanged: Settings still saves through `PATCH /api/settings/app`, `PUT /api/notifications` and `PUT /api/settings/system-mail`, and sends only the parts that changed. If one is refused, the others stay saved and the page says which wasn't.
  - Your account saves everything in one `PATCH /api/auth/me`. The password fields only appear after **Change password**, so a browser's saved password can't leave unsaved changes behind.
  - Dropdowns now pass on `aria-describedby`, so a screen reader reads the hint beside **Clock** and the others that have one.
  - After linking SSO, the callback returns to `/account` rather than `/`.

  </details>

- Updated dependencies [[`66525a3`](https://github.com/jshields-ca/LatestArr/commit/66525a34f856ec17c07f514775017e8764e1accb), [`5a2512f`](https://github.com/jshields-ca/LatestArr/commit/5a2512f536a0da2fec03a29d2c2c1e87b9aef174), [`9338c29`](https://github.com/jshields-ca/LatestArr/commit/9338c290441947865e64e2e4dd984223d0a94247), [`ecf88e5`](https://github.com/jshields-ca/LatestArr/commit/ecf88e5af501d9b27f8555c3942c3dfcad032b27), [`e459a2e`](https://github.com/jshields-ca/LatestArr/commit/e459a2e8cd70ffc4619f776853b0f6d6320d140a), [`2cb48fd`](https://github.com/jshields-ca/LatestArr/commit/2cb48fd24a7cf5abe16b608b88b3d622f83e0cfa), [`5f5cb05`](https://github.com/jshields-ca/LatestArr/commit/5f5cb056596c06784cfcd17cf391317a1c4f08c4), [`7de849b`](https://github.com/jshields-ca/LatestArr/commit/7de849b60cb6d58e3163a0e707c56d3cd82a33bd), [`ed6e01e`](https://github.com/jshields-ca/LatestArr/commit/ed6e01e40b47a110486c329e1bb4fdb456cdb971)]:
  - @latestarr/db@0.14.0
  - @latestarr/adapter-booklore-family@0.14.0
  - @latestarr/adapter-core@0.14.0
  - @latestarr/adapter-pley@0.14.0
  - @latestarr/adapter-audiobookshelf@0.14.0
  - @latestarr/adapter-plex@0.14.0
  - @latestarr/adapter-jellyfin@0.14.0
  - @latestarr/adapter-romm@0.14.0
  - @latestarr/adapter-tautulli@0.14.0
  - @latestarr/crypto@0.14.0

## 0.13.3

### Patch Changes

- [#536](https://github.com/jshields-ca/LatestArr/pull/536) [`a12f7a6`](https://github.com/jshields-ca/LatestArr/commit/a12f7a65261aa9bf02b4959f3d604fe61a1c2629) - **Security:** Cleared GitHub's three moderate advisories for `css-what` ([GHSA-4x64-245j-54h4](https://github.com/advisories/GHSA-4x64-245j-54h4), [GHSA-2xp8-p559-r942](https://github.com/advisories/GHSA-2xp8-p559-r942), [GHSA-9j36-46c5-8qff](https://github.com/advisories/GHSA-9j36-46c5-8qff)). `css-what` reads CSS selectors while newsletters are rendered. In LatestArr, the only selectors it sees come from a design's Custom CSS, which only editors and admins can write. They can already write any CSS they like, so this gave nobody new access. The worst a very unusual selector could do was make that design fail to render. No action is needed beyond updating as usual.

  <details>
  <summary>Technical details</summary>

  - `pnpm.overrides` now sets `css-what` to `^8.1.0`. Before, `mjml-core` pulled in 6.2.2 through `cheerio-select` and 7.0.0 through `svgo`, and neither has a release that allows 8.1 yet. css-what 8 is ESM-only, has the same API, and loads through `require()` on Node 24. `pnpm audit` reports no known vulnerabilities, and the render snapshots haven't changed. The override can go once `cheerio-select` and `svgo` require 8.1 or later themselves.
  - Removed the `cross-spawn@7` override from 0.13.2. ESLint's own `^7.0.6` range now resolves to 7.1.2.

  </details>

- Updated dependencies []:
  - @latestarr/adapter-audiobookshelf@0.13.3
  - @latestarr/adapter-booklore-family@0.13.3
  - @latestarr/adapter-core@0.13.3
  - @latestarr/adapter-jellyfin@0.13.3
  - @latestarr/adapter-plex@0.13.3
  - @latestarr/adapter-romm@0.13.3
  - @latestarr/adapter-tautulli@0.13.3
  - @latestarr/crypto@0.13.3
  - @latestarr/db@0.13.3

## 0.13.2

### Patch Changes

- [#519](https://github.com/jshields-ca/LatestArr/pull/519) [`eb0bc3c`](https://github.com/jshields-ca/LatestArr/commit/eb0bc3c105656596cf43538b8e906b7b201567e9) - **New:** Designs can choose the colours of the count bubbles under the date range (**23 episodes**, **9 movies**). **Count text** and **Count background** are under **Colours and font → More colours**. Until you set them, they follow **Secondary text** and the page tint, so existing designs look exactly as they did. Each bubble also has a `latestarr-count` class you can target from **Custom CSS**. ([#518](https://github.com/jshields-ca/LatestArr/issues/518))

  <details>
  <summary>Technical details</summary>

  - New `colors.countText` and `colors.countBackground` design settings, each a 6-digit hex colour or `null` for the default. They use the same strict hex check as the rest of the palette, as they reach the email's `style` attribute; anything else is rejected with 400.
  - When Count text is set, the bubble's outline is drawn from it the way the default outline is drawn from Secondary text. The design editor checks the pair's contrast once either colour is set.
  - In dark mode, chosen colours get dark versions like Secondary text and the label background do. These rules are scoped to `.latestarr-count`, so a colour the bubbles share with other text only changes the bubbles.
  - Custom CSS needs `!important` to override the bubbles' inline colours, for example `.latestarr-count { color: #0b5394 !important; }`. Colours set this way aren't adjusted for dark mode.
  - Applies to designs built from options. Designs switched to code keep the markup they have.

  </details>

- [#513](https://github.com/jshields-ca/LatestArr/pull/513) [`2b754e0`](https://github.com/jshields-ca/LatestArr/commit/2b754e012df96a465d65d66a799d29d290caca83) - **Security:** Cleared GitHub's critical advisory for `cross-spawn` ([GHSA-ghv9-86vm-4v8m](https://github.com/advisories/GHSA-ghv9-86vm-4v8m)), a command injection when spawning batch files on Windows. It didn't affect running LatestArr: `cross-spawn` only comes in through ESLint, a development tool, and isn't in the Docker image, which runs on Linux. No action is needed beyond updating as usual.

  <details>
  <summary>Technical details</summary>

  - `pnpm.overrides` pins `cross-spawn@7` to `^7.1.2` (was 7.0.6 through `eslint`), as for `glob` and `minimatch`. `pnpm audit` reports no known vulnerabilities.
  - `pnpm why --prod cross-spawn` finds nothing: it's a dev dependency only. The override can go once ESLint requires 7.1 or later itself.

  </details>

- [#530](https://github.com/jshields-ca/LatestArr/pull/530) [`215200a`](https://github.com/jshields-ca/LatestArr/commit/215200af17e43d80989b809155c16ea335cad563) - **Improved:** Custom CSS no longer stops dark mode for the parts it styles. A design whose custom CSS styled, say, the count bubbles kept their light colours in a dark-mode email app, while the rest of the email turned dark.

  <details>
  <summary>Technical details</summary>

  - Custom CSS is inlined with juice, which rewrites the whole `style` attribute of each element it touches as `color: #0b5394;` with spaces. The dark-mode rules match inline colours by value (`[style*="color:#0b5394"]`), so they missed those elements. With custom CSS, or in a design switched to code, each `[style*="prop:value"]` selector now also matches `prop: value`. Designs without custom CSS render exactly as before.

  </details>

- [#513](https://github.com/jshields-ca/LatestArr/pull/513) [`2b754e0`](https://github.com/jshields-ca/LatestArr/commit/2b754e012df96a465d65d66a799d29d290caca83) - **New:** Designs can choose the colours of the card's **Top edge**: one for a solid line, two for the airmail stripe's dashes. Each starts out following the accent (and airmail blue, or rose when the first dash is blue), and **Use default** puts it back. Switching between Solid and Airmail keeps the colours you chose. Existing designs look exactly as they did. The style options are now named **Solid line** and **Airmail stripe**.

  <details>
  <summary>Technical details</summary>

  - New `topEdgeColors: { first, second }` design setting, each a 6-digit hex colour or `null` for the default. Values are validated with the same strict hex check as the palette, as they reach the email's `style` and `bgcolor` attributes; anything else is rejected with 400.
  - In dark mode, chosen colours lighten the way the accent does (35% towards white), so the edge keeps its contrast on the dark card. The default colours are unchanged in dark mode, as before.
  - Applies to designs built from options. Designs switched to code keep the markup they have.

  </details>

- [#516](https://github.com/jshields-ca/LatestArr/pull/516) [`87a536e`](https://github.com/jshields-ca/LatestArr/commit/87a536ea025a3a56ba29fea1030912b4306ccfb2) - **New:** Admins see when a newer LatestArr release is out. **Update available** appears at the foot of the sidebar; click it, or the version number, for the release date, links to what's new and the upgrade notes, and the command to update. A release that fixes a security problem shows **Security update** instead, with a banner on the dashboard. **Hide until the next release** puts it away. Only admins see any of this.

  Once a day LatestArr asks GitHub for its latest release. The request carries nothing about your install, and GitHub sees only the server's IP address, as it does when Docker pulls the image. Set `LATESTARR_UPDATE_CHECK=false` to turn it off, and then no request is made. If your compose file is from an earlier release, add `LATESTARR_UPDATE_CHECK: ${LATESTARR_UPDATE_CHECK:-}` under `environment:` first, as the compose file only passes in the settings it lists.

  <details>
  <summary>Technical details</summary>

  - `UpdateChecker` (`apps/server/src/update-check.ts`) fetches `https://api.github.com/repos/jshields-ca/LatestArr/releases/latest` at startup and every 24 hours, with a generic `User-Agent`, a 10-second timeout, redirects refused and a 1 MB cap. The answer is validated with zod; only the version (strict `X.Y.Z`), the date and a release URL built from the version are kept. Drafts and pre-releases are skipped. A failed check is logged at debug level and keeps the last good answer.
  - `GET /api/update` (admins only, added to `security.test.ts`) returns the cached status. `/api/version` is unchanged. The browser never contacts GitHub, and no fetched text is rendered: the site links (`/docs/changelog#0132`, `/docs/installation/upgrading#upgrading-to-0132`, `/docs/security#0132`) are built from the version number.
  - A security release carries `<!-- latestarr:security -->` in its highlights file; `scripts/build-release-notes.mjs` keeps it in the release body (see "Security releases" in CONTRIBUTING.md).
  - Dismissing is per user, in the browser (`latestarr:update-dismissed:<user id>`).
  - `LATESTARR_UPDATE_CHECK` is passed through `docker-compose.yml` and documented in `.env.example` and `docs/self-hosting.md`, with a new "What LatestArr connects to" section.

  </details>

- Updated dependencies []:
  - @latestarr/adapter-audiobookshelf@0.13.2
  - @latestarr/adapter-booklore-family@0.13.2
  - @latestarr/adapter-core@0.13.2
  - @latestarr/adapter-jellyfin@0.13.2
  - @latestarr/adapter-plex@0.13.2
  - @latestarr/adapter-romm@0.13.2
  - @latestarr/adapter-tautulli@0.13.2
  - @latestarr/crypto@0.13.2
  - @latestarr/db@0.13.2

## 0.13.1

### Patch Changes

- [#488](https://github.com/jshields-ca/LatestArr/pull/488) [`e49aa81`](https://github.com/jshields-ca/LatestArr/commit/e49aa815742debb46faac303c0ab5e57fa403153) - **Fixed:** When an email groups several new episodes of a show into one row, they're now listed in order (S01E01, S01E02, S01E04) instead of the order they were added, which could read S01E04, S01E01, S01E02. The Users and Backups pages, and the log line about a different `ENCRYPTION_KEY`, now say "email servers" instead of "SMTP", like the rest of the app.

  <details>
  <summary>Technical details</summary>

  - **Episode order:** `groupEpisodes` in `render/mjml-template.ts` sorts each series' episodes by the season and episode number at the start of the subtitle (`S01E04 - …`, as the Plex, Jellyfin and Tautulli adapters write it). Episodes without a number go last, in their original order. The row itself keeps its place, at the series' newest episode.

  </details>

- [#504](https://github.com/jshields-ca/LatestArr/pull/504) [`b72d064`](https://github.com/jshields-ca/LatestArr/commit/b72d0648a24ea5a312e3da3e8615bd486ff04c6c) - **New:** On **Recipients**, you can now mark someone as unsubscribed when they ask to stop by replying to a newsletter, or any other way. Like using the link in a newsletter, it holds even if they're deleted and added again. Before, the only option was **Make inactive**, which is lost when someone is deleted, so they were signed back up when added again.

  - **Mark as unsubscribed** is in a person's **Edit** window, and **Mark unsubscribed** works on several ticked people at once. Editors can do this.
  - **Subscribe again**, for when someone asks to get newsletters again, is in the same window. Only admins can use it, and it's recorded on the **Logs** page.
  - **Unsubscribed** now says whether the person used the link or who marked them. A line above the list explains how **Inactive** (your pause, which isn't kept) differs from **Unsubscribed** (their choice, which is). Deleting someone says what happens if they're added again.

  <details>
  <summary>Technical details</summary>

  - **New routes:**
    - `POST /api/recipients/:id/unsubscribe` (editor) sets `unsubscribedAt` and `unsubscribedBy` (the editor's name), and adds the address to `unsubscribed_addresses`.
    - `POST /api/recipients/:id/resubscribe` (admin) clears both, removes the address from the list, and records an audit event.
    - `POST /api/recipients/bulk` takes `action: "unsubscribe"`.
  - **Migration `0015`:** adds `unsubscribed_by` to `recipients` and `unsubscribed_addresses`. Adding, importing, or changing the address of someone on the list carries it over, as `unsubscribedAt` already was.
  - **Inactive isn't kept:** being inactive is still not remembered when someone is deleted. That's deliberate, because it's a pause, not an opt-out.

  </details>

- [#502](https://github.com/jshields-ca/LatestArr/pull/502) [`3545c13`](https://github.com/jshields-ca/LatestArr/commit/3545c13e4ccbbc77dfd72d391ee12b408ff20e32) - **Fixed:** On a design with a dark background, notices (Info, Warning and Alert) showed the design's light text on a pale box, so they couldn't be read in the preview or in sent emails. A dark design's notice now has a dark box. If a design's text or link colour can't be read on a notice's box, the notice uses one that can.

  <details>
  <summary>Technical details</summary>

  - A notice uses the dark set of colours (bar, tint and icon) when the design's background is dark, and the light set otherwise. Before, it always used the light set.
  - The notice's text keeps the design's text colour when it reaches 4.5:1 against the tint (WCAG). Otherwise it's `#1c1a1b` on a light tint or `#f4f1f2` on a dark one, and dark mode turns `#1c1a1b` light.
  - Links in the notice keep the design's link colour when it reaches 4.5:1, and otherwise use the notice type's colour. Code designs get this as `noticeLinkColor`.

  </details>

- [#493](https://github.com/jshields-ca/LatestArr/pull/493) [`e9a91f7`](https://github.com/jshields-ca/LatestArr/commit/e9a91f7f1b0f953db412be69d46a41223c2571e7) - **Fixed:** Someone who unsubscribed was signed back up if they were deleted and added again, by hand, from a file or with **Import users**. Unsubscribing now holds for their address, so they're added back still unsubscribed. Also fixed:

  - Gmail and other mail apps' own Unsubscribe button could be turned away when many people pressed it within a minute.
  - When a Plex server and its Tautulli both had libraries chosen and one couldn't be reached, the newsletter went out without either, and nothing said so. It now fails and alerts, as when a source fails.
  - A show on two servers (Plex and Jellyfin, say) listed each new episode twice in its row; now once.
  - **Send to the rest** said someone had failed last time when they'd been skipped because they had unsubscribed.
  - A public IPv6 address in `PUBLIC_URL` was warned about as if it only worked on your own network.

  <details>
  <summary>Technical details</summary>

  - **Unsubscribed addresses:** a new `unsubscribed_addresses` table (migration `0014`) holds a SHA-256 of each unsubscribed address, lowercased and trimmed, never the address itself. Unsubscribing from the link adds it and subscribing again removes it. Adding a recipient (`POST /api/recipients`), importing (`POST /api/recipients/import`, also used by Import users) and changing a recipient's address (`PATCH`) set `unsubscribedAt` from it. At startup, everyone already unsubscribed is added to the list, so it works after upgrading from 0.13.0 and after restoring a 0.13.0 backup.
  - **One-click rate limit:** `POST /api/unsubscribe/:token` allows 600 a minute per address, up from 20, because mail providers send these from shared servers. The confirmation page's request keeps 20. Tokens are 122 random bits.
  - **Library choice:** when a source can't say which server it reads and another source may read the same one with libraries left out, the render throws instead of leaving both out. Previews answer 502 with the reason, and scheduled sends fail and alert. A choice that leaves a source no libraries in common is still only logged.
  - **Grouped episodes:** a folded row keeps the first copy of each subtitle.
  - **Send to the rest:** only `failed` and `bounced` results count as failed before; `skipped_unsubscribed` counts as not sent.
  - **`isPrivateOrigin`:** a bracketed IPv6 host is private only when unique-local (`fc00::/7`) or link-local (`fe80::/10`).

  </details>

- Updated dependencies [[`b72d064`](https://github.com/jshields-ca/LatestArr/commit/b72d0648a24ea5a312e3da3e8615bd486ff04c6c), [`e9a91f7`](https://github.com/jshields-ca/LatestArr/commit/e9a91f7f1b0f953db412be69d46a41223c2571e7)]:
  - @latestarr/db@0.13.1
  - @latestarr/adapter-audiobookshelf@0.13.1
  - @latestarr/adapter-booklore-family@0.13.1
  - @latestarr/adapter-core@0.13.1
  - @latestarr/adapter-jellyfin@0.13.1
  - @latestarr/adapter-plex@0.13.1
  - @latestarr/adapter-romm@0.13.1
  - @latestarr/adapter-tautulli@0.13.1
  - @latestarr/crypto@0.13.1

## 0.13.0

### Minor Changes

- [#464](https://github.com/jshields-ca/LatestArr/pull/464) [`88b44b6`](https://github.com/jshields-ca/LatestArr/commit/88b44b67f9c434f93982cf86cb0b22abbafe78db) - **Improved:** More of LatestArr's envelope look.

  - **The stamp in the header** sits at the same slight tilt as on the sign-in screen.
  - **Dialogs** have the airmail stripe along their top edge.
  - **Buttons for the main action** have a darker edge under them, like the stamp's, and press down onto it.
  - **Send started and Test sent** show the stamp and a postmark.
  - **Designs** can top the newsletter with an airmail stripe: in the design editor, under **Colours and font**, set **Top edge** to **Airmail stripe**. It uses your accent colour and airmail blue. Existing designs keep their solid line.

  <details>
  <summary>Technical details</summary>

  Approved options from the [#332](https://github.com/jshields-ca/LatestArr/issues/332) review.

  - **Design setting:** `topEdge: "solid" | "airmail"` (default `solid`). The airmail stripe is a row of table cells in the accent and `#2f5fb8`, not a CSS gradient, because email apps don't draw gradients reliably. Its dashes are straight, and the card's rounded corners clip it where the email app supports that. It sits directly in the card's `mj-wrapper`: inside a column, MJML would put it in a `<tbody>`, and browsers move a table out of there.
  - **Toasts:** a `sent` variant shows the stamp and postmark lines in place of the tick, hidden from screen readers. The stamp presses on once and stays still with reduced motion.
  - **Buttons:** the `default` variant uses `--primary-edge` and translates on press. It replaces the hover lift and light sweep (`.btn-glint`, removed).
  - **Dialogs:** `DialogContent` adds `.airmail-stripe` along its top. `docs/ui-guidelines.md` now says where the stripe and the stamp's press belong.

  </details>

- [#444](https://github.com/jshields-ca/LatestArr/pull/444) [`afd0bdc`](https://github.com/jshields-ca/LatestArr/commit/afd0bdc63190539ddafe033c49c9750cf86881c4) - **New:** When a section has more new items than its limit, it ends with how many were left out: "+ 76 more books".

  - **Linked** to the source's Public URL when it has one, so people can go and see the rest. Without one it's just the count, rather than a link to an address recipients might not reach.
  - **TV** counts shows when a show's episodes are grouped, and episodes when they aren't. Other sections use their own name, including one you've renamed.
  - **On by default,** and only shown when something was left out. Turn it off with **Say how many more** under the design's **Sections**.
  - **Code designs** can add it with `{{#moreFor}}`, given the same arguments as the `{{#mediaList}}` above it.

  Thanks to crispybegs for the idea ([#362](https://github.com/jshields-ca/LatestArr/issues/362)).

  <details>
  <summary>Technical details</summary>

  Closes [#362](https://github.com/jshields-ca/LatestArr/issues/362). A `moreFor` Handlebars helper repeats `mediaList`'s filtering and grouping to count the rows past its `count` (or `MAX_SHOWN_ITEMS`), and renders its block with `{count, label, url}`. `url` comes from a new `publicLinksByContentType` in the render context, built from linked sources' Public URLs only; the existing `sourceLinksByContentType` falls back to a source's own address, which can be an API host. Design settings gain `sections.showMore` (default true). The Default design's rendered email is unchanged unless a section overflows.

  Linking to each app's own "recently added" view, suggested on the issue, isn't in this change: it needs checking app by app for a stable address.

  </details>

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

- [#447](https://github.com/jshields-ca/LatestArr/pull/447) [`fbce2f0`](https://github.com/jshields-ca/LatestArr/commit/fbce2f0bc9053fecb267187780abc51ee2612c85) - **New:** A design can carry a highlighted notice: a title and a short note, as **Info**, **Warning** or **Alert**. Good for "Maintenance on Saturday" or "Verify with the email you use for Plex".

  - Add it under the design editor's **Text**: choose its type, write a title and some text (with the same formatting as the intro), and put it after the intro or before the footer note.
  - Each type has its own colour, as a tinted box with a bar down the left and a small icon, in light and dark mode.
  - **Code designs** get it as `{{notice.title}}`, `{{notice.body}}` and `{{notice.type}}`.

  <details>
  <summary>Technical details</summary>

  Closes [#402](https://github.com/jshields-ca/LatestArr/issues/402), in the style picked during review (N1). Design settings gain `content.notice` (`type`, `title` up to 100 characters, `body` up to 1,000, `placement`). The title is escaped and the text goes through `render/notes.ts` like the intro, so neither can add markup or unsafe links. The colours are fixed per type rather than taken from the palette, so a warning always reads as one, and each has a dark-mode pair in the design's dark-mode CSS. The icon is a coloured circle with "i", "!" or "×" drawn in HTML rather than an image, so there's nothing to host or fetch and it shows with images off; its glyph colour (`#fffffe`) is unique so dark mode can recolour it without touching button text. One notice per design for now.

  </details>

- [#438](https://github.com/jshields-ca/LatestArr/pull/438) [`3633272`](https://github.com/jshields-ca/LatestArr/commit/36332729c0093b536161337bd71a76341c6b56f9) - **New:** On the Recipients page, see who is in which group, and change several people at once.

  - **Groups in the table:** each person's groups show beside their email, and a menu next to the search box narrows the list to one group, or to people in no group.
  - **Tick several people:** a box on each row, one in the heading for the whole page, and **Select all** for everyone who matches the search and group filter.
  - **Change them together:** make them active or inactive, add them to a group, remove them from one, or delete them. Delete asks first and says how many.
  - **One line on the Logs page** for each change, saying how many people it changed and naming them.

  Deleting someone, alone or with others, now also says that they'll go from the list of who past sends went to. That was already the case; the message didn't mention it.

  <details>
  <summary>Technical details</summary>

  Audit finding 13 from the UI review ([#332](https://github.com/jshields-ca/LatestArr/issues/332)) and [#400](https://github.com/jshields-ca/LatestArr/issues/400). `GET /api/recipients` also returns `memberships` (`{ recipientId, groupId }` pairs), so the table shows and filters by group without a request per person. `POST /api/recipients/bulk` takes `{ action, ids, groupId? }` with `action` one of `activate`, `deactivate`, `addToGroup`, `removeFromGroup` or `delete`, up to 5,000 ids, and needs the editor role like the single-recipient routes. It runs in one transaction, skips ids that don't exist, and answers `{ changed, requested }`, where `changed` counts only the people it altered. Its log entry names up to 25 addresses.

  In the web app the actions replace the search row while anyone is ticked, so the search and filter can't change under a selection; from 1024px up the table doesn't move when the first box is ticked. The Groups column shows from 1280px, and under the name below that.

  </details>

- [#443](https://github.com/jshields-ca/LatestArr/pull/443) [`5e95e0f`](https://github.com/jshields-ca/LatestArr/commit/5e95e0f22c7fcb45354497fac14e9e953e1ae19e) - **New:** A design can rename its sections and put the day before the month: "Films" for "Movies", and "29 September 2026".

  - **Section names:** in the design editor's new **Wording** panel, give any section its own name. It's used for the heading, the section's Browse button, the counts under the title ("9 films"), and each item's badge ("Film"). Blank keeps the default.
  - **Dates:** "September 29, 2026" or "29 September 2026", in the email and its subject line.
  - **Use UK English** sets both at once: Films, and the day first.
  - **Code designs** get the names as `{{sectionNames.movie.heading}}` and `{{sectionNames.movie.browse}}`, and their dates follow the same order.

  Thanks to crispybegs for asking ([#390](https://github.com/jshields-ca/LatestArr/issues/390)).

  <details>
  <summary>Technical details</summary>

  Closes [#390](https://github.com/jshields-ca/LatestArr/issues/390). `render/wording.ts` gathers what a design can change: section names, count words and date order. Design settings gain `wording: { dateOrder, sectionNames }`, each name up to 40 characters. The default design no longer writes "Movies" into its markup: headings read `{{sectionNames.<section>.heading}}` and the library link `label=sectionNames.<section>.browse`, so a name is escaped by Handlebars like any other value and can't add markup or template code. The Default design's rendered email is unchanged (its snapshot test passes as it was). `render/dates.ts` takes the order; the subject, item dates and date range all use it, and so does the newsletter form's subject preview. "Most watched", "Nothing new this time" and the Where to watch verbs stay in English for now.

  </details>

- [#446](https://github.com/jshields-ca/LatestArr/pull/446) [`3c2afc8`](https://github.com/jshields-ca/LatestArr/commit/3c2afc815fa6041442a747557868a3e84534f65f) - **New:** A design can show longer summaries: about 2, 4 or 6 lines (30, 60 or 100 words), chosen under **Item details**. Handy for books, whose blurbs say more than a film's.

  Thanks to crispybegs for asking ([#359](https://github.com/jshields-ca/LatestArr/issues/359)).

  <details>
  <summary>Technical details</summary>

  Closes [#359](https://github.com/jshields-ca/LatestArr/issues/359). Design settings gain `summaryLength` (`short`, the default and today's length; `medium`; `long`). Each item now also carries `{{overviewMedium}}` and `{{overviewLong}}` (360 and 600 characters, cut at a whole word) beside `{{overviewShort}}` (180), so code designs can use them too.

  </details>

- [#448](https://github.com/jshields-ca/LatestArr/pull/448) [`7f160fd`](https://github.com/jshields-ca/LatestArr/commit/7f160fd596037bf123f5026467eb5f61fbe197a9) - **New:** Recipients can unsubscribe themselves. Every newsletter has an **Unsubscribe** link, and mail apps like Gmail can show their own Unsubscribe button.

  - **One step for them:** the link opens a short page that asks first. Unsubscribing leaves every newsletter on your LatestArr, and they can subscribe again from the same page.
  - **On the Recipients page,** they show as **Unsubscribed** with the date, in place of the Active switch. An editor can't switch them back on.
  - **In a send's history,** they're listed as skipped because they unsubscribed.
  - **The link needs an address recipients can reach:** `WEB_ORIGIN`, or the new `PUBLIC_URL` if they reach LatestArr somewhere else. Mail apps' own button also needs it to be `https://`.
  - **Hosted at home?** If the address is `localhost` or only works on your network, the Logs page says so on each send, and recipients can **unsubscribe by replying** instead: their mail app's Unsubscribe button emails the newsletter's reply-to or From address, and the footer says to reply. You then turn them off yourself. The docs also show how to publish only the unsubscribe page through Caddy, nginx or a Cloudflare Tunnel while the rest of LatestArr stays private.
  - **Reply-to:** a newsletter's reply-to address, which could already be saved, is now used on its emails.
  - **Code designs** add the link with `{{unsubscribeUrl}}`.

  <details>
  <summary>Technical details</summary>

  Closes [#383](https://github.com/jshields-ca/LatestArr/issues/383). Recipients gain `unsubscribed_at` (migration 0013), separate from `isActive`. Each recipient's existing random `unsubscribeToken` is the key; it's no longer included in any recipients or groups API response.

  - **Links and headers:** the email is rendered once with a placeholder, and each copy gets its recipient's token just before sending (`mailer/unsubscribe.ts`), so stored sends hold no tokens. Copies carry `List-Unsubscribe` and `List-Unsubscribe-Post: List-Unsubscribe=One-Click` (RFC 8058) when `WEB_ORIGIN` is `https`. Previews and test sends get a link marked as a preview, and no headers. Send to the rest gives each copy its own link too.
  - **Public routes,** listed as public in `security.test.ts`: `POST /api/unsubscribe/:token` (one-click; accepts the form-encoded or multipart body mail providers send) and `POST /api/unsubscribe` (the page, with the token in the body). Both are limited to 20 requests a minute per address, answer 404 for an unknown token without saying anything about the list, and log the change. The page's link puts the token after `#`, which browsers don't send; the one-click path's token is hidden in request logs.
  - **Local installs:** `PUBLIC_URL` (falling back to `WEB_ORIGIN`) sets the link's address. A `mailto:` `List-Unsubscribe` entry goes beside the https one, or alone without one, to the reply-to or From address unless it's a no-reply address. Each send logs a warning when the address is loopback or private (RFC 1918, 100.64/10, IPv6 ULA, single-word, `.local`/`.lan`/`.home.arpa`/`.internal`/`.ts.net`). `GET /api/unsubscribe/:token` redirects to the page for mail apps that open the address in a browser; it changes nothing.
  - **Same-origin check:** the page's request goes through it like any other; a mail provider's post has no `Origin` and is let through, as the RFC expects.

  </details>

### Patch Changes

- [#431](https://github.com/jshields-ca/LatestArr/pull/431) [`be40b9f`](https://github.com/jshields-ca/LatestArr/commit/be40b9fdacc042f5ec6bf1d031edc1ba2a768297) - **Improved:** LatestArr's fonts now ship inside the app, so opening it no longer fetches them from Google.

  - Nothing about your visit goes to a font host, and the app looks the same on a server with no internet access.
  - One exception: previewing an email design that uses the Ubuntu font still loads that font from Google, as the email itself does for the people who receive it. Choose Arial, Georgia or Verdana for a design that loads nothing.

  <details>
  <summary>Technical details</summary>

  Audit finding 2 from the UI review ([#332](https://github.com/jshields-ca/LatestArr/issues/332)). `@fontsource-variable/plus-jakarta-sans`, `/newsreader` (its `opsz.css`) and `/jetbrains-mono` 5.3.0 (OFL-1.1) are imported in `main.tsx`, and `index.html` no longer links `fonts.googleapis.com`. `--font-brand` pins `"opsz" 72` through `--font-brand--font-variation-settings`, the display cut the Google link used to request. The Content-Security-Policy still allows `fonts.googleapis.com` and `fonts.gstatic.com`, because the design editor's preview is a `srcdoc` iframe that inherits the page's policy and MJML loads Ubuntu from there; the comment in `app.ts` now says so. Checked in the built app: no requests to another site on the dashboard, Email servers, Logs and Newsletters pages, and all three families load from the app.

  </details>

- [#470](https://github.com/jshields-ca/LatestArr/pull/470) [`c28c28e`](https://github.com/jshields-ca/LatestArr/commit/c28c28e30e9b91c00e363642293745326a5f4781) - **Fixed:** `check-backup` says what a backup holds in plain words: "1 design, 2 sources, 9 sends" rather than "1 templates, 2 source connections, 9 send runs".

  <details>
  <summary>Technical details</summary>

  Part of [#469](https://github.com/jshields-ca/LatestArr/issues/469). `describeCounts()` in `cli.ts` names each counted table the way the app does, singular for one. A table it doesn't know keeps its name.

  </details>

- [#482](https://github.com/jshields-ca/LatestArr/pull/482) [`121e754`](https://github.com/jshields-ca/LatestArr/commit/121e75475d699753b208ee961d193af176e472b3) - **Fixed:** A design's logo is no longer downloaded from the server's own network. An editor could set a logo's address to something on your home network, such as a camera's snapshot, and a test send would email them the image. Logos from the internet work as before; for an image on your own network, upload it.

  <details>
  <summary>Technical details</summary>

  From GitHub code scanning (CodeQL).

  - **Alert 30, logo URLs:** `fetchLogoImage` now downloads through `fetchPublic` (`pipeline/public-fetch.ts`). It refuses private, loopback, link-local (including cloud metadata), CGNAT/Tailscale, multicast and reserved addresses, and IPv6 unique-local, link-local and IPv4-mapped forms of those. The check is on the address actually connected to, through the request's DNS lookup, so a name resolving to a private address is refused. A private address written as an IP is refused before connecting, and each of up to three redirects is checked again. A refused logo is linked instead, as any logo that can't be embedded already was. Linked logos and uploads are unchanged.
  - **Alert 28, template code injection:** code designs are Handlebars templates editors write. Prototype access is now pinned off (`allowProtoPropertiesByDefault` and `allowProtoMethodsByDefault: false`, Handlebars' defaults since 4.6), with tests that fail if it's turned on.
  - **Alert 27, slow regular expression:** the code-design check blanks `{{…}}` in one `indexOf` pass instead of a lazy regex, with the same output (checked against the regex on 2,000 random strings).

  </details>

- [#434](https://github.com/jshields-ca/LatestArr/pull/434) [`fd4e052`](https://github.com/jshields-ca/LatestArr/commit/fd4e052de2df6e8c1342a9a172ae5a949a18a0c6) - **Fixed:** An email server that a newsletter sends through can now be deleted. It used to fail with "Something went wrong on the server".

  Its newsletters are kept, with no email server chosen. They can't send until you choose another for them, and a scheduled send that fails for that reason raises the usual failure alert.

  <details>
  <summary>Technical details</summary>

  Found while reworking delete confirmations ([#332](https://github.com/jshields-ca/LatestArr/issues/332)). `newsletters.smtp_profile_id` references `smtp_profiles` with no delete rule and foreign keys are on, so `DELETE /api/smtp-profiles/:id` threw `FOREIGN KEY constraint failed` (a 500) whenever a newsletter used the profile. The route now clears `smtpProfileId` on those newsletters and deletes the profile in one transaction, as deleting a design already does for `templateId`, and logs how many newsletters were left without one. The pipeline and alerts already handled a newsletter with no email server. Regression tests cover an in-use delete and a repeated delete. The other foreign keys without a delete rule (`templates.created_by`, `newsletters.template_id`) were already handled in their routes.

  </details>

- [#433](https://github.com/jshields-ca/LatestArr/pull/433) [`7aff8a9`](https://github.com/jshields-ca/LatestArr/commit/7aff8a91131f310d4ef3dfeae4addc922bf8a801) - **Improved:** "SMTP profile" is now "email server" throughout, so the app says what the thing is.

  - Buttons, labels, messages and log lines say **email server**, like "Add email server" and "Choose an email server".
  - The form's fields are now **SMTP host** and **SMTP port**, the names your mail provider's instructions use.
  - The setup checklist step is "Add an email server".

  Nothing about how it works has changed, and your saved servers are untouched.

  <details>
  <summary>Technical details</summary>

  A wording change from the UI review ([#332](https://github.com/jshields-ca/LatestArr/issues/332)), following the page's rename to "Email servers". It covers the web app's strings, the server's error and log messages (for example "Newsletter has no email server configured" and `Added email server "…"`), and `docs/self-hosting.md` and `docs/deliverability.md`. The `/smtp` route, the `/api/smtp-profiles` endpoints, `smtpProfileId` in requests and logs, and the database are unchanged, so scripts, bookmarks and backups keep working. Anything that matches on the old message text, such as a log alert, needs the new wording. The docs' two mentions of the header's pencil button now describe the account menu from [#428](https://github.com/jshields-ca/LatestArr/issues/428).

  </details>

- [#480](https://github.com/jshields-ca/LatestArr/pull/480) [`a564441`](https://github.com/jshields-ca/LatestArr/commit/a564441958ad488a48ce3ca67f625cc457d1ef5f) - **Fixed:** The small icons beside **LatestArr.app** and **Report an issue** at the foot of each newsletter showed as broken images in Gmail and other mail apps. The links are now text only.

  <details>
  <summary>Technical details</summary>

  Closes [#475](https://github.com/jshields-ca/LatestArr/issues/475). Built designs drew the icons as SVG `data:` images, which Gmail drops (SVG and `data:` both) and Outlook doesn't show. Icons in emails would need PNGs attached to each email, which [#403](https://github.com/jshields-ca/LatestArr/issues/403) plans for buttons.

  </details>

- [#455](https://github.com/jshields-ca/LatestArr/pull/455) [`1afe7d8`](https://github.com/jshields-ca/LatestArr/commit/1afe7d840faface4cb6b441438d95348e1f2d698) - **Fixed:** Importing recipients no longer changes anyone already on your list. Before, importing a source's users renamed existing recipients to their username, and a file renamed anyone whose name in it was different.

  - **From a source:** people already on your list are marked **Already on your list** and can't be ticked. The import leaves them as they are.
  - **From a file:** the review asks first. When some names in the file differ, tick **Use the names in the file** to use them. Otherwise everyone keeps the name they have. A file's groups still add people already on your list to those groups.
  - **Dialogs** no longer run off the right edge when a name or email is long.

  <details>
  <summary>Technical details</summary>

  Closes [#452](https://github.com/jshields-ca/LatestArr/issues/452). Both imports already matched emails ignoring case, so nobody was ever added twice. The problem was renaming. The source import sends each user's username as `displayName`, and `plan()` in `recipient-import.ts` renamed any existing recipient whose `displayName` differed.

  - **Server:** `POST /api/recipients/import` takes `updateNames` (off by default). Without it, a differing name leaves the person in `unchanged` instead of `update`. The plan gains `nameDifferences`, the count the review uses to offer renaming. Undo is unchanged; it only reverses renames that happened.
  - **Source dialog:** loads the recipients when it opens and leaves existing emails out of the selection, including emails typed in for users the source has none for. If the recipients can't be loaded, no one is marked, and the server still renames no one.
  - **File dialog:** the review asks the server again when the checkbox changes, so what it shows is what Import does. The done step says "Renamed" and only when something was.
  - **Dialog layout:** `DialogContent` is a grid whose single column grew to fit the widest unbreakable text, so long usernames or emails pushed the whole dialog's content past its right edge. It's now `grid-cols-[minmax(0,1fr)]`, which fixes every dialog.

  Regression tests: names are kept by default (server); people already on the list aren't picked or sent, including by a typed email (Sources page); and the review offers renaming and sends `updateNames` only when it's ticked (Recipients page).

  </details>

- [#456](https://github.com/jshields-ca/LatestArr/pull/456) [`c8f0947`](https://github.com/jshields-ca/LatestArr/commit/c8f09472ab09b9667ea21a418636ba64c5a318c5) - **Improved:** Choose who to import with **Select all**, in both ways of importing recipients.

  - **From a source:** a **Select all** box above the list ticks or unticks everyone who can be imported, and shows how many are ticked. People with no email and people already on your list aren't counted. The button says how many it will import: **Import 12 people**.
  - **From a file:** the review's list of new recipients has a box on each row and the same **Select all**, all ticked to start. Untick someone to leave them out without editing the file. The review's counts and groups update to match.

  <details>
  <summary>Technical details</summary>

  Closes [#453](https://github.com/jshields-ca/LatestArr/issues/453). A new `SelectAllCheckbox` component shows the partly-ticked state the way the Recipients table's heading box does, with an "N of M selected" count that covers rows hidden behind **Show all**.

  - **Source dialog:** `canImport()` (an email, not already on the list) decides who the box covers. Select none leaves nothing ticked and turns off Import.
  - **File dialog:** people left out are kept by email (lowercased and trimmed) and filtered from the rows sent to `POST /api/recipients/import`. `withoutLeftOut()` in `lib/recipient-import.ts` adjusts the review on the client. It drops those people and their place in each group, and drops a group that only they were joining, which the server would then neither create nor change. People already on the list who join a group are still counted. The review also stops listing their repeated rows as skipped, since those aren't sent either. Applying needs no server change, because it works the plan out again from the rows sent.
  - **Server fix found in review:** a row naming one group twice in different cases (`Family;family`) counted twice towards that group and added the membership twice. It now counts once.

  </details>

- [#484](https://github.com/jshields-ca/LatestArr/pull/484) [`3b91fa8`](https://github.com/jshields-ca/LatestArr/commit/3b91fa8908bc05b162b5c865b416720a793236a5) - **Fixed:** A newsletter included every library on a source, including ones your recipients can't see: a 4K copy of a movie appeared twice, with a link that didn't work for them, and titles from a library you keep to yourself were emailed to everyone. Each source linked to a newsletter now has **Libraries: Change**, where you choose **All libraries** or **Only these**. With **Only these**, a library added later stays out until you tick it. The choice also applies to **Most watched**, and a Plex server and the Tautulli reading it keep to the same libraries. ([#483](https://github.com/jshields-ca/LatestArr/issues/483))

  <details>
  <summary>Technical details</summary>

  - **API:** `PATCH /api/newsletters/:id/sources/:sourceId` now takes `libraryFilter` (an array of library ids, or `null` for all) alongside `mediaTypeFilter`; each is optional, but one is required. Ids must be letters, digits, `-` and `_` (they go into source URLs), at least one is needed, and a BookLore-family source, whose OPDS feed can't read only some libraries, refuses a choice. `POST /api/newsletters/:id/sources` validates `libraryFilter` the same way. Sources now report `libraryChoice`. The Plex and Audiobookshelf clients also URL-encode library ids.
  - **Shared servers:** for sources reporting the same server id (Plex and its Tautulli), each reads only libraries every one of them allows (`pipeline/library-choice.ts`). If a Plex or Tautulli source can't say which server it reads while another has libraries chosen, it's skipped for that send, with a warning on the Logs page, rather than read in full.
  - **Most watched:** Tautulli's `get_home_stats` rows are kept only when their `section_id` is a chosen library; a row without one is dropped while a choice is set. The all-time fallback pool uses the same choice.
  - **Library lists:** Plex and Tautulli list only movie, show and music libraries, the ones a newsletter reads; photo libraries are left out.
  - An existing empty choice, which linking used to accept, still means all libraries.

  </details>

- [#451](https://github.com/jshields-ca/LatestArr/pull/451) [`610cb2b`](https://github.com/jshields-ca/LatestArr/commit/610cb2b4ae0e1f0c6fbd45eb0a5c022ad30a40d4) - **Fixed:** A newsletter's page no longer receives its sources' saved credentials. They were sent encrypted, and the key never left the server, so they couldn't be read, but they had no reason to reach the browser.

  <details>
  <summary>Technical details</summary>

  `GET /api/newsletters/:id` spread each linked `source_connections` row into its response, including `credentialsEncrypted`, since the route was added. It now uses the same `sanitize()` as the Sources routes, with a regression test. No other route returns source rows.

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

- [#486](https://github.com/jshields-ca/LatestArr/pull/486) [`25d6e76`](https://github.com/jshields-ca/LatestArr/commit/25d6e76cb45addfd6ebe4bdeda8072096789aa04) - **Fixed:** The Backups page's restore commands assumed your container is called latestarr, and their copy buttons said "Couldn't copy" when LatestArr was opened at a plain http:// address. A **Container name** field now fills your container's name into every command, and copying works over http too. The restore command's own instructions no longer name a container. ([#485](https://github.com/jshields-ca/LatestArr/issues/485))

  <details>
  <summary>Technical details</summary>

  - **Container name:** typed on the Backups page and kept in the browser's local storage. Only Docker's name characters (`[a-zA-Z0-9][a-zA-Z0-9_.-]*`) are used, so a pasted name can't add anything else to a command someone copies and runs; anything else shows a hint and the commands keep `latestarr`.
  - **Copy:** browsers offer `navigator.clipboard` only in a secure context (https or localhost). `lib/clipboard.ts` falls back to copying from a hidden text field with `document.execCommand("copy")`.
  - **CLI:** `restore` now says `docker restart <container name>` and `docker exec -it <container name> node dist/cli.js restore --cancel`.

  </details>

- [#462](https://github.com/jshields-ca/LatestArr/pull/462) [`79d80fc`](https://github.com/jshields-ca/LatestArr/commit/79d80fca06542dd4ab9717f6f6a5ec39b9214139) - **Fixed:** Summaries show as plain words in the newsletter. A summary saved with formatting, as Audiobookshelf often does, no longer shows its formatting code as text.

  <details>
  <summary>Technical details</summary>

  Closes [#461](https://github.com/jshields-ca/LatestArr/issues/461), reported in [#244](https://github.com/jshields-ca/LatestArr/issues/244) with Audiobookshelf 2.37.2. A summary that contains HTML tags or entities is turned into plain text (`summaryText()` in `render/plain-text.ts`) before it's shortened and rendered. This happens once, where every source's summary is prepared for the email, because Jellyfin, Emby and OPDS can send HTML too. Paragraphs and line breaks become single spaces, entities become characters, links keep only their text, and images are dropped. A summary with no markup is left exactly as it was. The text is still escaped when it's rendered.

  </details>

- [#460](https://github.com/jshields-ca/LatestArr/pull/460) [`5c204d5`](https://github.com/jshields-ca/LatestArr/commit/5c204d503824dcc8f2117443812b31eb21cf9eda) - **Fixed:** Items from Tautulli link to their own page in Plex again, rather than the Plex home page, when the source has a Public URL. A newsletter with both Plex and the Tautulli watching the same server now lists each item once, as intended, rather than twice.

  <details>
  <summary>Technical details</summary>

  Closes [#459](https://github.com/jshields-ca/LatestArr/issues/459). The Tautulli adapter asked which Plex server it watches with `get_server_id` and read `pms_identifier`, which that command never returns. Without a hostname and port it answers `{"identifier": null}`. The lookup always came back empty, so item links fell back to the Plex Web home page, and the Plex and Tautulli de-duplication from [#391](https://github.com/jshields-ca/LatestArr/issues/391) never matched. It now uses `get_server_info`, which returns the configured server's `pms_identifier` from Tautulli's own settings, so it answers even when Plex is down. Checked against Tautulli watching Plex 1.43, and the tests now answer each command the way a real Tautulli does.

  </details>

- Updated dependencies [[`1641b29`](https://github.com/jshields-ca/LatestArr/commit/1641b298992b30ee0cc052419ac23013217a59da), [`3b91fa8`](https://github.com/jshields-ca/LatestArr/commit/3b91fa8908bc05b162b5c865b416720a793236a5), [`4c40059`](https://github.com/jshields-ca/LatestArr/commit/4c40059ff65eb616934d32ae7d4bfc034980ebf5), [`cd3c79a`](https://github.com/jshields-ca/LatestArr/commit/cd3c79aab8930a130408118425a9602376c00dd5), [`a8cfa6d`](https://github.com/jshields-ca/LatestArr/commit/a8cfa6d007fa6ae3415d5563f84b59e4b738edfe), [`7a4b14a`](https://github.com/jshields-ca/LatestArr/commit/7a4b14afbab3026a110b8f29870d0ed11a813f83), [`5c204d5`](https://github.com/jshields-ca/LatestArr/commit/5c204d503824dcc8f2117443812b31eb21cf9eda), [`7f160fd`](https://github.com/jshields-ca/LatestArr/commit/7f160fd596037bf123f5026467eb5f61fbe197a9)]:
  - @latestarr/adapter-booklore-family@0.13.0
  - @latestarr/adapter-core@0.13.0
  - @latestarr/adapter-plex@0.13.0
  - @latestarr/adapter-tautulli@0.13.0
  - @latestarr/adapter-jellyfin@0.13.0
  - @latestarr/adapter-audiobookshelf@0.13.0
  - @latestarr/adapter-romm@0.13.0
  - @latestarr/db@0.13.0
  - @latestarr/crypto@0.13.0

## 0.12.8

### Patch Changes

- [#420](https://github.com/jshields-ca/LatestArr/pull/420) [`e9cb9fd`](https://github.com/jshields-ca/LatestArr/commit/e9cb9fd56d5386de7baeb0b97eb8b7d3943ea5bf) - **Improved:** Updated the scheduler library that runs newsletter and backup schedules to croner 11.

  Schedules work as before. One small difference: a schedule set between 2:00 and 2:59 AM now runs at 3:00 AM on the night clocks spring forward, rather than as late as the skipped hour was long (3:30 AM for 2:30 AM).

  <details>
  <summary>Technical details</summary>

  croner 10.0.1 → 11.0.0 ([#420](https://github.com/jshields-ca/LatestArr/issues/420)). Its breaking changes are in `startAt`, `dayOffset`, `previousRun()` and daylight-saving handling. LatestArr uses none of the first three. `nextRun(since)` is still strictly after `since`, which the missed-send catch-up on startup relies on (checked against 11.0.0).

  </details>

- [#419](https://github.com/jshields-ca/LatestArr/pull/419) [`11a1c28`](https://github.com/jshields-ca/LatestArr/commit/11a1c283eb755a424a3a8eed3e61aac6cc5af78d) - **Improved:** Updated nine dependencies, including Nodemailer and the web server's file serving and cookie libraries.

  <details>
  <summary>Technical details</summary>

  From [#419](https://github.com/jshields-ca/LatestArr/issues/419): nodemailer 10.1.7 → 10.2.1, @fastify/static 10.1.6 → 10.1.8 (serves files with `#` or `?` in their names), @fastify/cookie 11.1.3 → 11.1.5, react-router-dom 7.18.5, lucide-react 1.62.0, vite 8.3.5, read-excel-file 9.3.13, typescript-eslint 8.72.1 and @types/mjml 5.4.2. No code changes. The From-header test (`from-header.test.ts`) still passes on the new Nodemailer.

  </details>

- [#421](https://github.com/jshields-ca/LatestArr/pull/421) [`980463c`](https://github.com/jshields-ca/LatestArr/commit/980463c17a3f3204ecd15c8109150422593583c5) - **Improved:** Updated glob and minimatch, clearing a moderate security alert for glob so image scanners stop flagging it.

  LatestArr wasn't exposed: it never cancels a file search, and nothing lets a user supply a search pattern. Nothing to do when upgrading.

  <details>
  <summary>Technical details</summary>

  Clears GHSA-3g3m-2fjr-6pw4 (CVE-2026-118773, glob's abort signal not stopping a walk, fixed in 14.0.2). The minimatch advisory it was paired with (GHSA-g3hv-75wg-m249) was later withdrawn, but minimatch 11 is kept. @fastify/static 10.1.8 → 10.1.9 moves to glob 14; its glob only runs with `wildcard: false`, which LatestArr doesn't set. js-beautify, editorconfig and mjml-cli still ask for the old versions, and only their command-line tools use them, which LatestArr doesn't run. So root `pnpm.overrides` force `glob@13` → `^14.0.2` and `minimatch@10` → `^11.0.1`; they can go once those packages catch up. The linting-only minimatch 3.1.5 (via eslint-plugin-jsx-a11y) stays, as it doesn't contain the affected code.

  @fastify/static 10.1.9 also sends a request for a directory with no index file to the not-found handler rather than a 403, so a GET like `/assets` now gets the web app's page.

  </details>

- [#417](https://github.com/jshields-ca/LatestArr/pull/417) [`3621e5a`](https://github.com/jshields-ca/LatestArr/commit/3621e5ad8d9c47e65f5a9b4ab92cf93052baf7d0) - **Fixed:** SSO sign-in works when `OIDC_SCOPES` is left blank, as `.env.example` shows.

  With the provided `docker-compose.yml`, a blank `OIDC_SCOPES` reached LatestArr as an empty value rather than a missing one. LatestArr then asked your SSO provider for no scopes, so providers refused the sign-in or sent no ID token. A blank value now means the default, `openid profile email`. A blank `OIDC_CLIENT_SECRET` likewise now means no secret, as it should for public clients. If you set `OIDC_SCOPES=openid profile email` to work around this, you can leave it set.

  <details>
  <summary>Technical details</summary>

  `loadOidcConfigFromEnv` reads them with `||` instead of `??`: `OIDC_SCOPES?.trim() || "openid profile email"` and `OIDC_CLIENT_SECRET || undefined`. Compose passes each `OIDC_*` setting with an empty default, so these were always set. A new `oidc-config.test.ts` covers missing, blank and set values. Found by the latestarr.app session. Fixes [#416](https://github.com/jshields-ca/LatestArr/issues/416).

  </details>

- Updated dependencies []:
  - @latestarr/adapter-audiobookshelf@0.12.8
  - @latestarr/adapter-booklore-family@0.12.8
  - @latestarr/adapter-core@0.12.8
  - @latestarr/adapter-jellyfin@0.12.8
  - @latestarr/adapter-plex@0.12.8
  - @latestarr/adapter-romm@0.12.8
  - @latestarr/adapter-tautulli@0.12.8
  - @latestarr/crypto@0.12.8
  - @latestarr/db@0.12.8

## 0.12.7

### Patch Changes

- [#414](https://github.com/jshields-ca/LatestArr/pull/414) [`70b1c81`](https://github.com/jshields-ca/LatestArr/commit/70b1c811964d6110331b71a1ed85c16edcbaccbc) - **Fixed:** A From name with special characters can no longer change the address an email is sent from. Security updates for nodemailer and other dependencies are included too.

  - **From name:** LatestArr built the From header as one piece of text, "Name <address>", which the email library then had to read apart. A name containing angle brackets, like `Flix <other@example.com>`, made emails come from that other address. The name and address are now passed separately, so any name is kept as just a name. This covered newsletters, test emails, password reset emails and alerts. Only editors and admins can set a From name.
  - **Dependencies:** nodemailer 10.1.7 fixes three ways crafted addresses could be misread. It also updates `undici` and `fast-uri`, which come in through other libraries, to clear their security advisories.

  <details>
  <summary>Technical details</summary>

  `fromHeader(name, address)` in `mailer/send.ts` returns `{ name, address }` (or the address alone with no name), used by `loadSender`, password reset, the SMTP test email and alerts. `from-header.test.ts` builds real messages with Nodemailer's stream transport and checks that names with commas, quotes, brackets and semicolons leave one From address. Dependencies: [#389](https://github.com/jshields-ca/LatestArr/issues/389) (nodemailer 10.1.0 to 10.1.7 and nine dev and patch updates), [#413](https://github.com/jshields-ca/LatestArr/issues/413) (undici 6.29.1, 7.30.1 and 8.12.3, and fast-uri 3.1.9 and 4.2.3).

  </details>

- [#410](https://github.com/jshields-ca/LatestArr/pull/410) [`47807f7`](https://github.com/jshields-ca/LatestArr/commit/47807f7a8f4e12eaee4faf4c53be6a6e619ecee6) - **Improved:** Settings in `.env` can have a `LATESTARR_` prefix, so one `.env` can serve a whole stack.

  With the provided `docker-compose.yml`, any setting can be written as `LATESTARR_ENCRYPTION_KEY`, `LATESTARR_PORT`, `LATESTARR_TZ` and so on. The prefixed name wins over the plain one, so LatestArr can't pick up another app's `PORT` or `TZ` from a shared `.env`. The plain names still work as before, so nothing needs changing. **`BACKUP_PATH`** set in `.env` now reaches the container too. Before, it had to go straight into the compose file.

  <details>
  <summary>Technical details</summary>

  `docker-compose.yml` uses Compose's nested defaults, e.g. `${LATESTARR_ENCRYPTION_KEY:-${ENCRYPTION_KEY:-}}`. Inside the container the names are unchanged, and the server reads them as before: there's no new way for it to find the encryption key. CI runs `docker compose config` to check plain, prefixed and default values. Fixes [#399](https://github.com/jshields-ca/LatestArr/issues/399).

  </details>

- Updated dependencies [[`e925d76`](https://github.com/jshields-ca/LatestArr/commit/e925d76d34da1905bb2c34825674322ebcdf078d)]:
  - @latestarr/adapter-tautulli@0.12.7
  - @latestarr/adapter-audiobookshelf@0.12.7
  - @latestarr/adapter-booklore-family@0.12.7
  - @latestarr/adapter-core@0.12.7
  - @latestarr/adapter-jellyfin@0.12.7
  - @latestarr/adapter-plex@0.12.7
  - @latestarr/adapter-romm@0.12.7
  - @latestarr/crypto@0.12.7
  - @latestarr/db@0.12.7

## 0.12.6

### Patch Changes

- [#382](https://github.com/jshields-ca/LatestArr/pull/382) [`4465456`](https://github.com/jshields-ca/LatestArr/commit/446545651d97817c076aa80f5d12c6783e2f68cc) - **Fixed:** A design switched to code can go back to its options, with **Back to options** in the design editor.

  Before, **Edit as code** was one-way. The design returns to the options it had when it switched, keeping its intro, footer note and buttons; changes made to the code are dropped, and a confirmation says so first. A design that started as code, from the old template builder, gets the default options.

  <details>
  <summary>Technical details</summary>

  Adds `POST /api/templates/:id/convert-to-options` (editor role, listed in `security.test.ts`), which sets `mode: "design"` and clears `compiledMjml`. A design keeps its `settings` while in code mode, so nothing else needs restoring. Reported in [#381](https://github.com/jshields-ca/LatestArr/issues/381).

  </details>

- [#379](https://github.com/jshields-ca/LatestArr/pull/379) [`340b9da`](https://github.com/jshields-ca/LatestArr/commit/340b9da02be200a00776074cc0fb5dec8b04fbee) - **Fixed:** A Media List's **Show a few from the library** fallback lists at most 100 items, like the list itself.

  A design written in code could set any number for it. Designs built from options were never affected.

  <details>
  <summary>Technical details</summary>

  `mediaList`'s `emptyFallback="random"` slice is capped at `MAX_SHOWN_ITEMS`, as [#372](https://github.com/jshields-ca/LatestArr/issues/372) did for the main selection. Found by the latestarr.app session.

  </details>

- [#386](https://github.com/jshields-ca/LatestArr/pull/386) [`9283eb3`](https://github.com/jshields-ca/LatestArr/commit/9283eb3df4477f9225802981852f4dfa555ce4aa) - **Fixed:** The image is built on Node.js 24.22.1, which no longer trusts the eight compromised eMudhra certificates.

  Those certificates had keys weak enough to work out, so someone with them could make a fake HTTPS certificate for any site. LatestArr uses Node's built-in list of trusted certificates when it connects to your media servers, your email server, single sign-on and poster images. On 0.12.5 and earlier, someone on the network between LatestArr and one of those could have impersonated it. Updating to 0.12.6 closes that.

  Also updates markdown-it to 15.0.3, which fixes two ways crafted Markdown could make it slow. LatestArr's intro and footer notes don't switch on either feature involved, so this is a precaution.

  <details>
  <summary>Technical details</summary>

  No code change for the certificates: `docker/Dockerfile` builds `FROM node:24-alpine`, which now resolves to 24.22.1 (Node's 2026-10-21 security release: it rejects chains containing the eMudhra intermediates' keys and updates the bundled roots to NSS 3.131.1). LatestArr doesn't set `NODE_EXTRA_CA_CERTS`, `--use-system-ca` or `rejectUnauthorized`, so Node's bundled store is the one in use. markdown-it 15.0.3 ([#385](https://github.com/jshields-ca/LatestArr/issues/385)) fixes GHSA advisories for quadratic-time reference definitions and inline HTML; `render/notes.ts` uses the `zero` preset without `reference`, and with `html: false`.

  </details>

- Updated dependencies []:
  - @latestarr/adapter-audiobookshelf@0.12.6
  - @latestarr/adapter-booklore-family@0.12.6
  - @latestarr/adapter-core@0.12.6
  - @latestarr/adapter-jellyfin@0.12.6
  - @latestarr/adapter-plex@0.12.6
  - @latestarr/adapter-romm@0.12.6
  - @latestarr/adapter-tautulli@0.12.6
  - @latestarr/crypto@0.12.6
  - @latestarr/db@0.12.6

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
  - @latestarr/adapter-audiobookshelf@0.12.5
  - @latestarr/adapter-booklore-family@0.12.5
  - @latestarr/adapter-core@0.12.5
  - @latestarr/adapter-jellyfin@0.12.5
  - @latestarr/adapter-plex@0.12.5
  - @latestarr/adapter-romm@0.12.5
  - @latestarr/adapter-tautulli@0.12.5
  - @latestarr/crypto@0.12.5
  - @latestarr/db@0.12.5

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
  - @latestarr/adapter-audiobookshelf@0.12.4
  - @latestarr/adapter-booklore-family@0.12.4
  - @latestarr/adapter-core@0.12.4
  - @latestarr/adapter-jellyfin@0.12.4
  - @latestarr/adapter-plex@0.12.4
  - @latestarr/adapter-romm@0.12.4
  - @latestarr/adapter-tautulli@0.12.4
  - @latestarr/crypto@0.12.4
  - @latestarr/db@0.12.4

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
  - @latestarr/adapter-plex@0.12.3
  - @latestarr/adapter-tautulli@0.12.3
  - @latestarr/adapter-booklore-family@0.12.3
  - @latestarr/adapter-audiobookshelf@0.12.3
  - @latestarr/adapter-jellyfin@0.12.3
  - @latestarr/adapter-romm@0.12.3
  - @latestarr/crypto@0.12.3
  - @latestarr/db@0.12.3

## 0.12.2

### Patch Changes

- [#352](https://github.com/jshields-ca/LatestArr/pull/352) [`0add56d`](https://github.com/jshields-ca/LatestArr/commit/0add56d90bba292ff68c82321cea0b9ef318c886) - **Improved:** When a backup can't be written, the error links to the fix on latestarr.app.

  The message, on the Backups page, in the log and in the failure alert, now ends with a link to the Backups guide's **Can't write** section, which walks through checking and fixing the folder's permissions.

  <details>
  <summary>Technical details</summary>

  `explainFolderError` in `backups/service.ts` appends `https://www.latestarr.app/docs/backups#cant-write`. The site keeps that anchor stable.

  </details>

- Updated dependencies [[`3bf312b`](https://github.com/jshields-ca/LatestArr/commit/3bf312bf0183ced27ea078ad3d78a62aded159d7)]:
  - @latestarr/adapter-core@0.12.2
  - @latestarr/adapter-plex@0.12.2
  - @latestarr/adapter-tautulli@0.12.2
  - @latestarr/adapter-booklore-family@0.12.2
  - @latestarr/adapter-audiobookshelf@0.12.2
  - @latestarr/adapter-jellyfin@0.12.2
  - @latestarr/adapter-romm@0.12.2
  - @latestarr/crypto@0.12.2
  - @latestarr/db@0.12.2

## 0.12.1

### Patch Changes

- [#341](https://github.com/jshields-ca/LatestArr/pull/341) [`0342a45`](https://github.com/jshields-ca/LatestArr/commit/0342a4538edcc845564183d749d1fef9c7ea04a3) Thanks [@jshields-ca](https://github.com/jshields-ca)! - **Fixed:** A backup that can't be written now says which folder is the problem.

  Before, a backup folder LatestArr couldn't write to failed with SQLite's "unable to open database file", on the Backups page, in the log, and in the failure alert. It now names the folder and says to check that LatestArr can write to it.

  <details>
  <summary>Technical details</summary>

  `makeBackup` maps `SQLITE_CANTOPEN` and file-system errors (`EACCES`, `EPERM`, `EROFS`, `ENOENT`, `ENOTDIR`, `EEXIST`) to a message naming `backupDir`, keeping the original error as `cause`.

  </details>

- Updated dependencies []:
  - @latestarr/adapter-audiobookshelf@0.12.1
  - @latestarr/adapter-booklore-family@0.12.1
  - @latestarr/adapter-core@0.12.1
  - @latestarr/adapter-jellyfin@0.12.1
  - @latestarr/adapter-plex@0.12.1
  - @latestarr/adapter-romm@0.12.1
  - @latestarr/adapter-tautulli@0.12.1
  - @latestarr/crypto@0.12.1
  - @latestarr/db@0.12.1

## 0.12.0

### Minor Changes

- [#323](https://github.com/jshields-ca/LatestArr/pull/323) [`d55982b`](https://github.com/jshields-ca/LatestArr/commit/d55982b0ba32a7818d2680101e3df1bcc70ecb68) Thanks [@jshields-ca](https://github.com/jshields-ca)! - **New:** The container image now runs natively on ARM: Apple Silicon Macs, Raspberry Pi 4 and 5 (on a 64-bit OS), ARM NAS boxes and cloud servers. Docker picks the right image for you, so `docker compose pull` just works, with no `--platform linux/amd64` emulation.

  <details>
  <summary>Technical details</summary>
  - Closes [#318](https://github.com/jshields-ca/LatestArr/issues/318).
  - **`publish-image.yml`** is a new reusable workflow used by `dev-image.yml` and `release.yml`.
    - It builds `linux/amd64` on `ubuntu-latest` and `linux/arm64` natively on `ubuntu-24.04-arm`, rather than under QEMU. Each pushes by digest.
    - A merge job then publishes one multi-platform manifest per tag, and checks that both architectures are there.
  - **CI:** builds and smoke-tests the arm64 image too ("Docker build (arm64)"). The native modules (better-sqlite3, sharp, @node-rs/argon2) load at startup, so a missing arm64 binary fails the health check. The required "Docker build" check keeps its name.
  - **Out of scope:** 32-bit ARM (`linux/arm/v7`), because sharp ships no prebuilt binaries for it.

  </details>

- [#277](https://github.com/jshields-ca/LatestArr/pull/277) [`31615b2`](https://github.com/jshields-ca/LatestArr/commit/31615b2d20e5c5fc3c1e0a1dd315ca2ba8bade4b) Thanks [@jshields-ca](https://github.com/jshields-ca)! - **New:** Automatic backups. LatestArr now backs up its database every day at 03:00 and keeps the last seven, with no downtime. It also backs up before every upgrade. The new **Backups** page (admins only) changes the schedule and what's kept, and can **Back up now**, download, or delete a backup. Point `BACKUP_PATH` at another disk or a NAS so a failed disk can't take both the database and its backups. To restore one, run `docker exec -it latestarr node dist/cli.js restore <file>` and restart.

  <details>
  <summary>Technical details</summary>
  - Closes [#263](https://github.com/jshields-ca/LatestArr/issues/263).
  - **Snapshots** use SQLite's online backup API (`better-sqlite3`'s `backup()`), never a raw file copy.
    - Each snapshot is switched out of WAL mode and must pass `PRAGMA integrity_check` before it's kept.
    - It's packed into one ZIP with `manifest.json` (version, migration count, item counts, and an `ENCRYPTION_KEY` fingerprint, never the key) and a README.
    - The file is written under a temporary name and renamed, so a crash never leaves a half-written backup.
    - The ZIP writer and reader are small and in-house (`backups/zip.ts`), using Node's `zlib` deflate and `crc32`, so there's no new dependency.
  - **Names:** `latestarr-backup-<UTC time>-v<version>-<scheduled|manual|pre-upgrade>.zip`. The folder itself is the list of backups, so it stays right after a restore or a manual copy. Download and delete only accept names matching this pattern, so no other path can be reached.
  - **Retention:** keep the newest _N_ (default 7), or calendar rules (the newest of each of the last _D_ days, _W_ weeks, and _M_ months).
    - The newest backup is always kept, and so are the 3 newest pre-upgrade backups.
    - Pruning only runs after a backup succeeds.
  - **Schedule:** on by default, daily at 03:00 in the server's time zone (`TZ`), with the same schedule picker as newsletters.
  - **Pre-upgrade backup:** taken at startup, before migrations, whenever the version that last ran the database (now saved as `appVersion`) differs from this one. Databases from before 0.12 are labelled "earlier".
  - **Failures** are logged, shown on the Backups page, and sent as a failure alert (new **A backup fails** option, on by default, at most one an hour).
  - **Restore** uses the recovery CLI:
    - `check-backup <file>` reports the version, contents, integrity, and whether the key matches.
    - `restore <file>` stages a checked database (`restore-pending.db`), and the next start swaps it in, keeping the old one as `latestarr.db.before-restore-<time>`. `restore --cancel` undoes the staging.
    - It refuses a backup made with another key (unless `--ignore-key-mismatch`) or by a newer version.
    - At startup, LatestArr warns if `ENCRYPTION_KEY` can't decrypt the saved credentials.
  - **Routes:** `GET`/`POST /backups`, `PUT /backups/settings`, `GET /backups/:filename/download`, `DELETE /backups/:filename`, all admin only.
    - Downloads are `no-store` and logged at warn level.
    - The page warns when backups share the database's disk (same device id).
  - `docker/entrypoint.sh` gives the `node` user a separate `BACKUP_PATH` mount. Backup files are written `0600`.
  - Docs: a new "Backups" section with "Restoring a backup" in `docs/self-hosting.md`, plus `BACKUP_PATH` in `.env.example`.

  </details>

- [#312](https://github.com/jshields-ca/LatestArr/pull/312) [`6071248`](https://github.com/jshields-ca/LatestArr/commit/6071248f228f5fd5764568327327d779d43117ee) Thanks [@jshields-ca](https://github.com/jshields-ca)! - **New:** More colour and button options for designs, under **Colours and font** and **Buttons** in the design editor.

  - **More colours:** choose your own colours for type labels (text and background) and for links in the intro and footer note, and under **Buttons**, the button colour and button text. Each follows the accent until you set it, and the × puts it back, so existing designs, Default included, look exactly as before. Custom label and link colours get dark-mode versions too.
  - **Button style:** rounded, square or pill shape, regular or small, for every button. Your own buttons and "Where to watch" buttons can each be filled or outlined.
  - **Contrast check:** the editor warns when a colour pair would be hard to read (below WCAG AA, 4.5:1). It doesn't stop you saving.

  <details>
  <summary>Technical details</summary>
  - Closes [#293](https://github.com/jshields-ca/LatestArr/issues/293).
  - **Settings:**
    - `colors` gains `labelText`, `labelBackground`, `buttonBackground`, `buttonText` and `link`, as nullable hex values defaulting to `null`, which means they follow the accent.
    - New `buttons: { shape, style, size }`, defaulting to `rounded`, `filled` and `regular`.
  - **`paletteFor`** works out the label, button and link colours, matching today's output when they're unset. The default-design snapshot is unchanged.
  - **`darkPaletteFor` and `darkModeHead`** add dark rules only for custom colours that differ from those already covered. Buttons keep their colours in dark mode, as before.
  - **`button()`** takes the button settings:
    - shape sets `border-radius` to 0, 8 or 999 px;
    - size sets the padding and font size, with outlined buttons losing 1 px of padding to their border;
    - an outlined primary button uses the background and button colour.
    - `mj-button` keeps all of this working in Outlook.
  - **Notes' links** use `colors.link`, falling back to the accent.
  - **Web:** `lib/colour.ts` has `mix`, `contrastRatio`, `effectiveColour` and `contrastWarnings`. The editor gains `AdvancedColours`, `ButtonStyle` and `ContrastNotes`.

  </details>

- [#331](https://github.com/jshields-ca/LatestArr/pull/331) [`f1638c4`](https://github.com/jshields-ca/LatestArr/commit/f1638c4de50fb1f0b39a679ba238e009cb155b61) Thanks [@jshields-ca](https://github.com/jshields-ca)! - **Improved:** The design editor is easier to work through, and button styles now reach every button.

  - **Where to watch buttons can be filled:** Watch on Plex and Browse movies buttons get their own **Style**. It defaults to Outlined, as they've always been, so existing designs look the same until you change it.
  - **One place for buttons:** a new **Buttons** section has your buttons (with where they go and their style), Where to watch buttons (on or off, where they go and their style), and the look of all buttons: shape, size, Button colour, and Button text.
  - **In the order of the email:** Colours and font, Logo, Layout, Text, Buttons, Item details, Sections, and Custom CSS. The date range and counts line moved to Layout, and the intro and footer note share a Text section.
  - **Easy to review:** each section's header says what's set, like "Cards", "Intro, Footer note", or "6 of 6 shown", so you can check a design without opening everything.
  - **Contrast warnings** for buttons now show with the button options, and check whichever styles are in use.

  <details>
  <summary>Technical details</summary>
  - Closes [#330](https://github.com/jshields-ca/LatestArr/issues/330), from release testing in [#281](https://github.com/jshields-ca/LatestArr/issues/281).
  - **Server:** `buttons.sourceStyle` (`"filled" | "outline"`, default `"outline"`) in the design settings schema. `button()` uses `style` for the design's own buttons and `sourceStyle` for source buttons and the library link. Saved designs without it get the default, so they render as before.
  - **Web:** `Section` takes a `summary`. New `Group`, `ColourField`, `AccentColours`, and `ChoiceField` components replace `AdvancedColours` and `ButtonStyle`. Fields that share a visible label ("Where they go", "Style") get distinct accessible names. `contrastWarnings` marks button warnings and checks both filled and outlined pairs when both styles are in use.

  </details>

- [#315](https://github.com/jshields-ca/LatestArr/pull/315) [`9253e16`](https://github.com/jshields-ca/LatestArr/commit/9253e16484b59d1cf9dbf305ec399812d94018b0) Thanks [@jshields-ca](https://github.com/jshields-ca)! - **New:** Add your logo to the top of a design, under **Logo** in the design editor.

  - **Upload** a PNG, JPEG or GIF (up to 1 MB). It's included in each email, so it shows even where email apps block images from the web. Or use an **image URL**, either copied into each email (the default) or linked.
  - **Link it** to your server's site, Overseerr, or your Plex or Jellyfin app.
  - Put it **above the newsletter's name or in place of it**, aligned left, centre or right, at the width you choose. It shrinks to fit on phones.
  - Add a **dark mode version** for logos with dark lettering, which would otherwise disappear on dark backgrounds. Switch the preview to Dark to check it.
  - Code designs can place it themselves with `{{logo}}`.

  <details>
  <summary>Technical details</summary>
  - Closes [#302](https://github.com/jshields-ca/LatestArr/issues/302).
  - **Storage:**
    - New `design_images` table (migration `0011_design_images`) for uploads, referenced by id from a design's `settings.logo`. Backups include it, since they copy the whole database.
    - Uploads no design uses are removed after 24 hours (`pruneUnusedDesignImages`, run on upload and when a design is saved or deleted).
  - **Uploads:** `POST /api/templates/images` (editors and admins) and `GET /api/templates/images/:id` (signed in, cached as immutable).
    - `cleanImage` checks the contents, not the file name, and accepts PNG, JPEG and GIF only. SVG is refused with its own message.
    - It re-encodes the image, which drops metadata, turns photos the right way up, and scales anything over 1100 px wide down.
  - **Settings:** `logo: { source, imageId, darkImageId, url, darkUrl, urlMode, link, placement, align, maxWidth, alt }`. URLs are http(s) only and `maxWidth` runs from 40 to 550 px. Without a logo, the default design's output is unchanged (snapshot test).
  - **Rendering:**
    - `resolveLogo` embeds uploads as `cid:` attachments.
    - When sending, it fetches image URLs with the same timeout and size cap as posters and an image content type only. If that fails, the email links to the URL instead and the send carries on.
    - Previews never fetch URLs (anyone signed in can preview), so the server never requests an address on a viewer's behalf.
    - The logo's attachments are kept with the send, so "Send to the rest" includes it.
  - **Dark mode:** the dark image is hidden and kept from Outlook with a conditional comment. It's swapped in by `prefers-color-scheme` and `[data-ogsc]` rules, which are added only when a dark image is set. A dark design always shows its dark image.
  - **Web:** `DesignLogoFields` in `components/design-logo-fields.tsx`. An incomplete logo holds back Save and is left out of the preview.

  </details>

- [#311](https://github.com/jshields-ca/LatestArr/pull/311) [`2072152`](https://github.com/jshields-ca/LatestArr/commit/207215221cc56ac3a5e379fd87d990ace7328c02) Thanks [@jshields-ca](https://github.com/jshields-ca)! - **New:** A design's **Intro** and **Footer note** support simple formatting and alignment.

  - **Formatting:** **bold**, _italic_, ~~strikethrough~~, `[links](https://example.com)` (in the design's accent colour), and bulleted or numbered lists.
  - **Alignment:** each note can be left, centre or right aligned.
  - **What stays the same:** existing notes look as they did, and HTML typed into a note still shows as text. One thing to check: a `*` or `_` around words, or a line starting with `-` or `1.`, now formats.

  <details>
  <summary>Technical details</summary>
  - Closes [#290](https://github.com/jshields-ca/LatestArr/issues/290).
  - New `render/notes.ts`, using [markdown-it](https://github.com/markdown-it/markdown-it) 15 (a new server dependency) from its `zero` preset.
    - Enabled: lists, newline (`breaks: true`), emphasis, strikethrough, link, escape, entity. `html: false`.
    - `validateLink` allows only `http`, `https` and `mailto`.
    - Paragraphs, lists and links get inline styles, since email clients ignore most stylesheets. Lists are `inline-block` so they follow the note's alignment.
    - A single paragraph renders unwrapped, so the existing snapshot is unchanged. The last block's bottom gap is dropped.
  - `{{introText}}` and `{{footerNote}}` now render this Markdown in code-mode designs too, replacing [#289](https://github.com/jshields-ca/LatestArr/issues/289)'s line-break helper. Links use `noteLinkColor`, the design's accent, which `designContentVariables` passes along.
  - New settings `content.introAlign` and `content.footerAlign` (`left`, `center` or `right`; default `left`) become `mj-text align`.
  - Editor: a `NoteField` with an alignment picker in design mode and a formatting hint.

  </details>

- [#276](https://github.com/jshields-ca/LatestArr/pull/276) [`e071447`](https://github.com/jshields-ca/LatestArr/commit/e0714475552f1f690bcaf8b267b4b7ae0a0a1c11) Thanks [@jshields-ca](https://github.com/jshields-ca)! - **New:** A way back in when you forget your password. Choose a **System email** profile on the SMTP Profiles page, and the sign-in page gets a **Forgot password?** link that emails you a one-time reset link. Without email, there's a recovery command for whoever runs the server: `docker exec -it latestarr node dist/cli.js reset-password --email you@example.com` asks you for a new password. Another admin can still reset your password from the Users page.

  <details>
  <summary>Technical details</summary>
  - Closes [#264](https://github.com/jshields-ca/LatestArr/issues/264).
  - **Reset links:** `POST /auth/password-reset/request` and `/confirm`.
    - Tokens are 32 random bytes, stored as SHA-256 hashes in the new `password_reset_tokens` table. They work once, for 30 minutes.
    - A new link cancels older ones, and an account gets at most one email every 2 minutes. Requests are rate limited (5 per 15 minutes per IP).
    - The answer is the same whether or not the account exists, and the email is sent after replying, so timing doesn't reveal it either. SSO-only and deactivated accounts never get a link.
    - Using a link sets the password, signs the account out everywhere, and cancels other links. So does any other password change.
  - **Links are built from `WEB_ORIGIN`, never the request's Host header.** When the address in use doesn't match `WEB_ORIGIN` (say, a proxy in front of an install still set to localhost), email resets stay off rather than sending a broken link, and the SMTP Profiles page explains why.
  - The token travels in the URL fragment (`/reset-password#token=…`), which browsers never send to a server, so it can't reach access logs. The page removes it from the address bar.
  - **System email:** `GET`/`PUT /settings/system-mail` (admin only), stored in `settings`. Deleting the chosen profile turns it off. `/auth/providers` now says whether resets are available.
  - **Recovery command** (`dist/cli.js`):
    - `reset-password --email` asks for the new password twice at a hidden prompt (or reads one line with `--password-stdin`), signs the account out everywhere, and reactivates it if needed. The password is never printed, passed as an argument, or read from the environment.
    - `list-admins` lists the admins.
    - When run as root (the default for `docker exec`), it switches to the data folder's owner first, so SQLite never leaves root-owned files the server can't write.
    - Its actions are written to a new `audit_events` table, which the Logs page merges in.
  - CI's Docker smoke test now runs both commands as root, signs in with a password piped to `--password-stdin`, checks it refuses without a terminal, and checks no root-owned files are left in `/app/data`.
  - Docs: a "Locked out?" section in `docs/self-hosting.md`, and `WEB_ORIGIN`'s role in reset links.

  </details>

- [#322](https://github.com/jshields-ca/LatestArr/pull/322) [`2e27168`](https://github.com/jshields-ca/LatestArr/commit/2e27168f179c4b871d03ff673bbfcab807803b57) Thanks [@jshields-ca](https://github.com/jshields-ca)! - **New:** A **groups** column in a recipient import adds each person to those groups, and creates any that don't exist yet.

  - Put several groups in one cell separated by `;`, or by commas in a file separated by semicolons. Groups match by name, ignoring case and spaces.
  - The review lists each group: new or existing, and how many people the import adds to it. Nothing changes until you choose **Import**.
  - An import only adds people to groups. It never removes anyone.
  - The template file now includes a groups column.

  <details>
  <summary>Technical details</summary>
  - Part 2 of [#288](https://github.com/jshields-ca/LatestArr/issues/288).
  - **Server:**
    - Import rows take `groups: string[]` (up to 20 names of up to 100 characters each).
    - The plan gains `groups: [{ name, isNew, adding }]`, where existing group names keep their own spelling.
    - Applying, in the same transaction, creates the missing groups and inserts memberships with `onConflictDoNothing`. It returns `createdGroups` and `membershipsAdded`.
    - An existing recipient who only joins groups no longer counts as unchanged.
  - **Web:**
    - The parser reads a Group or Groups column, and in heading mode splits cells on the file's own delimiter.
    - The review has a Groups section.
    - New groups and memberships show on the page straight away (`GroupSyncContext`).

  </details>

- [#321](https://github.com/jshields-ca/LatestArr/pull/321) [`6958e27`](https://github.com/jshields-ca/LatestArr/commit/6958e2736e7793a5d7a7ed96ef441000ca4da579) Thanks [@jshields-ca](https://github.com/jshields-ca)! - **Improved:** Importing recipients now shows what will change before anything is saved, and explains the file format.

  - **Review first:** after pasting or uploading, **Review** lists the new recipients, name changes for people already on your list, who's already there unchanged, and skipped rows with the reason. Nothing changes until you choose **Import**.
  - **Names update:** a name in the file now updates an existing recipient's name. Before, the row was skipped as "Already exists". A row without a name leaves the existing name alone.
  - **File format help** with a downloadable template.
  - **Spreadsheet-friendly:** a heading row is read by column (Email, E-mail or Email address, plus Name, Full name or Display name), in any order, with other columns ignored. Quoted names like `"Smith, Jane"` stay whole, and cells copied straight from a spreadsheet work too.

  <details>
  <summary>Technical details</summary>
  - Part 1 of [#288](https://github.com/jshields-ca/LatestArr/issues/288): format help and a preview before applying.
  - **Server:** `POST /api/recipients/import` takes `dryRun: true` and returns `{ plan: { create, update, unchanged, skipped } }` without writing anything (`planRecipientImport` in `http/routes/recipient-import.ts`).
    - Applying works the plan out again inside one transaction (`applyRecipientImport`), and returns `{ created, updated, unchanged, skipped }`.
    - Emails match existing recipients ignoring case.
  - **Web:**
    - `components/import-recipients-dialog.tsx` has three steps: edit, review and done. Closing with a pasted list asks first.
    - The parser (`lib/recipient-import.ts`) gains `splitCells`, which is quote-aware and splits on commas, semicolons and tabs. It also maps heading rows to columns and drops a leading byte-order mark.

  </details>

- [#325](https://github.com/jshields-ca/LatestArr/pull/325) [`e68bd37`](https://github.com/jshields-ca/LatestArr/commit/e68bd37d15a1226fb89323885b2f794f6105bd89) Thanks [@jshields-ca](https://github.com/jshields-ca)! - **New:** Import recipients from an Excel file, and undo the last import.

  - **Excel:** upload an `.xlsx` file. Its first sheet is read like a CSV, with the same review before anything changes. Older `.xls` files get a message asking you to save as `.xlsx` or CSV.
  - **Undo last import** appears next to **Import** for 24 hours, or until your next import. It removes the people and groups the import added, takes people back out of the groups it added them to, and puts back the names it changed. Anything changed since is kept, and Undo tells you what. A person is also kept if they've been sent a newsletter since, so their history stays.

  <details>
  <summary>Technical details</summary>
  - Part 3 of [#288](https://github.com/jshields-ca/LatestArr/issues/288), which completes it.
  - **Excel:**
    - Read in the browser with [read-excel-file](https://www.npmjs.com/package/read-excel-file) 9.3.10 (MIT), loaded only when a spreadsheet is chosen. The server never parses a spreadsheet.
    - read-excel-file doesn't run formulas. It reads the values the spreadsheet app saved.
    - Limits: 5 MB and 1000 rows.
    - The first sheet becomes tab-separated text in the import box (`lib/spreadsheet.ts`), so it goes through the same parser and review as a paste or CSV.
    - Works under the app's CSP (checked in a browser).
  - **Undo:**
    - New `recipient_imports` table (migration `0012_recipient_imports`), holding the latest import's changes: recipients created, names changed, memberships added, groups created.
    - `GET /api/recipients/imports/latest` and `POST /api/recipients/imports/:id/undo` are editor-only.
    - `undoRecipientImport` runs in one transaction and returns what it undid, plus what it kept and why: edited or deactivated people, people sent a newsletter since, names changed again, and groups that were renamed, described, used by a newsletter or given other members.
    - Logged on the server.

  </details>

- [#309](https://github.com/jshields-ca/LatestArr/pull/309) [`64196a9`](https://github.com/jshields-ca/LatestArr/commit/64196a9e6e8fe286cafd45a9a3b631f55de2ab60) Thanks [@jshields-ca](https://github.com/jshields-ca)! - **New:** **Send to the rest** finishes a newsletter that only reached some of its recipients, without sending anyone a duplicate. Use it when LatestArr stopped partway, the mail server turned some people away, or a rate limit cut a send off. Open the send's **Details** in the newsletter's **History** and choose **Send to the rest**. It sends the same email, with the same items, subject and images, to only the people who didn't get it, including anyone whose delivery failed. A confirmation shows who it will go to, and their results are added to the same send. It works on the newsletter's latest send, within its lookback window, and is for editors and admins.

  <details>
  <summary>Technical details</summary>
  - Closes [#283](https://github.com/jshields-ca/LatestArr/issues/283).
  - **Migration `0010_send_to_the_rest`:**
    - `send_runs.subject`, set with `rendered_html`;
    - `send_runs.rest_sent_at`;
    - a new `send_run_attachments` table holding a send's embedded images (cid, filename, type, bytes). A newsletter's earlier sends' images are deleted when its next send renders, so storage stays at one send per newsletter.
  - **New `pipeline/send-to-the-rest.ts`:**
    - `planSendToTheRest()` checks that the send is `partial_failure` or `failed` and has its stored subject, HTML and every referenced image.
    - It also checks that it's the newsletter's latest send (no later send, by insertion order, reached anyone) and that it started within `lookbackDays`.
    - It returns the newsletter's active recipients not recorded as `sent`.
    - `sendToTheRest()` claims the run by setting it to `running` in one conditional `UPDATE`, which shares Send now's "already running" lock and stops two requests from both sending. It then sends, replaces each recipient's earlier result, and sets the final status, `finishedAt` and `restSentAt`, in a `finally` block.
    - If LatestArr stops partway, the startup clean-up from [#280](https://github.com/jshields-ca/LatestArr/issues/280) closes the send as usual.
  - **API:**
    - `GET /newsletters/:id/send-runs/:runId/rest` (editor) returns the plan, or why the send can't be finished.
    - `POST /newsletters/:id/send-runs/:runId/send-to-rest` (editor) answers 409 when the send can't be finished or another send is running.
    - The History list adds `canSendToRest` and `restSentAt`, and breaks ties on start time by insertion order.
  - **Web:** a `SendToRestDialog` in the send's details, and "Sent to the rest" with its time in History.
  - **Docs:** `self-hosting.md` covers finishing a partly sent newsletter. The interrupted-send message and alert now point to **Send to the rest**.

  </details>

- [#320](https://github.com/jshields-ca/LatestArr/pull/320) [`e359023`](https://github.com/jshields-ca/LatestArr/commit/e359023e436bf16404a9434d0090ad7954e44f62) Thanks [@jshields-ca](https://github.com/jshields-ca)! - **Fixed:** Signing in with SSO from another address, such as the server's LAN IP, failed with "Missing or expired OIDC sign-in attempt". **New:** Link SSO to an existing account from your profile.

  - **Sign-in from another address** now works: **Continue with SSO** first moves you to the address in `OIDC_REDIRECT_URI`, where your identity provider sends you back.
  - **Link SSO** in your profile connects your SSO account to the account you're signed in to. It works even when your provider doesn't mark your email address as verified, which stopped automatic matching before. **Unlink SSO** is there too, for accounts that also have a password.
  - **Plain messages:** a failed SSO sign-in now goes back to the sign-in page with a reason, not a page of raw JSON, and the logs say exactly why.

  <details>
  <summary>Technical details</summary>
  - Refs [#317](https://github.com/jshields-ca/LatestArr/issues/317).
  - **`GET /api/auth/oidc/login`** redirects to the `login` URL next to `OIDC_REDIRECT_URI` when the request's host differs. The flow cookie can only be set on the host the provider returns to. The redirect target comes from config, never the request.
  - **Callback errors** redirect to `/login?sso=<outcome>` (or `/?sso=` for linking) under `WEB_ORIGIN`. The outcomes are `expired`, `failed`, `unverified-email`, `not-linked`, `linked`, `link-taken` and `link-failed`. `OidcAccountNotLinkedError` carries a `reason` (`unverified-email`, `no-account` or `inactive`), which is logged.
  - **Linking:**
    - `POST /api/auth/oidc/link` needs a session and passes the same-origin check. It returns the provider URL, and the flow cookie records `link.<userId>`.
    - The callback links only if the same session is still signed in, and refuses an identity that belongs to another account.
    - `DELETE /api/auth/me/sso` unlinks, and is refused for an account without a password.
    - `GET /api/auth/me` adds `ssoLinked` and `hasPassword`.
  - **Web:** `lib/sso.ts` holds the outcome messages. The login page shows the reason, the app shell shows a toast after linking, and the profile has a Single sign-on section.

  </details>

- [#327](https://github.com/jshields-ca/LatestArr/pull/327) [`5b63cfc`](https://github.com/jshields-ca/LatestArr/commit/5b63cfc8be4696b76d443ca68440f12bfb825b37) Thanks [@jshields-ca](https://github.com/jshields-ca)! - **New:** Subject variables, so each issue's subject can change with each send, such as "The latest from {period}" or "{count} new: {counts}".

  - **Variables:** `{newsletter}`, `{date}`, `{shortDate}`, `{period}`, `{month}`, `{year}`, `{count}` and `{counts}`. They're filled in on each send in the newsletter's timezone, so the subject matches the dates in the email.
  - **In the form:** **Insert a variable** adds one at the cursor, and a live line shows the next subject (with example counts). A misspelled variable like `{dat}` is flagged as you type, and saving refuses it, so a typo never reaches an inbox.
  - **Preview and history:** **Preview** shows the real next subject, **Send test** uses it (with `[Test]`), and History records the subject as sent.
  - **Nothing new:** a subject built around `{count}` or `{counts}` becomes "<newsletter>: nothing new" instead of "0 new".
  - **Unchanged:** a blank subject still uses the newsletter's name, and existing subjects work exactly as before.
  - **Fixed:** Clearing a newsletter's subject now saves. It used to keep the old one.

  <details>
  <summary>Technical details</summary>
  - Closes [#267](https://github.com/jshields-ca/LatestArr/issues/267).
  - **`render/subject.ts`:**
    - `renderSubject` uses single-brace placeholders, not Handlebars, so there's no HTML escaping or template errors in a plain-text header. Only known variables are replaced, and other braces stay as typed.
    - The result has control characters and line breaks turned into spaces (no header injection), is trimmed, and is capped at 200 characters.
    - `unknownSubjectVariables` backs the save-time check, which uses a plain-language message.
  - **`render/dates.ts`:** timezone-aware date formatting, now shared by the subject and the email's send date and date range (`generatedAtFormatted`, `periodFormatted`). The email's dates now use the newsletter's timezone instead of the server's. That only differs around midnight, and an invalid timezone falls back to the server's.
  - **Web:** `components/subject-field.tsx` and `lib/subject.ts`, which mirrors the server's variables and formatting for the live preview.

  </details>

- [#274](https://github.com/jshields-ca/LatestArr/pull/274) [`559eda9`](https://github.com/jshields-ca/LatestArr/commit/559eda95d74ed5c84ce08982722a565bf45a87e9) Thanks [@jshields-ca](https://github.com/jshields-ca)! - **New:** Users can now be admins, editors, or viewers. Viewers see newsletters, designs, previews, and send history without being able to change anything. Editors can also create and send newsletters, edit designs, and manage recipients. Admins can do everything, including sources, SMTP, notifications, users, and logs. Choose a role when you add someone, or change it from the Users page. Existing users stay admins.

  <details>
  <summary>Technical details</summary>
  - Closes [#257](https://github.com/jshields-ca/LatestArr/issues/257). Roles are enforced on the server: `requireAuth(db, { read, write })` gives each route group the role it needs for `GET` and for changes, and a route can ask for a different one with `config: { minRole }` (previews are open to viewers; `GET /sources/:id/libraries` and `/users`, recipient lists, and a send's recipient results need an editor).
  - A refused request answers `403` with `code: "role_required"` and the role needed, and is logged.
  - `security.test.ts` lists every signed-in route with the role it needs, fails when a new route isn't listed, and checks each route against all three roles.
  - `POST /users` takes a `role` (default `viewer`) and `PATCH /users/:id` can change it. Admins can't change their own role, and the last active admin can't be demoted, deactivated, or deleted. Role changes apply on the next request.
  - The web app hides the pages and controls a role can't use: the sidebar is filtered, admin-only pages show a "No access" card, newsletters and designs are read-only for viewers (a disabled `fieldset`, and a read-only code editor), and pages only fetch what the role can read.
  - The SMTP Profiles page is admin-only; editors still get the profile list for choosing one on a newsletter.

  </details>

### Patch Changes

- [#308](https://github.com/jshields-ca/LatestArr/pull/308) [`43bec4e`](https://github.com/jshields-ca/LatestArr/commit/43bec4ed5f2fa93e83a7759bccf3a9a67e1f7ac1) Thanks [@jshields-ca](https://github.com/jshields-ca)! - **Improved:** BookOrbit's new logo now shows on the Sources page.

  <details>
  <summary>Technical details</summary>
  - Closes [#296](https://github.com/jshields-ca/LatestArr/issues/296).
  - `assets/logos/bookorbit.svg` is replaced by `bookorbit.webp` (243×243, 16 KB), BookOrbit's new logo from selfh.st/icons. Upstream removed the SVG on 2026-10-05 and now publishes this logo only as PNG and WebP.
  - `NOTICE.md` has been updated: the file, its source path, and the project link (`bookorbit.app`).
  - The name stays "BookOrbit", one word, as the project writes it. The sample-preview button added in this release says "Read on BookOrbit".

  </details>

- [#314](https://github.com/jshields-ca/LatestArr/pull/314) [`983ba35`](https://github.com/jshields-ca/LatestArr/commit/983ba359973408cfcb916fff09d9ed7d3134c71f) Thanks [@jshields-ca](https://github.com/jshields-ca)! - **Fixed:** Updated Handlebars, the template engine behind newsletter and design templates, to pick up upstream security fixes.

  <details>
  <summary>Technical details</summary>
  - `handlebars` 4.7.9 → 4.7.10, and the server's range raised to `^4.7.10` so older versions can't be resolved.
  - Fixes three JavaScript-injection advisories (Dependabot alerts [#71](https://github.com/jshields-ca/LatestArr/issues/71), [#72](https://github.com/jshields-ca/LatestArr/issues/72) and [#73](https://github.com/jshields-ca/LatestArr/issues/73)): an own-property check bypass, AST type confusion in `compile`, and unsafe inline embedding of precompiled templates.

  </details>

- [#313](https://github.com/jshields-ca/LatestArr/pull/313) [`01e1b96`](https://github.com/jshields-ca/LatestArr/commit/01e1b9643e9b305c1b2172d685eae52c3ceba01b) Thanks [@jshields-ca](https://github.com/jshields-ca)! - **Fixed:** Updated two bundled libraries to pick up upstream security fixes.

  <details>
  <summary>Technical details</summary>
  - Lockfile-only bump of two transitive dependencies:
    - `source-map-js` 1.2.1 → 1.2.2 (event-loop denial of service via indexed source-map offsets; reached through mjml and Tailwind);
    - `shell-quote` 1.10.0 → 1.12.0 (command injection in `quote()`; reached only through `@changesets/cli`, a dev tool).
  - Clears Dependabot alerts [#69](https://github.com/jshields-ca/LatestArr/issues/69) and [#70](https://github.com/jshields-ca/LatestArr/issues/70).

  </details>

- [#319](https://github.com/jshields-ca/LatestArr/pull/319) [`df68075`](https://github.com/jshields-ca/LatestArr/commit/df6807511248275bdc5f717bde5d7bd700ffbddc) Thanks [@jshields-ca](https://github.com/jshields-ca)! - **Improved:** Saving works the same way everywhere, so it's always clear whether you need to press Save.

  - **Save buttons** for newsletter details, alerts, backup settings, your profile, and editing a source, SMTP profile, group or recipient:
    - the button is enabled only when something has changed, with **Unsaved changes** beside it;
    - **Ctrl+S** (or **Cmd+S**) saves;
    - you're asked before losing changes: on reload, closing the tab, following a sidebar link, closing the dialog, or collapsing the newsletter.
  - **Editing a recipient:** name, email and groups all save together with **Save changes**, and **Cancel** asks before discarding. A new group typed there is created when you save, and a name that matches an existing group just adds them to it.
  - **Lookback:** an invalid lookback, such as 0 days, now says "Enter a whole number of days, 1 or more." It used to show a raw validation message.

  <details>
  <summary>Technical details</summary>
  - Closes [#295](https://github.com/jshields-ca/LatestArr/issues/295). The audit table is on the issue, and the rule is in CONTRIBUTING.md under "Saving".
  - **Shared pieces:**
    - `components/ui/save-actions.tsx` (`SaveActions`);
    - `lib/unsaved-changes.ts`: `useUnsavedChanges` (an app-wide registry plus `beforeunload`), `useSavedSnapshot`, `guardClose`, `confirmDiscard`, `saveShortcutRef` and `useSaveShortcut`.
  - **`saveShortcutRef`** is a React 19 ref with cleanup rather than `onKeyDown`, which jsx-a11y rejects on a `<form>`. It does nothing while the Save button is disabled.
  - **Sidebar links** ask through `confirmDiscard()`. The app uses `BrowserRouter`, so React Router's `useBlocker` isn't available, and the browser's Back button can't be stopped.
  - **Server:** `lookbackDays` validation messages are now a plain sentence.

  </details>

- [#307](https://github.com/jshields-ca/LatestArr/pull/307) [`4420f7b`](https://github.com/jshields-ca/LatestArr/commit/4420f7bb0721208cebccca9682de9a0adea2832e) Thanks [@jshields-ca](https://github.com/jshields-ca)! - **Fixed:** When a design is set to **Link to the library** for sections with nothing new, the section now shows "Nothing new this time." and a **Browse audiobooks** button styled like the design's other buttons, in its accent colour and in dark mode. Before, it was a bare link that didn't match the design. If the section already ends with its own "Watch on Plex"-style button, the browse button is left out so the same link doesn't appear twice.

  <details>
  <summary>Technical details</summary>
  - Fixes [#292](https://github.com/jshields-ca/LatestArr/issues/292).
  - New Handlebars helper `{{#libraryLinkFor contentType="…" label="…"}}`, which renders its block with `{label, url}` from the linked sources' library address. The else block runs when there's no library address.
  - Built-in designs no longer use `mediaList`'s `emptyFallback="link"`. They render `emptyMessage` plus the secondary `button()` inside `ifAnyItems`'s else block, wrapped in `sourceButtonsFor`'s else block when source buttons are placed per section.
  - `mediaList`'s `emptyFallback="link"` is unchanged for code-mode designs. It now shares the `libraryLink()` lookup.

  </details>

- [#282](https://github.com/jshields-ca/LatestArr/pull/282) [`5a8cab1`](https://github.com/jshields-ca/LatestArr/commit/5a8cab192b527d8b5b72ef1164161b18d351d26f) Thanks [@jshields-ca](https://github.com/jshields-ca)! - **Fixed:** If LatestArr stopped partway through sending a newsletter (a crash, restart, or upgrade), that newsletter could never send again: every later send said one was "already running". Now, when LatestArr starts, it closes the interrupted send, marks it partly sent or failed, shows who got it in History, and alerts you. Nobody who already got it is sent a duplicate.

  <details>
  <summary>Technical details</summary>
  - Fixes [#280](https://github.com/jshields-ca/LatestArr/issues/280).
  - New `closeInterruptedSends()` (`pipeline/interrupted-sends.ts`), run by `startScheduler` before refreshing jobs and before catch-up.
    - Each run still `running` becomes `partial_failure`, or `failed` if no recipient was recorded as sent.
    - It sets `finishedAt` and an error that says how many of how many recipients were reached, then logs a warning and sends a failure alert (trigger `interrupted`).
  - Nothing is resent automatically. The interrupted run keeps its `startedAt`, so missed-send catch-up treats that period as sent.
  - A send now records its item and recipient counts before the send loop rather than at the end, so an interrupted send can report "X of Y".
  - Known limit: a recipient whose message the SMTP server accepted in the instant before the stop, but which wasn't yet recorded, shows as not sent.

  </details>

- [#305](https://github.com/jshields-ca/LatestArr/pull/305) [`342d273`](https://github.com/jshields-ca/LatestArr/commit/342d273bd18996e1ab4814cbc696a040174b9c73) Thanks [@jshields-ca](https://github.com/jshields-ca)! - **Fixed:** Line breaks in a design's **Intro** and **Footer note** now show in the preview and in sent emails. Before, every line ran together into one paragraph. A blank line leaves a gap between paragraphs.

  <details>
  <summary>Technical details</summary>
  - Fixes [#289](https://github.com/jshields-ca/LatestArr/issues/289).
  - New `textWithLineBreaks()` in `render/mjml-template.ts` escapes each line and joins them with `<br>`. One or more blank lines become a single `<br><br>`.
  - `{{introText}}` and `{{footerNote}}` are now bound as a Handlebars `SafeString`, so code-mode designs get the line breaks too. The text is still escaped, so HTML typed into either box shows as text.
  - The plain-text version keeps the breaks, since `<br>` converts to a newline.

  </details>

- [#306](https://github.com/jshields-ca/LatestArr/pull/306) [`ae31270`](https://github.com/jshields-ca/LatestArr/commit/ae3127054e7677b9bf181d9359da186e3dc2c6d3) Thanks [@jshields-ca](https://github.com/jshields-ca)! - **Fixed:** In a design's preview with sample content, the source buttons now match your connected sources, for example "Read on BookOrbit" for a BookOrbit source. Before, the sample always said "Read on BookLore". With no sources connected yet, it shows neutral labels such as "Watch now" and "Read now".

  <details>
  <summary>Technical details</summary>
  - Fixes [#291](https://github.com/jshields-ca/LatestArr/issues/291).
  - `/templates/preview` loads the source connections (kind, name, public URL) and passes them to `renderDesignSample`.
  - `sampleSourceButtons()` builds the buttons with `buildSourceButtons`, so labels, merging and naming match a real send. A source without a public URL gets a stand-in URL so its button still shows in the sample.

  </details>

- [#279](https://github.com/jshields-ca/LatestArr/pull/279) [`70dda5f`](https://github.com/jshields-ca/LatestArr/commit/70dda5f6ed52a9d5d09d34465677776e87646a6e) Thanks [@jshields-ca](https://github.com/jshields-ca)! - **Fixed:** Updated two third-party libraries with published security fixes, so LatestArr isn't exposed to their denial-of-service and address-matching bugs.

  <details>
  <summary>Technical details</summary>
  - `ip-address` 10.7.0 → 10.7.3 (via `@fastify/rate-limit`, so it ships in the server): fixes an unbounded parse diagnostic on long input that could stall the process, and `isInSubnet()` comparing IPv4 and IPv6 addresses as one address space.
  - `brace-expansion` 1.1.18 → 1.1.21 and 5.0.9 → 5.0.12 (via `minimatch`, build and lint tooling): fixes stack exhaustion on nested or comma-heavy brace patterns and quadratic-time expansion.
  - Lockfile-only change (`pnpm update --depth Infinity`), within each parent's allowed range. Clears Dependabot alerts [#61](https://github.com/jshields-ca/LatestArr/issues/61)–[#68](https://github.com/jshields-ca/LatestArr/issues/68).

  </details>

- [#301](https://github.com/jshields-ca/LatestArr/pull/301) [`85e9a55`](https://github.com/jshields-ca/LatestArr/commit/85e9a557399feaa32fca6d5fc06cb63b2eb00a7a) Thanks [@jshields-ca](https://github.com/jshields-ca)! - **Fixed:** A design with a **Most watched** section couldn't preview or send for newsletters using a Tautulli source. They failed with "Send failed: data.find is not a function". Most watched now shows Tautulli's most played movies and shows again.

  <details>
  <summary>Technical details</summary>
  - Fixes [#284](https://github.com/jshields-ca/LatestArr/issues/284).
  - With a `stat_id`, Tautulli's `get_home_stats` returns that one stat block as an object, or `[]` when there are no stats. `getHomeStats` expected an array of blocks, so `.find` threw.
  - It now accepts the single block, still searches an array by `stat_id`, and returns `[]` for an empty result.
  - Any other shape (null, a different stat, `rows` that isn't a list) throws a clear "unexpected response" error instead of a `TypeError`.
  - Client, adapter and send-route tests now use Tautulli's real response shape, with tests for the array and unexpected cases.

  </details>

- Updated dependencies [[`31615b2`](https://github.com/jshields-ca/LatestArr/commit/31615b2d20e5c5fc3c1e0a1dd315ca2ba8bade4b), [`9253e16`](https://github.com/jshields-ca/LatestArr/commit/9253e16484b59d1cf9dbf305ec399812d94018b0), [`e071447`](https://github.com/jshields-ca/LatestArr/commit/e0714475552f1f690bcaf8b267b4b7ae0a0a1c11), [`e68bd37`](https://github.com/jshields-ca/LatestArr/commit/e68bd37d15a1226fb89323885b2f794f6105bd89), [`64196a9`](https://github.com/jshields-ca/LatestArr/commit/64196a9e6e8fe286cafd45a9a3b631f55de2ab60), [`85e9a55`](https://github.com/jshields-ca/LatestArr/commit/85e9a557399feaa32fca6d5fc06cb63b2eb00a7a)]:
  - @latestarr/db@0.12.0
  - @latestarr/adapter-tautulli@0.12.0
  - @latestarr/adapter-audiobookshelf@0.12.0
  - @latestarr/adapter-booklore-family@0.12.0
  - @latestarr/adapter-core@0.12.0
  - @latestarr/adapter-jellyfin@0.12.0
  - @latestarr/adapter-plex@0.12.0
  - @latestarr/adapter-romm@0.12.0
  - @latestarr/crypto@0.12.0

## 0.11.2

### Patch Changes

- Updated dependencies []:
  - @latestarr/adapter-audiobookshelf@0.11.2
  - @latestarr/adapter-booklore-family@0.11.2
  - @latestarr/adapter-core@0.11.2
  - @latestarr/adapter-jellyfin@0.11.2
  - @latestarr/adapter-plex@0.11.2
  - @latestarr/adapter-romm@0.11.2
  - @latestarr/adapter-tautulli@0.11.2
  - @latestarr/crypto@0.11.2
  - @latestarr/db@0.11.2

## 0.11.1

### Patch Changes

- [#259](https://github.com/jshields-ca/LatestArr/pull/259) [`6af4e0c`](https://github.com/jshields-ca/LatestArr/commit/6af4e0c4f0b5090d76cd6ef52215c8b57c5405fa) Thanks [@jshields-ca](https://github.com/jshields-ca)! - **Fixed:** LatestArr now checks `ENCRYPTION_KEY` when it starts. If the key is missing or invalid, it stops with a message saying how to generate one. Before, it started anyway, and saving a source or SMTP profile failed with a generic error.

  <details>
  <summary>Technical details</summary>
  - `encryptionKeyProblem()` (`apps/server/src/secrets.ts`) requires `ENCRYPTION_KEY` to be base64 that decodes to exactly 32 bytes. `index.ts` logs the problem at `fatal` and exits 1 before touching the database.
  - The wrong-length message warns that credentials already saved need the key they were saved with. ([#256](https://github.com/jshields-ca/LatestArr/issues/256))
  - The CI smoke test now starts the container with a generated key, and `CONTRIBUTING.md` describes the new startup error for dev setups where Turborepo's strict env mode drops the key.

  </details>

- [#258](https://github.com/jshields-ca/LatestArr/pull/258) [`fa938dd`](https://github.com/jshields-ca/LatestArr/commit/fa938dd481afcfd061801147bd83be10336d9b90) Thanks [@jshields-ca](https://github.com/jshields-ca)! - **Improved:** LatestArr now points to its new home at [latestarr.app](https://www.latestarr.app). The web UI footer links the website, the docs, GitHub Discussions, issue reporting and the license, and credits LatestArr's contributors, as the site does. The Add source dialog links each source type's setup guide, and the Default design's email footer links LatestArr.app instead of GitHub.

  <details>
  <summary>Technical details</summary>
  - **Web UI footer:** the links (LatestArr.app, Docs, Discussions, Report an issue, GPLv3 license) sit in a labelled `nav`, with "© 2026 LatestArr contributors · Led by Jeremy Shields" beneath, linking jeremyshields.ca. The old scootr.ca author link is gone. ([#251](https://github.com/jshields-ca/LatestArr/issues/251))
  - **Add source dialog:** a "Setup guide for …" link to that type's page under `latestarr.app/docs/sources`. Plex, BookLore, Grimmory and Audiobookshelf now show the testers note too, linking [#244](https://github.com/jshields-ca/LatestArr/issues/244), to match the README; Jellyfin and Emby still link [#196](https://github.com/jshields-ca/LatestArr/issues/196).
  - **Code mode:** the variables reference links the code mode guide.
  - **Email footer:** the Default design links `https://www.latestarr.app` (with a globe icon) in place of the repository, and keeps "Report an issue". ([#252](https://github.com/jshields-ca/LatestArr/issues/252))
  - **Footer icons fixed:** the email footer icons were never visible. Their SVG stroke colour was written `%23978490` inside base64, where it isn't URL-decoded, so it was an invalid colour. They now use a literal `[#978490](https://github.com/jshields-ca/LatestArr/issues/978490)`.
  - The default design snapshots were re-recorded for the footer change.

  </details>

- Updated dependencies []:
  - @latestarr/adapter-audiobookshelf@0.11.1
  - @latestarr/adapter-booklore-family@0.11.1
  - @latestarr/adapter-core@0.11.1
  - @latestarr/adapter-jellyfin@0.11.1
  - @latestarr/adapter-plex@0.11.1
  - @latestarr/adapter-romm@0.11.1
  - @latestarr/adapter-tautulli@0.11.1
  - @latestarr/crypto@0.11.1
  - @latestarr/db@0.11.1

## 0.11.0

### Minor Changes

- [#177](https://github.com/jshields-ca/LatestArr/pull/177) [`c3e828a`](https://github.com/jshields-ca/LatestArr/commit/c3e828ab7fa5ea7d25111ea1f590033af6895e60) Thanks [@jshields-ca](https://github.com/jshields-ca)! - **Improved:** The Logs page now records what's actually happening: every newsletter send and how many people it reached, recipients that couldn't be delivered to, sources that couldn't be reached, sign-ins and failed sign-in attempts, and each settings change along with who made it. A new `LOG_LEVEL` setting controls how much detail is kept.

  <details>
  <summary>Technical details</summary>

  Closes [#168](https://github.com/jshields-ca/LatestArr/issues/168). Previously the server had three explicit log calls in total, so the Logs page only ever showed startup lines.

  - **Shared logger** (`apps/server/src/logger.ts`): one pino instance for Fastify, the send pipeline, and the scheduler, so scheduled sends (which have no request) reach the Logs page too. `LOG_LEVEL` (default `info`) is read from the environment and passed through `docker-compose.yml`; an unknown value falls back to `info` with a warning instead of crashing on startup.
  - **Who did it**: `requireAuth` swaps `request.log` for a child logger carrying `user` (the signed-in admin's email), so every line from an authenticated route records the actor.
  - **Sends** (`pipeline/run-newsletter.ts`): `runNewsletter` takes `{ trigger, log }` and logs every outcome exactly once — start, success/partial/total failure with counts and duration, each undeliverable recipient (warn), the specific source that couldn't be fetched (warn), a send with no active recipients or no usable sources (warn), and a refused send (not found / misconfigured / already running) as a warn rather than an error. The send-now route and scheduler no longer log send failures themselves.
  - **Scheduler**: each refresh logs one line listing every enabled newsletter's next run; startup catch-ups are logged and tagged `trigger: "catch-up"`, cron fires `"scheduled"`, and send-now `"manual"`.
  - **Settings changes**: create/update/delete for sources, SMTP profiles, recipients (plus a one-line import summary), groups and memberships, newsletters (with "Enabled"/"Paused" for the toggle and a `fields` list of what changed), templates, and newsletter source/group links. Connection and test-email results for sources and SMTP profiles. Sign-in, failed sign-in (with IP), sign-out, SSO sign-in/rejection, first-admin creation, and password/profile changes.
  - Field names are logged for updates, never values, so passwords and API keys can't leak into logs. Tests assert log levels, the `user`/`trigger` fields, and that a password never appears in the buffer.

  </details>

- [#209](https://github.com/jshields-ca/LatestArr/pull/209) [`4b4d29d`](https://github.com/jshields-ca/LatestArr/commit/4b4d29de22120b1be2569f9a3a34eca2c4b5d3e8) Thanks [@jshields-ca](https://github.com/jshields-ca)! - **New:** Designs can be edited as code. On any design, **Edit as code** switches it to hand-written MJML. You start from exactly the markup its options produce, so you never start from a blank page. The code editor highlights Handlebars tags, flags mistakes on the line where they happen before you save, and sits beside the same live preview. A **Variables and helpers** panel lists everything you can use. The intro, footer note, and buttons stay in **Text and buttons**, so they work the same in code designs.

  <details>
  <summary>Technical details</summary>

  Closes [#200](https://github.com/jshields-ca/LatestArr/issues/200) (part of [#199](https://github.com/jshields-ca/LatestArr/issues/199)).

  - Editor: CodeMirror 6 (`components/code-editor.tsx`, loaded on demand in its own chunk), with HTML highlighting coloured from the app's theme tokens, Handlebars tags marked, and server-reported issues as lint diagnostics. `components/design-code-reference.tsx` documents the render context and the `mediaList`, `ifAnyItems`, and `ifKindLinked` helpers.
  - Server: `render/code-template.ts` checks code before preview and save. A Handlebars syntax error, or markup MJML can't render at all, is an error (422, with `issues`), shown in plain words with its line. MJML's own validation messages are warnings, since sends still render best-effort HTML. MJML is validated with the `{{ }}` tags blanked out, so line numbers still match.
  - `POST /templates/preview` accepts `mjml` alongside `settings`. `POST /templates/:id/convert-to-code` switches a design to code. `POST`/`PATCH /templates` take an explicit `mode`, and saving a code design with its `settings` no longer turns it back into an options design.
  - Designs list: code designs sit with the others (marked "Code") and duplicate with their code.
  - The built-in design's buttons no longer set `width="auto"`, which MJML flags as invalid. The rendered email looks the same, since the button's table already shrinks to fit.

  </details>

- [#224](https://github.com/jshields-ca/LatestArr/pull/224) [`e68624a`](https://github.com/jshields-ca/LatestArr/commit/e68624a7c725c403dbf7d397a3dd2a3004e5383d) Thanks [@jshields-ca](https://github.com/jshields-ca)! - **Fixed:** Newsletters look right in dark-mode email apps. Emails now say they support light and dark mode, and include dark versions of the design's own colours, so apps like Apple Mail and Outlook.com use those instead of guessing. Type badges have a thin outline, so they stay visible in apps that remove backgrounds (such as Thunderbird's dark message view).

  <details>
  <summary>Technical details</summary>

  Closes [#216](https://github.com/jshields-ca/LatestArr/issues/216).

  - Designs declare `color-scheme: light dark` (meta tags and `:root`) and always set an explicit body background.
  - For a light design, dark colours are derived from its palette. `@media (prefers-color-scheme: dark)` rules, plus `[data-ogsc]`/`[data-ogsb]` rules for Outlook.com, swap each inline colour by value (e.g. `[style*="color:[#241521](https://github.com/jshields-ca/LatestArr/issues/241521)"]`), so no element needs its own class and custom palettes work too. Palette colours are lower-cased so the selectors match. A design that's already dark only declares support.
  - Badges get a 1px border mixed from the accent colour. The Default design's snapshot changes accordingly.
  - Gmail's apps apply their own dark mode and ignore these styles, so results there vary.

  </details>

- [#226](https://github.com/jshields-ca/LatestArr/pull/226) [`8df22e9`](https://github.com/jshields-ca/LatestArr/commit/8df22e95c8ce542153f0c817011acd4727254632) Thanks [@jshields-ca](https://github.com/jshields-ca)! - **Improved:** The Default design has a fresh look to match the LatestArr app. The newsletter sits on a white card with an accent bar, and the header shows the date range, how many items are new, and a count for each type. Items are grouped into Movies, TV, Books, and so on, with smaller posters, tidier spacing, and summaries trimmed to about two lines.

  **New:** Several new episodes of the same show now share one row, like "The Daily Show · 4 new episodes", with each episode listed underneath, so a week of a daily show doesn't fill the email. It's on by default, and you can switch it off in a design's Sections settings. Designs you saved earlier keep their "Group by type" setting; turn it on in the design editor to get the new sections.

  <details>
  <summary>Technical details</summary>

  Closes [#218](https://github.com/jshields-ca/LatestArr/issues/218) and [#219](https://github.com/jshields-ca/LatestArr/issues/219).

  - `render/design.ts`: the email is an `mj-wrapper` card with a 4px accent top border on a tinted page (`page` colour, with its own dark-mode rule), with the credits below the card. Cards rows have a 72px poster and hairline dividers, `overviewShort`, and a pill badge. `groupByType` now defaults to true, and TV episodes and seasons share one "TV" section (`contentType="tv_episode,tv_season"`). New option `sections.groupEpisodes` (default true).
  - `render/mjml-template.ts`: `mediaList` takes `groupEpisodes="true"` and comma-separated `contentType`. `ifAnyItems` and `ifKindLinked` accept several types, and `ifKindLinked` is also true when a type has items, so a section never hides real items. New context values: `periodFormatted`, `itemCount`, `kindCounts`, `hasLinkedSources`, and per item `overviewShort`, `episodes`, `episodeCount`, `moreEpisodes`. The code-mode reference documents them.
  - An issue with nothing new and no linked sources says "No new items in this period." instead of rendering nothing.
  - Design editor: a "Group a show's new episodes" switch; the section order lists Movies, TV, Books, Audiobooks, Games and moves TV's two types together; the "lookback line" option is now "Show the date range and counts". The sample preview includes two episodes of one show.
  - Default snapshots re-recorded.

  </details>

- [#212](https://github.com/jshields-ca/LatestArr/pull/212) [`71d9e58`](https://github.com/jshields-ca/LatestArr/commit/71d9e58eb57d96e4343d63f64bf23afea01f4b6f) Thanks [@jshields-ca](https://github.com/jshields-ca)! - **Fixed:** Deleting a design that a newsletter uses no longer fails with an error. Those newsletters switch back to the Default design, and the Designs page now shows which newsletters use each design and says so before you confirm.

  <details>
  <summary>Technical details</summary>

  `DELETE /templates/:id` failed with `SQLITE_CONSTRAINT_FOREIGNKEY` whenever a newsletter referenced the design. It now clears those newsletters' `templateId` and deletes the design in one transaction, logging which newsletters changed. `ConfirmDeleteButton` takes an optional `prompt`.

  </details>

- [#206](https://github.com/jshields-ca/LatestArr/pull/206) [`586a3b6`](https://github.com/jshields-ca/LatestArr/commit/586a3b686d504b0db46d5c34e6fecaa4d50a25b4) Thanks [@jshields-ca](https://github.com/jshields-ca)! - **New:** Design how your newsletters look without drag-and-drop. The new **Designs** page (it replaces Templates) lets you pick colours, font, and layout (cards, compact list, or grid); choose which details each item shows; group items by type in your own order; decide what an empty section shows; add a "Most watched" section; and add custom CSS. A live preview updates as you change things, with sample content or any of your real newsletters. Existing newsletters look exactly as before: they use the Default design, which you can duplicate as a starting point.

  **Fixed:** Buttons no longer need a separate "Save buttons" click. They now live in the design and save with everything else.

  <details>
  <summary>Technical details</summary>

  Part of [#199](https://github.com/jshields-ca/LatestArr/issues/199) (phases 1 and 2; phase 1's renderer shipped in [#205](https://github.com/jshields-ca/LatestArr/issues/205)) and closes [#197](https://github.com/jshields-ca/LatestArr/issues/197).

  - Web: `pages/designs-page.tsx` (list, with the built-in Default shown first; create from Default, duplicate, delete) and `pages/design-editor-page.tsx` (settings in collapsible sections, with a sticky preview that re-renders 400 ms after the last change through `POST /templates/preview`, ignoring stale responses; unsaved-changes indicator and leave warning; explicit Save). Nav item and route `/designs`; `/templates` redirects there.
  - Newsletter Content panel: `DesignPicker` replaces the Template picker (Default and your designs, with Edit linking to the design editor), saving with an inline `SaveStatus` instead of a toast. The intro, footer note, buttons, and font moved into the design in [#207](https://github.com/jshields-ca/LatestArr/issues/207).
  - `lib/design.ts` mirrors the server's design settings shape and defaults (`withDesignDefaults` fills options missing from older saved designs).
  - Server: the ungrouped compact and grid layouts line up with the title, like grouped sections; ungrouped cards stays flush so the Default design's recorded output is unchanged.

  </details>

- [#210](https://github.com/jshields-ca/LatestArr/pull/210) [`7159892`](https://github.com/jshields-ca/LatestArr/commit/71598927c31c910b27368e39e554984e95b3aa54) Thanks [@jshields-ca](https://github.com/jshields-ca)! - **Improved:** The old drag-and-drop template editor is gone, replaced by designs. Templates you built with it become code designs automatically. They send exactly as before, and you can now edit them in the code editor with a live preview. The web app is also much smaller: the drag-and-drop editor alone was a 2.3 MB download.

  <details>
  <summary>Technical details</summary>

  Closes [#199](https://github.com/jshields-ca/LatestArr/issues/199).

  - Removed `grapesjs` and `grapesjs-mjml`, `apps/web/src/lib/grapesjs-*` and `pages/template-editor-page.tsx` (and their tests), and the `cdnjs.cloudflare.com` style and font CSP sources the editor's icon font needed. `/templates/:id/edit` redirects to `/designs/:id`.
  - Migration `0007_retire_drag_and_drop` drops `templates.design_json` (the editor's own project state) and `templates.compiled_html` (never read). A template that was never saved from the editor has no markup and always sent with Default, so it becomes an options design with the default settings.
  - `POST /templates` with only a name now creates an options design. `PATCH` changes `mode` only when it's given explicitly, so saving a code design's text and buttons can't turn it back into an options design.
  - README, self-hosting guide, and CONTRIBUTING describe designs instead of drag-and-drop.

  </details>

- [#211](https://github.com/jshields-ca/LatestArr/pull/211) [`e367342`](https://github.com/jshields-ca/LatestArr/commit/e367342bb3c1d3bc3c1c5232a71bfc5c7e15bb5e) Thanks [@jshields-ca](https://github.com/jshields-ca)! - **New:** Jellyfin and Emby sources, for movies, TV episodes, books, and audiobooks. Add one with an API key. Newsletters show each item's poster, details, and a link that opens it in your server's web app, and you can import the server's users as recipients. **These need testers:** they're built from the published API docs but haven't been tried on a real server yet. If you run Jellyfin or Emby, please [tell us how it went](https://github.com/jshields-ca/LatestArr/issues/196).

  <details>
  <summary>Technical details</summary>

  Part of [#196](https://github.com/jshields-ca/LatestArr/issues/196) (the issue stays open until both are confirmed on real servers).

  - New `@latestarr/adapter-jellyfin` package: one client over the API Jellyfin and Emby share (`/System/Info`, `/Library/MediaFolders`, `/Users`, `/Items`, `/Items/{id}/Images/Primary`), with two thin adapters, `jellyfin` and `emby`. They differ only in how the key is sent (Jellyfin: `Authorization: MediaBrowser Token="…"`; Emby: `X-Emby-Token`) and in the web app's item link format. The key is never put in a URL.
  - Recent items are sorted by date added (neither server filters on it), requested once per chosen library, and cut at the lookback window. Episodes are titled by series with an `SxxExx - episode` subtitle and use the series poster. Books and audiobooks show their author; audiobooks show their length.
  - Web: both appear in Add source with an API-key hint and a "needs testers" note linking to [#196](https://github.com/jshields-ca/LatestArr/issues/196), and support Import users. README marks both "🧪 Needs testers" with a call for testers.

  </details>

- [#202](https://github.com/jshields-ca/LatestArr/pull/202) [`7df281b`](https://github.com/jshields-ca/LatestArr/commit/7df281bd3b05f867195919558a588778c86f8843) Thanks [@jshields-ca](https://github.com/jshields-ca)! - **New:** Preview a newsletter before it goes out. The new **Preview** button shows exactly what the next send would contain, with real items, images, and your intro and buttons, without emailing anyone. From the same window you can send a test copy to just yourself.

  <details>
  <summary>Technical details</summary>

  Closes [#193](https://github.com/jshields-ca/LatestArr/issues/193). `apps/server/src/pipeline/run-newsletter.ts` now separates loading a newsletter (`loadNewsletter`), its SMTP sender (`loadSender`), and rendering from delivery. Real sends, `previewNewsletter`, and `sendTestNewsletter` all use the same render path, so the preview matches the sent email.

  - `POST /newsletters/:id/preview` returns `{ subject, html, items }`. Embedded images (normally `cid:` attachments) are swapped for inline `data:` URIs so a browser can show them. It needs no SMTP profile, creates no send-run, and doesn't affect missed-send catch-up. A failure returns 502 with the same readable reason as Send now and is logged as a warning.
  - `POST /newsletters/:id/send-test` (`{ to }`) sends the render to one address with a `[Test]` subject prefix, with no send-run, and logs `Sent a test of "…" to …` with `trigger: "test"` and the admin's email.
  - Web: `NewsletterPreviewDialog` renders the HTML in a sandboxed `<iframe srcdoc>` (no scripts or same-origin access; popups allowed so the email's links open in a new tab) and prefills the test address with the signed-in admin's email via a new `useOptionalAuth()`.

  This preview is also the live preview the upcoming design editor ([#199](https://github.com/jshields-ca/LatestArr/issues/199)) and code mode ([#200](https://github.com/jshields-ca/LatestArr/issues/200)) will build on.

  </details>

- [#204](https://github.com/jshields-ca/LatestArr/pull/204) [`3d4ec3f`](https://github.com/jshields-ca/LatestArr/commit/3d4ec3f92fc9b91c17bf17d9259f5d3e8ada6703) Thanks [@jshields-ca](https://github.com/jshields-ca)! - **New:** Get alerted when a scheduled newsletter fails. A new **Notifications** page can email you through one of your SMTP profiles, post to Discord, Slack, ntfy, or Apprise, or send generic JSON to your own endpoint. It covers sends that fail entirely, sends that only reach some recipients, and newsletters that can't send at all, for example because their SMTP profile was deleted. Use **Send test alert** to check a destination before saving.

  <details>
  <summary>Technical details</summary>

  Closes [#195](https://github.com/jshields-ca/LatestArr/issues/195).

  - `apps/server/src/notifications/alerts.ts`: settings live in the `settings` table (key `notifications`), with the webhook URL encrypted like other credentials, since Discord and Slack webhook URLs grant posting rights. `sendFailureAlert` never throws, rate-limits to one alert per newsletter and kind per hour (in memory), and logs each delivery attempt. Formats: Discord `{content}`, Slack `{text}`, ntfy plain-text body with `Title`/`Priority`/`Tags` headers, Apprise `{title, body, type}`, and generic JSON `{event, title, message, newsletter, trigger, sendRunId, time}`. Webhook requests time out after 10s.
  - `run-newsletter.ts` alerts for scheduled and catch-up sends only: on a thrown failure (including `NewsletterMisconfiguredError`, but not an overlapping run or a deleted newsletter), when a send reaches none of its recipients, and on partial failure. Manual Send now never alerts.
  - `GET/PUT /notifications` (the URL is never returned, only `hasUrl`/`urlHost`; an omitted `url` keeps the saved one; `http(s)` only) and `POST /notifications/test`, which tests the settings as entered without saving them.
  - SMTP credential building moved to a shared `mailer/credentials.ts` (`smtpCredentialsFor`), used by the SMTP profile routes, the send pipeline, and alerts.
  - Web: `/notifications` page (nav item "Notifications") with an explicit Save; the only SMTP profile and the admin's email are prefilled. Documented under "Failure alerts" in `docs/self-hosting.md`.

  </details>

- [#215](https://github.com/jshields-ca/LatestArr/pull/215) [`ebc2c5c`](https://github.com/jshields-ca/LatestArr/commit/ebc2c5cd159479bca6d17bcb5719d90bd781b0b4) Thanks [@jshields-ca](https://github.com/jshields-ca)! - **Improved:** The Docker image now runs on Node.js 24, the current long-term support release. Node 22 stops getting security fixes in April 2027. Nothing changes for your setup: pull the new image and restart, and your data and settings carry over.

  <details>
  <summary>Technical details</summary>

  Closes [#186](https://github.com/jshields-ca/LatestArr/issues/186).

  - `docker/Dockerfile`: both stages use `node:24-alpine`.
  - `.nvmrc` and `engines.node` are 24; `@types/node` is `^24.19.0` in every package, matching the runtime (Dependabot still ignores its majors).
  - CI tests on Node 24 and 26 (26 becomes LTS in October 2026); the release workflow runs on 24.

  </details>

- [#203](https://github.com/jshields-ca/LatestArr/pull/203) [`1760569`](https://github.com/jshields-ca/LatestArr/commit/1760569a54163bc88a565e9854e614f113a4f08f) Thanks [@jshields-ca](https://github.com/jshields-ca)! - **New:** A newsletter can skip its scheduled send when there's nothing new, so recipients don't get an empty email. It's on for newsletters you create from now on; existing newsletters keep sending as before until you turn it on under **Delivery**. Skipped sends show in History as "Skipped (nothing new)", and **Send now** always sends.

  <details>
  <summary>Technical details</summary>

  Closes [#194](https://github.com/jshields-ca/LatestArr/issues/194).

  - `newsletters.skip_when_empty` (migration `0005_confused_penance.sql`, default `false` so existing rows are unchanged); `POST /newsletters` sets it to `true` unless given, and `PATCH` accepts it.
  - New `skipped` send-run status (the column is TypeScript-enum text, so no migration). In `run-newsletter.ts`, after rendering, a scheduled or catch-up run with zero newly added items and the option on is marked `skipped` without storing HTML or emailing anyone, and logs `Skipped "…": nothing new in the last N days`. The skipped run keeps its `startedAt`, so missed-send catch-up treats it as handled rather than retrying. A custom template's empty-section fallback content doesn't count as "new". Manual Send now is never skipped.
  - Web: a switch in the Details form's Delivery section, saved with **Save changes**; History and the Dashboard show "Skipped (nothing new)".

  </details>

- [#230](https://github.com/jshields-ca/LatestArr/pull/230) [`cb8fb8e`](https://github.com/jshields-ca/LatestArr/commit/cb8fb8e03b0d4a2e03772b9d193599ca8f7fdb0e) Thanks [@jshields-ca](https://github.com/jshields-ca)! - **New:** More than one person can manage LatestArr. The new **Users** page lets you add people with a temporary password, which they replace with their own the first time they sign in. You can also reset passwords, deactivate or reactivate accounts, and delete users. Everyone has full admin access for now. With SSO set up, add someone with the email their provider uses, and they can sign in with SSO straight away.

  **Fixed:** Deactivating an account now signs it out immediately; before, an open session kept working until it expired. Sign-in email addresses are no longer case-sensitive.

  <details>
  <summary>Technical details</summary>

  Closes [#227](https://github.com/jshields-ca/LatestArr/issues/227).

  - Server: `GET/POST /users` and `PATCH/DELETE /users/:id`, admin-only. Users can't deactivate or delete themselves, and a last-active-admin check is kept as a safeguard. Deleting a user clears `templates.createdBy` and keeps the design. Deactivating or resetting a password ends that user's sessions (`deleteUserSessions`). Changes are logged with who made them.
  - Migration `0008_user_management` adds `users.must_change_password`, set on accounts created or reset by an admin. `PATCH /auth/me` clears it on a password change, refuses reusing the current password, and ends the user's other sessions.
  - `getSessionUser` rejects sessions of deactivated users. Login matches email case-insensitively.
  - OIDC links a new SSO identity to an existing active account with the same email when `email_verified` is true. It still never creates accounts once one exists.
  - Web: a Users page (nav item, `/users`) with add, reset-password, deactivate, and delete; `ProtectedRoute` shows a "Choose a new password" screen while `mustChangePassword` is set. The self-hosting guide gains a Users section and notes on SSO linking.
  - The `role` column already allows editor and viewer. Enforcing those roles is a follow-up.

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

- [#238](https://github.com/jshields-ca/LatestArr/pull/238) [`b3657dd`](https://github.com/jshields-ca/LatestArr/commit/b3657ddff1f5e4911d1ec7b30b432fdd77e30f51) Thanks [@jshields-ca](https://github.com/jshields-ca)! - **New:** Newsletters can now show where to watch. Designs add a button for each linked source that has a public URL, such as **Watch on Plex**, **Read on BookLore** or **Play on RomM**. You choose where the buttons go: after the items, under each section, or near the top. You can also place your own buttons above the intro, below it, or at the end.

  <details>
  <summary>Technical details</summary>
  - New design settings: `content.sourceButtons` `{ enabled (default true), placement: "top" | "sections" | "end" (default "end") }` and `content.ctaPlacement: "beforeIntro" | "afterIntro" (default) | "end"`. With grouping off, "sections" falls back to "end". ([#234](https://github.com/jshields-ca/LatestArr/issues/234), [#235](https://github.com/jshields-ca/LatestArr/issues/235))
  - `buildSourceButtons` (`render/source-buttons.ts`) builds the buttons from each linked source's public URL only, never its base URL.
    - The verb and service name come from the source type; a Tautulli source's button says Plex.
    - Sources that share a URL become one button.
    - When two buttons would have the same label, each uses its source's name instead. ([#234](https://github.com/jshields-ca/LatestArr/issues/234))
  - Source buttons are outlined; your own buttons stay filled.
  - Code-mode designs get `{{#each sourceButtons}}` (`label`, `url`, `kinds`) and the `{{#sourceButtonsFor contentType="movie,tv_episode"}}` helper, both listed in the code reference.
  - The design preview shows sample buttons.
  - The Default design's output is unchanged when no source has a public URL.

  </details>

- [#208](https://github.com/jshields-ca/LatestArr/pull/208) [`fae90c9`](https://github.com/jshields-ca/LatestArr/commit/fae90c9d32ce0bd94b337c0f8c8fb21ddb2ed2f0) Thanks [@jshields-ca](https://github.com/jshields-ca)! - **Improved:** A newsletter's intro, footer note, buttons, and font are now part of its design, set in the design editor where the live preview shows them. The newsletter's settings keep to what goes out, when, and to whom. When you upgrade, each newsletter's existing text, buttons, and font move into a design automatically, so every email looks exactly as before. A newsletter on Default with any of those set gets its own copy of Default, named after it.

  <details>
  <summary>Technical details</summary>

  Closes [#207](https://github.com/jshields-ca/LatestArr/issues/207) (part of [#199](https://github.com/jshields-ca/LatestArr/issues/199)).

  - Design settings gain `content: { intro, footerNote, ctas }` (up to 4 buttons, http(s) links only). The pipeline passes them to every template as `{{introText}}`, `{{footerNote}}`, and `{{#each ctas}}`, so code templates keep working. The Default design no longer takes a per-newsletter font.
  - `render/migrate-content-into-designs.ts` runs once at startup (flagged by the `migration.contentIntoDesigns` settings key). Newsletters sharing a design with different text get a copy each; newsletters with no text keep the original. The old `newsletters` columns stay unused for one release so you can roll back.
  - The newsletter API no longer accepts `emailFont`, `introText`, `footerNote`, or `ctas`. The design editor gets a "Text and buttons" section; Save waits until every button is complete, and half-finished buttons are left out of the preview.

  </details>

- [#222](https://github.com/jshields-ca/LatestArr/pull/222) [`bd3753b`](https://github.com/jshields-ca/LatestArr/commit/bd3753b11564e10bcdd459f806bdceb411583d3a) Thanks [@jshields-ca](https://github.com/jshields-ca)! - **Improved:** Newsletters now include a plain-text version alongside the HTML, which spam filters prefer and text-only email readers can show. The deliverability guide also explains how to check your DKIM record when a received email reports `dkim=temperror` or `dkim=fail`.

  <details>
  <summary>Technical details</summary>

  Closes [#220](https://github.com/jshields-ca/LatestArr/issues/220).

  - `render/plain-text.ts` converts the rendered HTML with `html-to-text`: wrapped at 78 characters, links shown as `Title [url]`, images and styles dropped. It is generated from the final HTML, so code designs get one too. Sent as `text` on both real sends and test sends, so messages become `multipart/alternative`.
  - `docs/deliverability.md`: a "temperror or fail" section on checking the DKIM selector record, and a note about the text part.

  </details>

### Patch Changes

- [#179](https://github.com/jshields-ca/LatestArr/pull/179) [`c26f5a4`](https://github.com/jshields-ca/LatestArr/commit/c26f5a47e51d2efcbb8e7c86847168c3bcff116a) Thanks [@jshields-ca](https://github.com/jshields-ca)! - **Fixed:** Setting `TRUST_PROXY=true` in `.env` now takes effect. Before, Docker Compose never passed it to the container, so instances behind a reverse proxy saw every visitor as the proxy's IP address (sharing one sign-in rate limit) and didn't mark the session cookie as secure.

  <details>
  <summary>Technical details</summary>

  Closes [#176](https://github.com/jshields-ca/LatestArr/issues/176). `TRUST_PROXY` was documented in `.env.example` and `docs/self-hosting.md` but missing from `docker-compose.yml`'s `environment:` block, so `process.env.TRUST_PROXY` was always unset inside the container and Fastify's `trustProxy` stayed off. Added `TRUST_PROXY: ${TRUST_PROXY:-}`.

  CI now fails if any key in `.env.example` isn't referenced in `docker-compose.yml`, so a newly documented setting can't be silently dropped again.

  </details>

- [#221](https://github.com/jshields-ca/LatestArr/pull/221) [`f8224b7`](https://github.com/jshields-ca/LatestArr/commit/f8224b70fe1687e38dc3fee2408168929908d058) Thanks [@jshields-ca](https://github.com/jshields-ca)! - **Fixed:** TV episodes from Plex and Tautulli now show the show's poster instead of a wide video still, so every image in the newsletter is the same shape. Items with no runtime, page count, or rating no longer leave an empty line, and a rating on its own no longer starts with a stray "·".

  <details>
  <summary>Technical details</summary>

  Closes [#217](https://github.com/jshields-ca/LatestArr/issues/217).

  - Plex uses `grandparentThumb` for episodes, and Tautulli uses `grandparent_thumb`, each falling back to the episode's own `thumb`. Seasons already use their own portrait art.
  - The render context gains `detailsLine`: runtime, pages, length, or platform, then rating, joined with " · ". Designs render the details line only when it has content. The code-mode reference lists `detailsLine`, and the individual fields are unchanged for existing code designs.

  </details>

- [#188](https://github.com/jshields-ca/LatestArr/pull/188) [`e2c0c52`](https://github.com/jshields-ca/LatestArr/commit/e2c0c525d3f63aa0aef4beaab9c451a72111011a) Thanks [@jshields-ca](https://github.com/jshields-ca)! - **Improved:** Building or developing LatestArr from source now needs Node.js 22 or newer. Node 20 reached end of life in April 2026. Nothing changes if you run the Docker image, which already uses Node 22.

  <details>
  <summary>Technical details</summary>

  `engines.node` is now `>=22` and the CI matrix tests Node 22 (what the Docker image runs) and Node 24 (the next LTS) instead of 20 and 22. This unblocks `jsdom` 30, which requires Node `^22.22.2 || ^24.15.0 || >=26`.

  </details>

- [#229](https://github.com/jshields-ca/LatestArr/pull/229) [`724e97f`](https://github.com/jshields-ca/LatestArr/commit/724e97f1844cd94dbbf6c6e51afae9aa67efc192) Thanks [@jshields-ca](https://github.com/jshields-ca)! - **Improved:** The Add source dialog's example name and addresses now match the source type you pick (for example `http://localhost:8096` for Jellyfin), instead of always showing Tautulli's. A design switched to code no longer opens with about 25 lines of generated dark-mode styles. One short comment stands in for them and adds them when the email is sent; delete it to leave them out.

  <details>
  <summary>Technical details</summary>

  Closes [#228](https://github.com/jshields-ca/LatestArr/issues/228).

  - `sources-page.tsx`: each source kind has `examples` for the Name, Base URL, and Public URL placeholders, used in the Add and Edit dialogs.
  - `render/design.ts`: `buildDesignMjml(settings, { darkModeMarker: true })` writes a `<!-- latestarr:dark-mode … -->` marker instead of the generated head styles, and `expandDarkModeMarker` replaces it with them at render time. That happens in the send pipeline, previews, and the sample preview. Convert-to-code uses the marker. Code designs without it, including old drag-and-drop templates, are unchanged.

  </details>

- Updated dependencies [[`586a3b6`](https://github.com/jshields-ca/LatestArr/commit/586a3b686d504b0db46d5c34e6fecaa4d50a25b4), [`7159892`](https://github.com/jshields-ca/LatestArr/commit/71598927c31c910b27368e39e554984e95b3aa54), [`08172d5`](https://github.com/jshields-ca/LatestArr/commit/08172d5c7cd24f7d7e1181bcab5191e0bf8156dd), [`e367342`](https://github.com/jshields-ca/LatestArr/commit/e367342bb3c1d3bc3c1c5232a71bfc5c7e15bb5e), [`f8224b7`](https://github.com/jshields-ca/LatestArr/commit/f8224b70fe1687e38dc3fee2408168929908d058), [`1760569`](https://github.com/jshields-ca/LatestArr/commit/1760569a54163bc88a565e9854e614f113a4f08f), [`cb8fb8e`](https://github.com/jshields-ca/LatestArr/commit/cb8fb8e03b0d4a2e03772b9d193599ca8f7fdb0e), [`03d9f31`](https://github.com/jshields-ca/LatestArr/commit/03d9f3130f9fc28d1f51663107b7e5a346b4d3d6), [`fae90c9`](https://github.com/jshields-ca/LatestArr/commit/fae90c9d32ce0bd94b337c0f8c8fb21ddb2ed2f0)]:
  - @latestarr/db@0.11.0
  - @latestarr/adapter-audiobookshelf@0.11.0
  - @latestarr/adapter-romm@0.11.0
  - @latestarr/adapter-jellyfin@0.11.0
  - @latestarr/adapter-plex@0.11.0
  - @latestarr/adapter-tautulli@0.11.0
  - @latestarr/adapter-core@0.11.0
  - @latestarr/adapter-booklore-family@0.11.0
  - @latestarr/crypto@0.11.0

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

- [#165](https://github.com/jshields-ca/LatestArr/pull/165) [`05eba36`](https://github.com/jshields-ca/LatestArr/commit/05eba36b8e3c431443a7e2b9179b7e366d8592fd) Thanks [@jshields-ca](https://github.com/jshields-ca)! - **Improved:** The default newsletter template now looks more like LatestArr — bigger, more readable text, warmer Bloom-tinted colors instead of generic gray, a restyled footer with small GitHub/Report-an-issue icons — and each newsletter can now pick which font it sends with (Ubuntu, Arial, Georgia, or Verdana).

  <details>
  <summary>Technical details</summary>

  Addresses production feedback after reviewing a real test send's raw .eml: font sizes felt too small for comfortable/accessible reading, the palette (`#0f172a`/`#64748b`/`#94a3b8`/`[#999999](https://github.com/jshields-ca/LatestArr/issues/999999)`) read as generic rather than Bloom, and the footer was two bare text links.

  - `apps/server/src/render/newsletter-template.ts`: bumped font sizes across the per-item card and header/footer (title 24→28px, item title 16→18px, subtitle 13→14px, overview 13→14px, meta lines 11-12→12-13px), replaced the generic slate palette with the app's own Bloom neutrals (`TEXT_COLOR`/`MUTED_COLOR`/`SUBTLE_COLOR`, derived from `--foreground`/`--muted-foreground`), added a soft tinted fill to the content-kind badge, and rebuilt the footer as a bordered row with small inline-SVG (data: URI) GitHub/report icons next to the existing links — `ACCENT_COLOR` itself was already exactly the app's `--primary`, unchanged.
  - Added a small **Font** picker (`apps/server/src/render/email-fonts.ts`'s `EMAIL_FONTS` catalog: Ubuntu, Arial, Georgia, Verdana — curated web-safe stacks, not arbitrary font upload, which email clients don't support reliably) as a new `newsletters.email_font` column (`packages/db/src/schema.ts`, migration `0003_grey_stardust.sql`, default `"ubuntu"`), validated server-side via a zod enum in `apps/server/src/http/routes/newsletters.ts`, and exposed in the web UI as `EmailFontPicker` next to the existing Template picker in the Newsletters page's Content panel — hidden once a custom template is picked, since a GrapesJS-authored template defines its own fonts.
  - Found along the way: MJML's `<mj-attributes>`/`<mj-all>` defaults aren't honored by the installed `mjml` version for `<mj-text>`'s `font-family` — worked around by setting `font-family` explicitly on every `<mj-text>` tag and in the raw per-item/footer markup instead of relying on template-wide defaults.
  - Scoped to the default template only — the GrapesJS "Media List" block (`apps/web/src/lib/grapesjs-blocks.ts`) that a custom template can use keeps its existing appearance; restyling it was out of scope for this pass.

  </details>

- [#173](https://github.com/jshields-ca/LatestArr/pull/173) [`28ff9e1`](https://github.com/jshields-ca/LatestArr/commit/28ff9e138aeec841c33aecc68539550e9ef77001) Thanks [@jshields-ca](https://github.com/jshields-ca)! - **New:** Newsletters can now include an intro note, a footer note, and up to 4 call-to-action buttons (e.g. a link to your Plex/Jellyfin app, a donation link, "browse the library") in the default template.

  <details>
  <summary>Technical details</summary>

  Addresses the feature request in [#163](https://github.com/jshields-ca/LatestArr/issues/163), folded in alongside the default-template visual refresh ([#162](https://github.com/jshields-ca/LatestArr/issues/162)).

  - Three new `newsletters` columns — `intro_text`, `footer_note` (both nullable text), `ctas` (nullable JSON `{label, url}[]`, migration `0004_busy_ares.sql`) — validated server-side via zod in `apps/server/src/http/routes/newsletters.ts` (`ctas` capped at 4, `url` must be a valid URL, `label` 1-40 chars).
  - `apps/server/src/render/newsletter-template.ts`: intro text renders as a line under the "Here's what's new" intro; CTAs render as a row of `<mj-button>` elements (native MJML, so Outlook VML fallbacks come for free) right below that; the footer note renders as its own line above the existing "Generated by LatestArr" credit. All three are also passed through generically to `renderMjmlTemplate` (`apps/server/src/render/mjml-template.ts`) so a custom GrapesJS-authored template could reference `{{introText}}`/`{{footerNote}}`/`{{#each ctas}}` directly, though only the default template does today.
  - Web UI: two new components on the Newsletters page's Content panel (`apps/web/src/pages/newsletters-page.tsx`) — `NewsletterTextField` (shared by Intro and Footer note, saves on blur only when the value actually changed) and `CtaButtonsField` (a row-editor list with an explicit "Save buttons" button, since a half-typed URL blurring mid-edit shouldn't silently commit). Both hidden once a custom template is picked, same as the existing Font picker.
  - Icon support per CTA (raised in the original request) was intentionally left out of this pass — email-safe icon rendering (inline SVG/data-URI, per the footer icons added in [#162](https://github.com/jshields-ca/LatestArr/issues/162)) adds real scope for a picker UI, and label+URL alone already covers the core use case.

  </details>

- [#169](https://github.com/jshields-ca/LatestArr/pull/169) [`da01590`](https://github.com/jshields-ca/LatestArr/commit/da015906952997d63dfa90a424882471f9554c06) Thanks [@jshields-ca](https://github.com/jshields-ca)! - **Fixed:** The Recipients table's Name column no longer reads as cramped against the left border.

  **New:** The Edit recipient dialog now lets you add or remove group membership — and create a brand-new group — without leaving the dialog.

  <details>
  <summary>Technical details</summary>
  - `apps/web/src/pages/recipients-page.tsx`: the Name `<td>` was missing the left padding its `<th>` had (`px-4` vs `pr-4`-only), so header text sat indented while row text sat flush against the border.
  - Added `GET /recipients/:id/groups` (`apps/server/src/http/routes/recipients.ts`) — the reverse of the existing `GET /recipient-groups/:id`'s `members`, so a recipient-centric UI doesn't need to fetch every group's member list to figure out which ones a given recipient is already in.
  - Added `RecipientGroupsField` to `EditRecipientDialog`, mirroring the Newsletters page's `LinkedGroups` pattern (add-via-dropdown, remove-via-chip) plus an inline "create a new group" shortcut that creates and adds in one action. Reuses the existing `POST/DELETE /recipient-groups/:id/members` endpoints — no new mutation endpoints needed.

  </details>

- [#149](https://github.com/jshields-ca/LatestArr/pull/149) [`7c67462`](https://github.com/jshields-ca/LatestArr/commit/7c674628a7b432739f379d6b5a2fb7dc72928ac5) Thanks [@jshields-ca](https://github.com/jshields-ca)! - **New:** A Logs page in the web UI shows recent server activity — failed sends, source sync errors, auth events, and anything else worth troubleshooting — without needing to `docker logs` the container.

  <details>
  <summary>Technical details</summary>

  The server's pino logger now writes to two destinations via `pino.multistream`: stdout (unchanged — still what `docker logs` shows) and a new in-memory ring buffer (`apps/server/src/log-buffer.ts`, capped at 500 entries), which drops Fastify's routine per-request "incoming request"/"request completed" pair so the buffer holds actual events instead of being drowned out by ordinary traffic. New `GET /logs` (`?level=warn|error|...` and `?limit=`) serves recent entries with a human-readable level label.

  The new Logs page polls this on load/refresh/filter-change, showing each entry's level (color-coded), timestamp, and message, with a "Details" toggle that expands the entry's full raw context (request info, error type/message/stack) for whichever ones carry it.

  Note for anyone extending `apps/server/src/app.ts`: pino's actual destination is its _second_ constructor argument — `pino(multistreamResult)` alone silently falls back to pino's own default stdout destination and never writes to any custom stream in the multistream array; it has to be `pino(options, multistreamResult)`. Confirmed via a minimal repro while building this — easy to get wrong and have it look like it's working (the primary stdout destination still logs normally) while the second destination silently receives nothing.

  </details>

- [#146](https://github.com/jshields-ca/LatestArr/pull/146) [`91e6ad5`](https://github.com/jshields-ca/LatestArr/commit/91e6ad55f87329fd0b4ce833b8dc170565e613b2) Thanks [@jshields-ca](https://github.com/jshields-ca)! - **New:** Bulk-import recipients by pasting a list of emails or uploading a CSV, instead of adding people one at a time.

  <details>
  <summary>Technical details</summary>

  New "Import" button on the Recipients page opens a dialog with a paste area (or an "Upload CSV" button that reads a file's text into the same field). `apps/web/src/lib/recipient-import.ts` parses the pasted/uploaded text tolerating the formats people actually paste: one bare email per line, `email,Name` or `Name,email` CSV-style pairs (either order), `Name <email>` mailto-style entries, and a flat comma/semicolon-separated address list copied straight from a mail client's To field — with a live "N recipients ready to import, M lines couldn't be parsed" preview and the unparseable lines shown before anything is submitted.

  New `POST /recipients/import` (`apps/server/src/http/routes/recipients.ts`) accepts the parsed rows and processes them one at a time rather than as a single multi-row insert, so one bad or duplicate row doesn't fail the whole batch — it returns which rows were `created` and which were `skipped` with a reason (invalid email, already exists, or duplicate within the same import), which the dialog displays after submitting.

  </details>

- [#148](https://github.com/jshields-ca/LatestArr/pull/148) [`832eebc`](https://github.com/jshields-ca/LatestArr/commit/832eebc286ee6a8116ced59e1ec58a32788f8108) Thanks [@jshields-ca](https://github.com/jshields-ca)! - **New:** Recent Sends history now shows exactly who a send went to and what it included, with a link to the actual rendered copy — not just aggregate counts.

  <details>
  <summary>Technical details</summary>

  `send_runs` gains two columns, set once rendering succeeds (independent of whether individual recipient deliveries later fail): `items_snapshot` (a lightweight `{title, kind}[]` JSON snapshot — the same set `item_count_included` has always counted, now also captured with titles) and `rendered_html` (the actual HTML that was sent, stored verbatim rather than re-rendered on demand, so it reflects exactly what a recipient received even if templates/sources changed since).

  Per-recipient detail already existed in `send_run_recipient_results` (populated by the send pipeline, but never exposed) — new `GET /newsletters/:id/send-runs/:runId/recipients` joins it with `recipients` for each row's email/displayName. New `GET /newsletters/:id/send-runs/:runId/html` serves the stored `rendered_html` directly as `text/html` (a link target, not a JSON-fetched value). The existing list endpoint (`GET /newsletters/:id/send-runs`) explicitly excludes `rendered_html` from each row — it can be tens to hundreds of KB and the list can return many runs at once.

  The newsletter History tab's send-run rows gain a "Details" toggle (only shown when there's something to show) that lazily fetches recipients and renders included-item badges, a per-recipient status list, and a "View a copy of this send" link to the raw HTML endpoint.

  </details>

### Patch Changes

- Updated dependencies [[`d2c7c33`](https://github.com/jshields-ca/LatestArr/commit/d2c7c33833d4ab6a2eb802e7270b51a9a83113be), [`59845f4`](https://github.com/jshields-ca/LatestArr/commit/59845f425654c5363990dbaaa4d06807bbac17c7), [`05eba36`](https://github.com/jshields-ca/LatestArr/commit/05eba36b8e3c431443a7e2b9179b7e366d8592fd), [`28ff9e1`](https://github.com/jshields-ca/LatestArr/commit/28ff9e138aeec841c33aecc68539550e9ef77001), [`1484a0c`](https://github.com/jshields-ca/LatestArr/commit/1484a0cd44987df71261be17bbb4429fe20d1e4a), [`832eebc`](https://github.com/jshields-ca/LatestArr/commit/832eebc286ee6a8116ced59e1ec58a32788f8108)]:
  - @latestarr/adapter-core@0.10.0
  - @latestarr/adapter-plex@0.10.0
  - @latestarr/adapter-tautulli@0.10.0
  - @latestarr/adapter-booklore-family@0.10.0
  - @latestarr/db@0.10.0
  - @latestarr/adapter-audiobookshelf@0.10.0
  - @latestarr/adapter-romm@0.10.0
  - @latestarr/crypto@0.10.0

## 0.9.0

### Minor Changes

- 0e4c89a: **New:** Newsletter items are now clickable — a movie, show, book, audiobook, or game in a sent newsletter links straight to that item on its source (Plex, Tautulli, Audiobookshelf, RomM, or a BookLore-family reader), instead of being plain unlinked text.

  <details>
  <summary>Technical details</summary>

  Two gaps combined to make nothing in a sent newsletter clickable before this: `sourceConnections` had only one URL column (`baseUrl`), used both for an adapter's own API calls and as the one place a link was ever rendered (the Media List block's `emptyFallback="link"` fallback) — which breaks for Tautulli (`baseUrl` is the Tautulli API host, not a Plex-watchable URL) and for a source whose `baseUrl` is a Tailscale/LAN address unreachable by an email recipient. And `NewItem.externalUrl` (`packages/adapters/core/src/source-adapter.ts`), though already threaded through the render pipeline (`RenderableItem.externalUrl` in `apps/server/src/render/mjml-template.ts`), was never actually set by any adapter.

  Adds an optional `publicUrl` column to `source_connections` (`packages/db/src/schema.ts`, migration `packages/db/drizzle/0001_nostalgic_ulik.sql`, generated with `drizzle-kit generate`) — the address a recipient can actually reach, falling back to `baseUrl` when unset so every existing source connection keeps behaving exactly as it does today. Threaded through `SourceConnectionConfig` (`packages/adapters/core/src/source-adapter.ts`) and the Sources API (`apps/server/src/http/routes/sources.ts`, validated as a URL when present, or an empty string to clear it).

  Every adapter now builds a real per-item deep link where the source's URL scheme supports it:
  - **Plex**: `{publicUrl}/web/index.html#!/server/{machineIdentifier}/details?key=%2Flibrary%2Fmetadata%2F{ratingKey}` — fetches the server's `machineIdentifier` from `/identity` (new `getServerIdentity` in `plex-client.ts`) once per fetch, falling back to a plain library link if that lookup fails. An unset `publicUrl` falls back to building the same link from `baseUrl`, matching today's behavior for a fully-public single-Plex setup.
  - **Tautulli**: the same Plex web deep-link format, built from Tautulli's own `get_server_id` API (proxying the underlying Plex server's `machineIdentifier`) and `rating_key` — shares `buildPlexWebDeepLink` with the Plex adapter (new export in `packages/adapters/core/src/url-utils.ts`). Unlike every other adapter here, an unset `publicUrl` means **no** `externalUrl` is set at all (not a `baseUrl` fallback) — Tautulli's own `baseUrl` is its API host, never a page a recipient should be sent to, so building a link from it would produce a plausible-looking link to a page that doesn't exist there; this exactly matches Tautulli-linked items' behavior before this release (no link) rather than introducing a new broken one. The `get_server_id` lookup itself is skipped entirely (not just its result discarded) when there's no `publicUrl` to build a link from, so a Tautulli connection with no `publicUrl` set makes no additional API calls at all.
  - **BookLore family** (BookLore/BookOrbit/Grimmory): reads an OPDS entry's own `rel="alternate"`/`rel="self"` link (new `getEntryPermalinkHref` in `booklore-client.ts`) and rebases it onto `publicUrl`'s origin (new `withOrigin` helper) instead of the internal host the feed itself was served from — but only when the permalink resolves to `baseUrl`'s own origin; a permalink that already points at a genuinely different, distinct host (some catalogs point `rel="alternate"` at a publisher/mirror page) is left untouched instead of being force-rebased into a broken URL. Falls back to the library root when an entry carries no usable permalink at all. An entry's OPDS `<link>` is untrusted content from the source server itself, so its scheme is validated (`isHttpUrl`, new export alongside `withOrigin`) before ever being used — a `javascript:`/`data:` href is treated as "no usable permalink" rather than reaching a sent email's `<a href>` (Handlebars' default `{{}}` escaping used to render `{{externalUrl}}` guards markup characters, not URL schemes, so nothing downstream would otherwise have caught this). An unset `publicUrl` falls back to `baseUrl`.
  - **Audiobookshelf**: `{publicUrl}/item/{itemId}`, falling back to `baseUrl` when unset.
  - **RomM**: `{publicUrl}/rom/{id}`, falling back to `baseUrl` when unset.

  The Sources API's `publicUrl` field is itself restricted to `http`/`https` (`apps/server/src/http/routes/sources.ts`), for the same reason: it flows straight into every adapter's link construction.

  The default (non-custom-template) newsletter layout (`apps/server/src/render/newsletter-template.ts`) now wraps an item's title and poster in `<a href="{{externalUrl}}">` when present, styled to inherit the surrounding text color with no underline so a linked title doesn't read differently from an unlinked one; falls back to plain text/image otherwise. The Media List block's `emptyFallback="link"` "browse the library" link (`apps/server/src/pipeline/run-newsletter.ts`'s `buildSourceLinksByContentType`, consumed by `mjml-template.ts`) now prefers `publicUrl` over `baseUrl` too.

  </details>

### Patch Changes

- 9dcab81: **Fixed:** Every item in a sent newsletter now shows a small badge naming what it is — "Movie", "TV Episode", "TV Season", "Game", "Book", or "Audiobook". Previously only Ebooks, Comics, Audiobooks and Podcasts (from BookLore-family and Audiobookshelf) got a badge; movies, TV episodes, TV seasons and games showed no badge at all.

  <details>
  <summary>Technical details</summary>

  The badge markup in both the default template (`apps/server/src/render/newsletter-template.ts`) and the GrapesJS-authored one (`apps/web/src/lib/grapesjs-blocks.ts`'s `CONTENT_LABEL_BADGE`) has always rendered `{{contentLabel}}`, an optional, adapter-set free-text field on `NewItem` — only BookLore-family and Audiobookshelf ever set it (to distinguish Ebook/Comic within "book" or Audiobook/Podcast within "audiobook"). The `kind` field itself (movie/tv_episode/tv_season/book/audiobook/game) was never mapped to a display label anywhere in the render path.

  Rather than duplicating a label map in both consumers, the fallback is resolved once, upstream of both: `apps/server/src/render/mjml-template.ts`'s `toRenderable()` (the single function both the default and custom/GrapesJS-authored templates' items pass through before either ever sees them) now resolves `contentLabel` via a new `KIND_LABELS` map when the adapter didn't set one, so `RenderableItem.contentLabel` is always populated. Both templates already just read `{{contentLabel}}`, so neither needed any change — `grapesjs-blocks.ts`'s badge markup works unmodified. An adapter-set `contentLabel` (Comic, Podcast, etc.) still takes priority over the kind fallback.

  </details>

- 9dcab81: **Improved:** The default newsletter layout now opens with a short line under the title ("Here's what's new in the last 7 days.", using your newsletter's own lookback setting) and its footer now links to LatestArr's GitHub repo and to where you can report an issue.

  <details>
  <summary>Technical details</summary>

  Both changes are in the default MJML template (`apps/server/src/render/newsletter-template.ts`), the layout a newsletter falls back to when no custom template is picked.

  Intro line: `NewsletterRenderContext` and `MjmlRenderContext` (`apps/server/src/render/mjml-template.ts`) both gained an optional `lookbackDays?: number`, threaded from `newsletter.lookbackDays` (`packages/db/src/schema.ts`) through `renderNewsletterContent` in `apps/server/src/pipeline/run-newsletter.ts`'s call to `renderDefaultNewsletterHtml`, and bound as `{{lookbackDays}}` in the Handlebars data `renderMjmlTemplate` passes to `Handlebars.compile`. Guarded by `{{#if lookbackDays}}` so the line is simply omitted for a caller that doesn't pass it (e.g. existing tests). A custom, GrapesJS-authored template has no built-in use for this today, but can reference `{{lookbackDays}}` directly since it's now part of the general render context.

  Footer links: two plain `<a>` tags added inside the existing footer `<mj-text>`, pointing at `https://github.com/jshields-ca/LatestArr` and `https://github.com/jshields-ca/LatestArr/issues`, styled inline to match the existing muted footer text (no external CSS, consistent with the rest of this template's email-safe conventions).

  </details>

- 9dcab81: **Fixed:** A newly added TV season now shows the show's name (e.g. "Breaking Bad") as its title, with the season itself (e.g. "Season 1") as the subtitle — previously it just showed "Season 1" with no indication of which show it belonged to, the same problem episodes had before an earlier fix.

  <details>
  <summary>Technical details</summary>

  Both `packages/adapters/plex/src/plex-adapter.ts` and `packages/adapters/tautulli/src/tautulli-adapter.ts` already had this fix for `tv_episode` items (promoting the show name from `grandparentTitle`/`grandparent_title` into the primary title, demoting the episode's own name to the subtitle via `buildEpisodeTitle`/`buildEpisodeSubtitle`), but had no equivalent for `tv_season` items.

  Added mirrored `buildSeasonTitle`/`buildSeasonSubtitle` helpers to both adapters. Plex's `PlexMetadataItem` already declared `parentTitle` (the direct-parent show name, one level up from a season — not `grandparentTitle`, which is two levels up and only populated for episodes) but it was never read; it's now used the same way `grandparentTitle` is for episodes. Tautulli's `TautulliRecentlyAddedItem` had no equivalent field, so a `parent_title?: string` field was added to it (mirroring the existing `grandparent_title`/`parent_media_index` fields already proxied through from the underlying Plex server).

  Both fixes fall back to the season's own bare title with no subtitle when the parent-title field is absent, matching the existing defensive pattern for episodes without a `grandparentTitle`/`grandparent_title`. Test cases covering both the happy path and the fallback were added to `plex-adapter.test.ts` and `tautulli-adapter.test.ts`.

  </details>

- @latestarr/adapter-audiobookshelf@0.9.0
  - @latestarr/adapter-booklore-family@0.9.0
  - @latestarr/adapter-core@0.9.0
  - @latestarr/adapter-plex@0.9.0
  - @latestarr/adapter-romm@0.9.0
  - @latestarr/adapter-tautulli@0.9.0
  - @latestarr/crypto@0.9.0
  - @latestarr/db@0.9.0

## 0.8.0

### Patch Changes

- @latestarr/adapter-audiobookshelf@0.8.0
  - @latestarr/adapter-booklore-family@0.8.0
  - @latestarr/adapter-core@0.8.0
  - @latestarr/adapter-plex@0.8.0
  - @latestarr/adapter-romm@0.8.0
  - @latestarr/adapter-tautulli@0.8.0
  - @latestarr/crypto@0.8.0
  - @latestarr/db@0.8.0

## 0.7.1

### Patch Changes

- e65d4c3: Bump croner (9 → 10), the scheduler library. Runtime dependency — this is the highest-risk bump in the deferred major-version pass, since a subtle regression here could silently stop newsletters from firing on schedule rather than failing loudly.

  Extra scrutiny beyond the usual test suite, since `apps/server/src/scheduler/engine.ts`'s missed-schedule catch-up logic (`nextScheduledRunAfter`) always constructs a real `Cron` directly — it isn't behind the tests' injectable `cronFactory` mock, so `apps/server/src/scheduler/engine.test.ts`'s catch-up tests already exercise real croner behavior at exact date boundaries, not a stub:

  - All 11 scheduler tests pass unchanged, including the three missed-schedule catch-up boundary cases.
  - Directly verified `nextRun(since)` is still strictly-after-exclusive of `since` (matching the code's own documented assumption) at the exact same boundary the tests use (`"0 9 * * 1"` around `2024-01-01T09:00:00Z`).
  - Directly verified the exact 3-arg `new Cron(pattern, options, callback)` constructor shape `defaultCronFactory` depends on, plus `.stop()`, still work unchanged.

  `pnpm turbo run lint typecheck build test` is fully green (40/40 tasks).

- 51311b4: Bump eslint (9 → 10) and @eslint/js (9 → 10) across every package, and jsdom (25 → 29.1.1) in apps/web's test environment. Dev-tooling only, no runtime dependency changes.

  The Dependabot PRs for eslint/@eslint/js (#97, #105) failed CI with a stale, out-of-sync pnpm-lock.yaml on their branch — reproduced locally with a freshly regenerated lockfile and confirmed all 40 lint/typecheck/build/test tasks pass cleanly; `eslint-plugin-jsx-a11y`'s declared peer range hasn't caught up to eslint 10 yet, but it lints without error in practice.

  jsdom's own Dependabot PR (#104) proposed 25 → 30, but jsdom 30 dropped Node 20 support entirely (`engines: "^22.22.2 || ^24.15.0 || >=26.0.0"`), which broke this repo's Node 20.x CI job with `TypeError: webidl.util.markAsUncloneable is not a function` — a real Node-runtime incompatibility, not a lockfile issue. Landing on 29.1.1 instead (the latest jsdom release that still supports Node 20.19+) gets most of the version currency without dropping Node 20 CI support, which is a bigger call than a routine dependency bump.

- 73a6d37: Bump vite (6 → 8, apps/web only), vitest (4 → 5, every package), and @vitejs/plugin-react (4 → 6, apps/web only). Dev-tooling only, no runtime dependency changes.

  Bumped all three together since they're an interlocking build/test toolchain — vitest 5 pins a vite 6+ peer, and @vitejs/plugin-react needs to track the vite major it's paired with. `pnpm turbo run lint typecheck build test` is fully green (40/40 tasks, 189 server tests, 225 web tests); no config changes needed in `apps/web/vite.config.ts` or any `vitest.config`.

- Updated dependencies [e4532fd]
- Updated dependencies [51311b4]
- Updated dependencies [73a6d37]
  - @latestarr/db@0.7.1
  - @latestarr/crypto@0.7.1
  - @latestarr/adapter-core@0.7.1
  - @latestarr/adapter-plex@0.7.1
  - @latestarr/adapter-tautulli@0.7.1
  - @latestarr/adapter-audiobookshelf@0.7.1
  - @latestarr/adapter-booklore-family@0.7.1
  - @latestarr/adapter-romm@0.7.1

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
  - @latestarr/adapter-plex@0.7.0
  - @latestarr/adapter-tautulli@0.7.0
  - @latestarr/adapter-audiobookshelf@0.7.0
  - @latestarr/adapter-booklore-family@0.7.0
  - @latestarr/adapter-romm@0.7.0
  - @latestarr/crypto@0.7.0
  - @latestarr/db@0.7.0

## 0.6.0

### Minor Changes

- 8b0936e: Fix the "default layout" (no custom template picked) newsletter render falling back to a stale, pre-poster hardcoded template with no images and no MJML compilation. It now renders through the same MJML pipeline as a custom GrapesJS template, so a default-layout send gets the same poster + metadata cards, responsive layout, and Outlook/MSO compatibility.

### Patch Changes

- ac67cff: Add regression test coverage in `renderMjmlTemplate` for a bug found while verifying the template editor's new preset blocks (apps/web): a `<table>` placed directly under `<mj-column>` (rather than wrapped in `<mj-raw>`) gets silently dropped by MJML's compiler under "soft" validation, with no thrown error. No production server behavior changes — the fix itself is in `apps/web`'s block library, which is what emits this markup.
- 170698b: Fix a real send-failure bug: a custom template saved from the builder before it's ever had an initial design loaded exports a bare MJML fragment (no `<mjml><mj-body>` root element). `renderMjmlTemplate` now wraps such a fragment before compiling instead of letting `mjml2html` reject it outright — previously this would fail the entire send rather than falling back to best-effort rendering, the same way a malformed template already does.
- 12df8b1: Newsletter admin fixes from design review and a real send-now test run: newsletter cards now show a human-readable schedule ("Weekly on Monday at 8:00 AM") instead of the raw cron string for schedules the Simple picker can express; the Add newsletter dialog defaults Timezone to the browser's own zone instead of always UTC, and pre-selects the SMTP profile when there's exactly one; the Add/Edit newsletter dialogs group their Schedule and Delivery fields into labeled sections instead of one flat list; a "Send now" that completes with nothing actually sent (no linked source or recipient group) is now visually distinguished from a real send in Send History and on the Dashboard; a genuine send failure (e.g. an unreachable source) now returns a specific, structured error instead of a bare "Internal Server Error", shown inline the moment the send fails; and Send History now refreshes automatically right after a "Send now" click resolves instead of requiring a page reload.
- @latestarr/adapter-audiobookshelf@0.6.0
  - @latestarr/adapter-booklore-family@0.6.0
  - @latestarr/adapter-core@0.6.0
  - @latestarr/adapter-plex@0.6.0
  - @latestarr/adapter-romm@0.6.0
  - @latestarr/adapter-tautulli@0.6.0
  - @latestarr/crypto@0.6.0
  - @latestarr/db@0.6.0

## 0.5.0

### Minor Changes

- d5673c5: Give the Media List builder block real poster/cover-art and metadata (runtime, page count, audiobook duration, platform, rating), expand its content-type picker to all six adapter media kinds (movies, TV episodes, TV seasons, books, audiobooks, games), and add real, non-drag Move up/down buttons to every component's toolbar in the template editor.

### Patch Changes

- @latestarr/adapter-audiobookshelf@0.5.0
  - @latestarr/adapter-booklore-family@0.5.0
  - @latestarr/adapter-core@0.5.0
  - @latestarr/adapter-plex@0.5.0
  - @latestarr/adapter-romm@0.5.0
  - @latestarr/adapter-tautulli@0.5.0
  - @latestarr/crypto@0.5.0
  - @latestarr/db@0.5.0

## 0.4.6

### Patch Changes

- d5a8c93: Add a way to edit your own display name and change your password from the admin UI — previously there was no way to do either without direct database access. A new "Edit profile" button next to the sidebar's user info opens a dialog for both; changing the password requires the current password, and accounts that sign in via SSO (no local password) get a clear error if they try.
- @latestarr/adapter-audiobookshelf@0.4.6
  - @latestarr/adapter-booklore-family@0.4.6
  - @latestarr/adapter-core@0.4.6
  - @latestarr/adapter-plex@0.4.6
  - @latestarr/adapter-romm@0.4.6
  - @latestarr/adapter-tautulli@0.4.6
  - @latestarr/crypto@0.4.6
  - @latestarr/db@0.4.6

## 0.4.5

### Patch Changes

- @latestarr/adapter-audiobookshelf@0.4.5
  - @latestarr/adapter-booklore-family@0.4.5
  - @latestarr/adapter-core@0.4.5
  - @latestarr/adapter-plex@0.4.5
  - @latestarr/adapter-romm@0.4.5
  - @latestarr/adapter-tautulli@0.4.5
  - @latestarr/crypto@0.4.5
  - @latestarr/db@0.4.5

## 0.4.4

### Patch Changes

- 1f54bab: Add the ability to edit an existing Recipient, SMTP Profile, or Source connection instead of having to delete and re-create it to fix a typo or rotate a credential. Recipients gain email editing (previously only display name and active/inactive were editable). Sources gain a `PATCH /api/sources/:id` endpoint (previously the only mutations were create/delete/test). Credential fields on Sources and the username/password on SMTP Profiles are never pre-filled (they're not returned decrypted) — leave them blank to keep the stored value, or fill in every credential field for that source kind to replace them all at once.
- @latestarr/adapter-audiobookshelf@0.4.4
  - @latestarr/adapter-booklore-family@0.4.4
  - @latestarr/adapter-core@0.4.4
  - @latestarr/adapter-plex@0.4.4
  - @latestarr/adapter-romm@0.4.4
  - @latestarr/adapter-tautulli@0.4.4
  - @latestarr/crypto@0.4.4
  - @latestarr/db@0.4.4

## 0.4.3

### Patch Changes

- c547058: Fix SMTP connections silently failing with an OpenSSL "wrong version number" error on providers like Dreamhost. The "Use TLS" toggle defaulted on regardless of port, which makes the mailer attempt implicit TLS (wrapping the socket in TLS immediately) — but port 587 (the form's own default) is a STARTTLS port, which expects a plain connection that upgrades to TLS after the initial handshake, not implicit TLS. Sending an implicit-TLS handshake to a STARTTLS-only port fails immediately. The toggle (relabeled "Use implicit TLS (port 465)") now defaults based on the port entered and only overrides that guess once changed manually, and the mailer now sets `requireTLS` when not using implicit TLS so a STARTTLS upgrade failure surfaces as a clear error instead of silently falling back to an unencrypted connection.

  Also fix the Docker container/project name inheriting whatever directory `docker-compose.yml` happens to live in (e.g. `test-latestarr-latestarr-1`) — `docker-compose.yml` now pins its own project and container name to `latestarr` regardless of the checkout's folder name.

- @latestarr/adapter-audiobookshelf@0.4.3
  - @latestarr/adapter-booklore-family@0.4.3
  - @latestarr/adapter-core@0.4.3
  - @latestarr/adapter-plex@0.4.3
  - @latestarr/adapter-romm@0.4.3
  - @latestarr/adapter-tautulli@0.4.3
  - @latestarr/crypto@0.4.3
  - @latestarr/db@0.4.3

## 0.4.2

### Patch Changes

- 80d7e1c: Fix login silently failing (redirects to the dashboard, then immediately shows "Not authenticated", every time, even right after refresh) when accessing the app directly over plain HTTP without a reverse proxy in front — again, exactly the documented default Getting Started flow. The session cookie's `Secure` flag was set based on `NODE_ENV === "production"`, but the Docker image always sets `NODE_ENV=production` regardless of whether TLS is actually in front of the app, so `Secure` was forced on unconditionally; browsers silently refuse to store a `Secure` cookie over a plain HTTP connection, so the cookie set by `/api/auth/login` was simply never kept. `Secure` is now based on the actual request protocol instead, which is `http` unless a reverse proxy is explicitly trusted via the new `TRUST_PROXY=true` env var and forwards `X-Forwarded-Proto: https` (documented in `docs/self-hosting.md`'s reverse-proxy section, which already described this as the intended mechanism).
- @latestarr/adapter-audiobookshelf@0.4.2
  - @latestarr/adapter-booklore-family@0.4.2
  - @latestarr/adapter-core@0.4.2
  - @latestarr/adapter-plex@0.4.2
  - @latestarr/adapter-romm@0.4.2
  - @latestarr/adapter-tautulli@0.4.2
  - @latestarr/crypto@0.4.2
  - @latestarr/db@0.4.2

## 0.4.1

### Patch Changes

- a052e46: Fix the admin UI failing to load entirely (blank page) when accessed directly over plain HTTP without a reverse proxy in front. `@fastify/helmet`'s Content-Security-Policy defaults silently include `upgrade-insecure-requests`, which tells the browser to rewrite every `http://` subresource request (the JS bundle, CSS, favicon) to `https://` before sending it — independent of any browser "HTTPS-Only Mode" setting, and unaffected by exceptions or private browsing. Since LatestArr has no TLS listener of its own (TLS is expected to come from a reverse proxy), those upgraded requests failed outright and the app never rendered. The directive is now explicitly removed from the CSP.
- @latestarr/adapter-audiobookshelf@0.4.1
  - @latestarr/adapter-booklore-family@0.4.1
  - @latestarr/adapter-core@0.4.1
  - @latestarr/adapter-plex@0.4.1
  - @latestarr/adapter-romm@0.4.1
  - @latestarr/adapter-tautulli@0.4.1
  - @latestarr/crypto@0.4.1
  - @latestarr/db@0.4.1

## 0.4.0

### Minor Changes

- 2037414: Catch up newsletters whose scheduled send was missed while the process was down. On boot, the scheduler now checks each enabled newsletter's last actual send (or creation time, if it's never sent) against its cron schedule, and runs it once if a scheduled fire was missed — previously a missed occurrence during downtime just silently never happened.
- 04b0293: Add security headers (`@fastify/helmet`, with a CSP tuned for the GrapesJS builder and Google Fonts), rate limiting (`@fastify/rate-limit`, generous global default plus a strict 10/minute cap on login and bootstrap), and CSRF protection via a same-origin check on every mutating request.
- a097e99: Add an unauthenticated `GET /api/version` endpoint, and show the running version plus links to the GitHub repo (view + star) and the author's site in the admin sidebar. Also make the docker-compose host port configurable via a `PORT` env var, for anyone whose default `3000` collides with another running service.
- a04bea7: Validate every request body with zod (sources, recipients, recipient groups, SMTP profiles, newsletters, templates, auth) instead of ad-hoc `if (!field)` checks. Malformed types (a string where a number is expected, an object where an array is expected) are now rejected with a 400 instead of reaching the database layer.

### Patch Changes

- b1b2130: Publish a container image to `ghcr.io/jshields-ca/latestarr` on every tagged release (`:latest` and `:vX.Y.Z`), so self-hosters can `docker compose pull` instead of always building from source. `docker-compose.yml` now references that image, falling back to building from `docker/Dockerfile` when no matching image exists locally.
- @latestarr/adapter-audiobookshelf@0.4.0
  - @latestarr/adapter-booklore-family@0.4.0
  - @latestarr/adapter-core@0.4.0
  - @latestarr/adapter-plex@0.4.0
  - @latestarr/adapter-romm@0.4.0
  - @latestarr/adapter-tautulli@0.4.0
  - @latestarr/crypto@0.4.0
  - @latestarr/db@0.4.0

## 0.3.0

### Patch Changes

- @latestarr/adapter-audiobookshelf@0.3.0
  - @latestarr/adapter-booklore-family@0.3.0
  - @latestarr/adapter-core@0.3.0
  - @latestarr/adapter-plex@0.3.0
  - @latestarr/adapter-romm@0.3.0
  - @latestarr/adapter-tautulli@0.3.0
  - @latestarr/crypto@0.3.0
  - @latestarr/db@0.3.0

## 0.2.0

### Minor Changes

- 6c9dbfa: Add an Audiobookshelf adapter (`@latestarr/adapter-audiobookshelf`) for connecting audiobook/podcast libraries — authenticates with a bearer token against Audiobookshelf's documented REST API, listing libraries and their recently-added items. Unlike Tautulli/Plex/BookLore, Audiobookshelf has no cross-library "recent items" endpoint, so when no specific libraries are selected the adapter discovers all libraries first and queries each one.
- 20b13fd: Add a BookLore-family adapter (`@latestarr/adapter-booklore-family`) covering BookLore and its compatible forks BookOrbit and Grimmory. These expose their library through OPDS (a standardized Atom-based catalog format, HTTP Basic Auth) rather than a stable internal REST API, so this adapter parses OPDS feeds directly. Since all three forks share the same OPDS surface, this ships as a single adapter factory rather than three near-duplicate implementations — `bookloreAdapter`, `bookOrbitAdapter`, and `grimmoryAdapter` differ only in their `kind` identifier.
- f253894: Add the admin WebUI's authentication flow: a first-run setup screen to create the initial admin account, a login page (local credentials, plus a "Continue with SSO" option when OIDC is configured), session-aware route protection that redirects unauthenticated visitors to sign in, and a logout control. Adds a small `GET /auth/providers` endpoint so the frontend can detect whether OIDC is enabled and whether the initial admin account has been created yet.
- a55c7cf: Add the drag-and-drop newsletter builder: a GrapesJS-based editor (`/templates/:id/edit`, code-split so its ~700kB isn't shipped to every page) with a curated MJML block set plus a custom block library — Header, Footer, and a dynamic Media List block. Media List is the one genuinely dynamic block: a user configures it entirely through three Traits (Content type, Sort, Count) with no HTML/CSS knowledge required, and it exports as a `{{#mediaList ...}}` Handlebars block helper that the server's render pipeline resolves against real item data at send time — including a "most watched" sort backed by the Tautulli `fetchPopularItems` capability added in an earlier release. The Template API now accepts `compiledMjml` on create/update so the builder's export can be persisted alongside the reusable `designJson` project data.
- 1194bec: Add an MJML render pipeline: newsletters linked to a template now render via that template's compiled MJML (substituting real item data through the same Handlebars data-binding layer as the built-in starter template, then compiling to safe, Outlook/Gmail-friendly HTML with `mjml`), falling back to the hardcoded starter template when no custom template is linked or it has no compiled MJML yet.
- ac35fc1: Add a direct Plex adapter (`@latestarr/adapter-plex`) as an alternative to Tautulli for users who don't run a separate Tautulli instance — connect straight to a Plex Media Server using its own token-based API (`X-Plex-Token`), listing libraries and recently-added movies/TV episodes/seasons the same way the Tautulli adapter does.
- 10830fa: Add a RomM adapter (`@latestarr/adapter-romm`) for connecting game ROM libraries — authenticates with a RomM Client API Token (bearer auth) against its documented REST API, listing platforms as libraries and recently-added ROMs. Unlike Audiobookshelf, RomM's rom-listing endpoint accepts a repeatable `platform_ids` filter directly, so a multi-library fetch is a single request rather than a per-library loop.
- 646d74b: Serve the built admin WebUI directly from apps/server in production, so the Docker image is usable end-to-end instead of API-only. Every backend route now lives under `/api` so it can never collide with a client-side route of the same name (e.g. `/sources` the admin page vs. `/sources` the endpoint) now that both are served from one origin.
- d1f0de8: The Sources admin screen no longer hardcodes "Tautulli" as the only connectable source type. It now fetches the list of registered adapter kinds from a new `GET /sources/kinds` endpoint and lets users pick any of them (Tautulli, Plex, BookLore, BookOrbit, Grimmory, Audiobookshelf, RomM), showing the right credential fields (API key, token, or OPDS username/password) for whichever kind is selected.
- f576990: Add the Template CRUD API (create/list/get/update/delete), persisting the drag-and-drop builder's design JSON — a prerequisite for the upcoming GrapesJS builder, which will save to this endpoint.
- 2b58d0c: Wire newsletters to templates: the Newsletters admin screen now has a Template picker (set at creation, or changed/unset on an existing newsletter) with a direct link into the GrapesJS builder for the linked template. The Newsletter CRUD API accepts `templateId` on create and update (including explicit `null` to unlink). This completes the newsletter builder feature end-to-end — a newsletter can now actually use a custom-designed template for its sends.

### Patch Changes

- bc683eb: Fix the release workflow's second crash: `changeset version` auto-formats every `CHANGELOG.md` it touches with the project's own Prettier config (`.prettierrc.cjs` exists at the repo root) by shelling out to `pnpm exec prettier`, but `prettier` was never actually installed as a dependency — only its config file existed. Added `prettier` as a root devDependency so that auto-format step, and the config file that's been sitting unused, actually works.
- a4c79b7: Fix the release workflow's first real run, which crashed immediately: `changesets/action` unconditionally reads each bumped package's own `CHANGELOG.md` to build the "Version Packages" PR description, but the previous PR disabled per-package changelog generation entirely (`"changelog": false`), so that file never existed and the action threw `ENOENT`. Reverted to Changesets' default per-package changelog generation — those files are internal bookkeeping the action needs, not something a self-hoster needs to read. `scripts/write-changelog.mjs` still writes the single consolidated root `CHANGELOG.md` entry the actual GitHub Release pulls its notes from; nothing about the human-facing changelog changes.
- 66c45b5: Fix a real bug in `.changeset/config.json`: every workspace package is `private: true` (this app isn't published to npm), and Changesets' default `privatePackages.version: false` silently skips versioning any private package — meaning every changeset merged since Phase 3 has bumped nothing, and `pnpm version-packages` has been a silent no-op the entire time despite reporting success. Fixed by setting `privatePackages.version: true`.

  Also adds the missing release automation: `.github/workflows/release.yml` opens/updates a "Version Packages" PR whenever changesets are pending on `main` (via `changesets/action`), and cuts a git tag + GitHub Release (with notes pulled from `CHANGELOG.md`) on the push that merges it — this app has no npm package to publish, so "release" means a tag and a GitHub Release, not `npm publish`. Changesets' own per-package changelog generation is disabled (`"changelog": false`) in favor of `scripts/write-changelog.mjs`, which writes one consolidated root `CHANGELOG.md` entry instead of scattering a `CHANGELOG.md` across every internal workspace package — this is a single self-hosted app, not a set of independently-consumed libraries.

- Updated dependencies [6c9dbfa]
- Updated dependencies [20b13fd]
- Updated dependencies [ac35fc1]
- Updated dependencies [10830fa]
- Updated dependencies [dc5a521]
  - @latestarr/adapter-audiobookshelf@0.2.0
  - @latestarr/adapter-booklore-family@0.2.0
  - @latestarr/adapter-plex@0.2.0
  - @latestarr/adapter-romm@0.2.0
  - @latestarr/adapter-core@0.2.0
  - @latestarr/adapter-tautulli@0.2.0
  - @latestarr/crypto@0.2.0
  - @latestarr/db@0.2.0
