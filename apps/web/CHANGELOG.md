# @latestarr/web

## 0.14.0

### Minor Changes

- [#569](https://github.com/jshields-ca/LatestArr/pull/569) [`c315d4c`](https://github.com/jshields-ca/LatestArr/commit/c315d4c146f6eb81af50196ba61884600b3ff8d6) - **Changed:** the Add newsletter dialog now picks the newsletter's sources and who it goes to ([#512](https://github.com/jshields-ca/LatestArr/issues/512)), so a new newsletter can be ready to send without a second trip into its settings.

  - **Sources** and **Send to** lists in the dialog. Every source and the first recipient group start ticked; untick any you don't want. If one can't be connected, the newsletter is still added and a message names what to connect from the newsletter.
  - The **Add newsletter** button stays in view while the rest of the dialog scrolls, so it's never below the fold on a phone.
  - **Lookback (days)** now reads **Include items added in the last [7] days**, in the dialog and in each newsletter's settings.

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

- [#571](https://github.com/jshields-ca/LatestArr/pull/571) [`bab8b0e`](https://github.com/jshields-ca/LatestArr/commit/bab8b0e508c048884f38e656079b01816cd7c1ff) - **Changed:** the dashboard leads with what's going out next and anything that needs you ([#512](https://github.com/jshields-ca/LatestArr/issues/512)).

  - **Coming up** lists each scheduled newsletter by its next send, who it goes to, and a **Preview** of what it would send now. A newsletter that can't send says why. Paused newsletters are left out, with a count.
  - **Needs attention** lists failed or partly sent last sends, sources that can't be read, and scheduled newsletters missing an email server, sources or recipients, each with a link to fix it. With nothing to fix it says so.
  - The setup checklist goes once the required steps are done. Optional steps still to do (failure alerts, a second admin) are listed under **Worth doing** at the foot of the page.

- [#567](https://github.com/jshields-ca/LatestArr/pull/567) [`12edc3a`](https://github.com/jshields-ca/LatestArr/commit/12edc3a342fe9448dcd65cd8146ea53fcd6ce00c) - **Changed:** the design editor is easier to find your way around ([#498](https://github.com/jshields-ca/LatestArr/issues/498)).

  - **A list of the email's parts,** in the order the email shows them: top edge, logo, title, intro, notice, sections, most watched, buttons, footer note. Colours, font and items are above it, and custom CSS below. Each row says what's set, and one part opens at a time with the preview beside it.
  - **A warning on the row** when something in it needs a look, such as text that's hard to read, or a button that has to be finished before you can save.
  - **One Colours part.** The four main colours come first, then the ones you've changed. The rest are folded away, each saying what it follows until you change it. A part with its own colours, such as Buttons, shows the same ones too.
  - **Section order and names are one list,** in Sections.
  - **A new colour picker.** Click a swatch for a saturation and brightness area, a hue slider, the design's own colours, your recent colours, and **Pick from screen** where the browser has an eyedropper (Chrome and Edge). It works by keyboard too. The hex box stays.
  - **Contrast beside every colour:** "Aa 5.8:1", marked when text in that colour would be hard to read (under 4.5:1).
  - **A formatting toolbar** on the intro, notice and footer note: bold, italic, link and list, with Ctrl+B, Ctrl+I and Ctrl+K. Alignment is a set of buttons on the same toolbar, and the Markdown hint is said once.
  - Smaller fixes: the date range example matches the sample preview; "Most items per section" says it takes 1 to 100.

  <details><summary>Technical details</summary>

  - New `components/design-parts.tsx` (the list and the open part). A design that's edited as code keeps its panels beside the code.
  - New `components/colour-field.tsx` (`ColourField`, `ContrastChip`), using the existing Radix popover. Recent colours are kept in `localStorage` (`latestarr.recentColours`, up to 8).
  - `lib/colour.ts` gains `hexToHsv` and `hsvToHex`.
  - No settings or API changes: saved designs are untouched.

  </details>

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

- [#572](https://github.com/jshields-ca/LatestArr/pull/572) [`c4fb07d`](https://github.com/jshields-ca/LatestArr/commit/c4fb07defb70c90d4cd3b1aaa4ab097d494ade32) - **Changed:** Recipients is split into **People** and **Groups** tabs ([#512](https://github.com/jshields-ca/LatestArr/issues/512)), so neither list pushes the other off the screen.

  - Each tab shows how many it holds. A link can open straight to groups with `/recipients?tab=groups`.
  - Someone's status now shows as a badge: **Inactive** and **Unsubscribed** stand out, and Active stays quiet. Pause or resume someone from **Edit** (the new **Active** switch) or with the bulk actions, instead of a switch on every row.
  - **What Inactive and Unsubscribed mean** opens a short explainer, in place of the paragraph that sat above the list.
  - **Delete** for people and groups moved into each row's **More** menu, beside **Edit**.

- [#568](https://github.com/jshields-ca/LatestArr/pull/568) [`82f6d47`](https://github.com/jshields-ca/LatestArr/commit/82f6d47bf87323f62e427cb2768d2417e626de7f) - **Changed:** every list keeps one or two actions in view and the rest under **More** ([#512](https://github.com/jshields-ca/LatestArr/issues/512)), and the Designs page shows each design as a card ([#498](https://github.com/jshields-ca/LatestArr/issues/498)).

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
  - Recipients keeps its own actions until the Recipients rework ([#512](https://github.com/jshields-ca/LatestArr/issues/512)).

  </details>

- [#570](https://github.com/jshields-ca/LatestArr/pull/570) [`3171313`](https://github.com/jshields-ca/LatestArr/commit/3171313633e51c1cbc1a510827af387e3f3ab079) - **Changed:** forms on a page now save from a bar that appears when you change something ([#512](https://github.com/jshields-ca/LatestArr/issues/512)), so it's always clear what still needs saving.

  - On a newsletter's Details, Settings, Your account and the backup schedule, a bar with **Unsaved changes**, **Discard** and **Save changes** appears once you change a field, and stays at the bottom of the screen while the form is in view. **Discard** puts every field back as last saved. Ctrl/Cmd+S still saves.
  - Switches and pickers beside a form, like a newsletter's Design, Sources and Recipient groups, still save as soon as you change them and say "Saved" beside them. Dialogs keep Save in their footer.
  - A newsletter's row now says "Last 7 days" instead of "7-day lookback".

- [#559](https://github.com/jshields-ca/LatestArr/pull/559) [`5f5cb05`](https://github.com/jshields-ca/LatestArr/commit/5f5cb056596c06784cfcd17cf391317a1c4f08c4) - **New:** **Show each item once across servers** ([#392](https://github.com/jshields-ca/LatestArr/issues/392)), for two servers over the same files, like Plex and Jellyfin or Emby. Turn it on under a newsletter's sources: a film, episode or audiobook both servers have is listed once, from the source listed first, when they give it the same IMDb, TMDB, TVDB or ISBN. It's off unless you turn it on, so nobody's newsletter changes on upgrade.

  <details><summary>Technical details</summary>

  - New `NewItem.outsideIds` (`imdb`, `tmdb`, `tvdb`, `isbn`, `asin`) and `NewItem.show` (the show's IDs with season and episode numbers), normalised by `outsideIdsFrom` in adapter-core: IMDb ids lowercased, ISBN-10 written as ISBN-13, anything that doesn't look like an ID dropped.
  - Plex asks for `includeGuids=1` on each library's recently added list. Jellyfin and Emby ask for the `ProviderIds` field. Audiobookshelf reads `isbn` and `asin` from a book's metadata.
  - With the setting on (`fetchRecentItems({ outsideIds: true })`), Plex and Jellyfin/Emby also look up the shows of new episodes and seasons, 50 to a request and at most 150 shows per read. A failed lookup only loses the show's IDs.
  - `mergeAcrossServers` runs after the same-server merge ([#391](https://github.com/jshields-ca/LatestArr/issues/391)). Items match when they're from different sources, of the same kind, and share any ID. An episode matches on its own IDs or on its show's IDs plus season and episode. A season row is left out when another source listed new episodes of it ([#466](https://github.com/jshields-ca/LatestArr/issues/466)). The kept copy gains details only the other had, as with Plex and Tautulli.
  - New `newsletters.show_once_across_servers` column (migration 0019, default off), set with `PATCH /api/newsletters/:id`.
  - Not yet covered: Tautulli and BookLore-family sources carry no outside IDs here, so their items are always listed. Most watched is not merged.

  </details>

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

- [#573](https://github.com/jshields-ca/LatestArr/pull/573) [`d539264`](https://github.com/jshields-ca/LatestArr/commit/d53926405ce7b7378275e5f4ff1aca9da649a382) - **Fixed:** small accessibility fixes from an automated check of every page and dialog, on desktop and phone, light and dark ([#512](https://github.com/jshields-ca/LatestArr/issues/512)).

  - When a setting is locked by LatestArr's environment, the note saying so is no longer faded, so it's readable. The switch and its label still are.
  - The **Settings** link on Email servers is underlined, so it doesn't rely on colour alone.
  - The GitHub and star buttons at the foot of the sidebar have more room between them, and the star's pop-up has a name for screen readers.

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

## 0.13.3

### Patch Changes

- [#538](https://github.com/jshields-ca/LatestArr/pull/538) [`b0e013b`](https://github.com/jshields-ca/LatestArr/commit/b0e013be855b9b6a9267275617293184b22d4386) - The "locked out" links on the sign-in and **Forgot password** pages now open [Locked out?](https://www.latestarr.app/docs/security/locked-out) on latestarr.app, like the app's other help links. Before, they opened `docs/self-hosting.md` on GitHub. The steps are the same.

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

- [#515](https://github.com/jshields-ca/LatestArr/pull/515) [`f768ea8`](https://github.com/jshields-ca/LatestArr/commit/f768ea8d6d6a19db1241e12be4b51d9e11de5ce7) - **Improved:** The browser tab icon now follows your browser's light or dark mode, like the logo in the app: the rose stamp on a light tab, the paper stamp on a dark one. If your browser was still showing the old rose tile from 0.12, it now picks up the current icon. ([#514](https://github.com/jshields-ca/LatestArr/issues/514))

  <details>
  <summary>Technical details</summary>

  - `favicon.svg` holds both small stamps and switches with a `prefers-color-scheme` media query. It's generated by `docs/assets/brand/generate.mjs`, which also writes it to `docs/assets/brand/favicon.svg`. The PNG fallback (`favicon-32.png`) is unchanged.
  - The web build adds a content hash to the icon and manifest links in `index.html` (`/favicon.svg?v=8d4d7ab8`). Browsers cache favicons by URL, so a changed icon now gets a new URL. The files themselves keep their names.

  </details>

- [#519](https://github.com/jshields-ca/LatestArr/pull/519) [`eb0bc3c`](https://github.com/jshields-ca/LatestArr/commit/eb0bc3c105656596cf43538b8e906b7b201567e9) - **Improved:** Jellyfin is confirmed working for movies and TV. Thanks to [chiefcastor](https://github.com/chiefcastor) for testing it ([Discussion #517](https://github.com/jshields-ca/LatestArr/discussions/517)). When you add a Jellyfin source, the note in the dialog now only asks for reports on books and audiobooks, which haven't been confirmed yet. Emby still needs testers.

- [#506](https://github.com/jshields-ca/LatestArr/pull/506) [`1941e12`](https://github.com/jshields-ca/LatestArr/commit/1941e1290d63b9a110ef5c36c205f875fd63c0ac) - **Improved:** The line above the list on **Recipients** that explains **Inactive** and **Unsubscribed** now links to the docs, which cover the difference in more detail.

  <details>
  <summary>Technical details</summary>

  - Links `https://www.latestarr.app/docs/recipients#active-inactive-and-unsubscribed`, opened in a new tab with `rel="noreferrer"`, like the other docs links in the app.

  </details>

- [#530](https://github.com/jshields-ca/LatestArr/pull/530) [`215200a`](https://github.com/jshields-ca/LatestArr/commit/215200af17e43d80989b809155c16ea335cad563) - **Improved:** Signing in now takes you to a page you can open. Signing out keeps the page you were on, so an editor or viewer signing in after an admin signed out of, say, **Users** used to land on "No access". They now go to the dashboard instead.

  <details>
  <summary>Technical details</summary>

  - `landingPath(from, role)` (`apps/web/src/lib/nav-items.ts`) checks the page the sign-in screen was sent from against `navItems`' `minRole`, and falls back to `/`. The login page uses it both after submitting and when already signed in; `login()` in the auth provider now returns the signed-in user.

  </details>

- [#524](https://github.com/jshields-ca/LatestArr/pull/524) [`1e836fd`](https://github.com/jshields-ca/LatestArr/commit/1e836fdc57aa15a6098a7b85f920475d7323f3a1) - **Improved:** Plex (direct), Grimmory and Audiobookshelf are confirmed working by users. Thanks to [crispybegs](https://github.com/crispybegs), who has run Plex, music included, across several releases ([#520](https://github.com/jshields-ca/LatestArr/issues/520)), and [stukinnear](https://github.com/stukinnear), who confirmed Plex, Grimmory and Audiobookshelf ([Discussion #262](https://github.com/jshields-ca/LatestArr/discussions/262)). Adding one of these sources no longer shows the "needs testers" note. BookLore, Emby, and Jellyfin's books and audiobooks still need testers.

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

## 0.13.0

### Minor Changes

- [#427](https://github.com/jshields-ca/LatestArr/pull/427) [`5c82454`](https://github.com/jshields-ca/LatestArr/commit/5c824545cd8cb2c8e32e5d577db496979a327b50) - **Improved:** A new look for the app: airmail colours on paper, with a navy sidebar.

  - **Light theme:** cream paper with near-white cards and navy text, in place of the pink tint. **Dark theme:** deep navy.
  - **A navy sidebar** in both themes, and in the phone menu.
  - **An airmail stripe** under the header on every page.
  - **Two colours with jobs:** rose marks the main action and where you are; blue is for links, information and keyboard focus. Green, amber and red are now only used for status.
  - **Easier to read:** field and button outlines are stronger, and red error text and the Sent badge have more contrast.

  <details>
  <summary>Technical details</summary>

  The "Envelope" direction from the UI review ([#332](https://github.com/jshields-ca/LatestArr/issues/332)). `index.css` has new values for every token in both themes; `--tertiary` is now airmail blue and `--ring` uses it, so focus can't be mistaken for a selected or primary item. `--input` clears 3:1 against cards, and each text pair clears 4.5:1. In the dark theme `--destructive` is a light red with dark text on it, the way `--primary` works there. New: `--sidebar*` tokens, a `.surface-navy` class that redefines the semantic tokens for anything placed on navy (the sidebar and the phone menu's sheet), and `.airmail-stripe`. The shell is full width, with the sidebar at the left edge and the page content and footer in a centred column beside it. The dashboard's tiles use one neutral icon chip, the Recent sends card is a plain card, and the `accent` badge is tinted blue; the violet, sky and amber decoration is gone. `theme-color` is the navy. The grouped sidebar, sign-in page and bundled fonts follow separately.

  </details>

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

- [#428](https://github.com/jshields-ca/LatestArr/pull/428) [`678ad6e`](https://github.com/jshields-ca/LatestArr/commit/678ad6eea5266f17c83abe31703fd40aba66187b) - **Improved:** A sidebar grouped by job, an account menu, and a clearer header.

  - **Grouped sidebar:** Dashboard, then **Send** (Newsletters, Designs, Recipients), **Connect** (Sources, Email servers) and **System** (Notifications, Users, Backups, Logs).
  - **"Email servers"** is the new name for the SMTP Profiles page. It works as before.
  - **Account menu:** your name in the header opens a menu with Edit profile and Sign out, in place of unlabelled icons.
  - **Tidier header and footer:** the version, Docs and GitHub links are at the foot of the sidebar, the page footer is one line, and the logo takes you to the dashboard.
  - **Browser tabs are named after the page,** like "Newsletters · LatestArr".
  - **Keyboard:** a "Skip to content" link is first on every page.

  <details>
  <summary>Technical details</summary>

  The C2 shell from the UI review ([#332](https://github.com/jshields-ca/LatestArr/issues/332)). `nav-items.ts` gains `navGroups` and a `group` per item; a group with nothing in it for a role isn't shown. `SidebarFoot` replaces the header's `ProjectInfoCard`, and `AccountMenu` (a popover) replaces the header's name, email and icon buttons; the phone menu keeps `UserSummary` at its foot. `EditProfileDialog` is now opened by its parent, since a dialog inside the menu's popover would close with it. `usePageTitle` (`lib/page-title.ts`) sets `document.title`, called by `PageHeader`, the design editor and the 404 page. The 404 page and the design editor gain an `h1`, `main` is focusable for the skip link, and the footer's maintainer link is underlined. Audit findings 7 and 16, and part of 10. The `/smtp` route, the API and the "SMTP profile" wording inside pages are unchanged.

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

- [#457](https://github.com/jshields-ca/LatestArr/pull/457) [`fafc0e7`](https://github.com/jshields-ca/LatestArr/commit/fafc0e760768ef33aac591e61428bcc2ef082512) - **Improved:** The Logs page shows which day each line is from. A date line sits over each day's lines (**Today**, **Yesterday**, then the weekday and date, like **Saturday, November 14**), and stays at the top of the panel while that day scrolls past. Each line keeps its short time, and hovering it still shows the full date and time.

  Also, the **ERROR** label on the Logs page is easier to read in the light theme.

  <details>
  <summary>Technical details</summary>

  Closes [#454](https://github.com/jshields-ca/LatestArr/issues/454). The page keeps the latest 500 lines since the server started, which can span days, and the date was only in a hover title, which phones can't show.

  - `formatDay()` and `isSameDay()` in `lib/dates.ts` follow the viewer's locale and count days by the calendar, so 23:30 yesterday is **Yesterday** at 00:30. A date in another year includes the year.
  - Date lines are worked out from the lines shown, so a level filter that leaves a day empty shows no line for it. Each is an `h2` with a `<time>`, so screen reader users can move from day to day.
  - The hover title now uses `formatExactDateTime()`, like the rest of the app.
  - **Fixed in passing:** the error and fatal labels used the theme's red, which is too dark on the log panel (dark in both themes) and failed axe's contrast check in the light theme. They now use a fixed lighter red, as the warn and info labels already do.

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

- [#429](https://github.com/jshields-ca/LatestArr/pull/429) [`5f73304`](https://github.com/jshields-ca/LatestArr/commit/5f73304a5ce1e89d3ef40c571637a86febb19135) - **Improved:** A new look for the sign-in page and the other signed-out pages.

  - The stamp sits above the name at a slight tilt, with a postmark showing today's date beside it, and the airmail stripe runs along the top of the card.
  - On the sign-in and setup pages, the stamp presses onto the page once as it opens. It doesn't repeat, and it's skipped if your system asks for reduced motion.
  - Setup, forgotten password, reset password and the temporary-password screen share the same card.
  - Each of these pages now has a proper heading and its own browser-tab name, for screen readers and keyboard users.

  <details>
  <summary>Technical details</summary>

  From the UI review ([#332](https://github.com/jshields-ca/LatestArr/issues/332)): the L3 postmark and L6 press. A new `AuthCard` (`components/auth-card.tsx`) holds what `login-page`, `setup-page`, `forgot-password-page`, `reset-password-page` and `change-password-screen` each repeated. It renders a `main`, an `h1` (visually hidden on sign-in and setup, where the description says it), and calls `usePageTitle`, which finishes audit finding 10 for these pages. `.stamp-tilt`, `.stamp-press` and `.postmark-in` are in `index.css`; they use `transform` so the keyframes and the resting tilt are one property, and `prefers-reduced-motion` switches the animations off. The postmark is `aria-hidden`.

  </details>

- [#424](https://github.com/jshields-ca/LatestArr/pull/424) [`232af02`](https://github.com/jshields-ca/LatestArr/commit/232af023dde655ea65f3e916025cff0fd7223927) - **Improved:** A clearer logo: the stamp no longer sits on a rose tile, so it fills its space and stays crisp in the header and the browser tab.

  - The stamp is white paper in the dark theme and rose in the light theme, and switches with the theme.
  - The browser tab icon is the rose stamp, drawn with fewer, larger perforations so it's clear at 16px.
  - The phone home-screen icon is the paper stamp on a navy tile.

  <details>
  <summary>Technical details</summary>

  First of the brand changes from the UI review ([#332](https://github.com/jshields-ca/LatestArr/issues/332)). `docs/assets/brand/generate.mjs` stays the single source: the stamp face is now 52×52 at (6, 4) on the 64 grid, with a second drawing of five perforations a side for sizes under 24px. It writes `mark.svg`, `mark-on-dark.svg`, `mark-small.svg`, `mark-small-on-dark.svg`, `mark-mono.svg`, `icon.svg` and `icon-maskable.svg`, the web app's favicon and icons, and `logo-geometry.ts`. `icon-dark.svg`, `icon-light.svg` and their PNGs are removed. `LogoMark` takes a `variant` (`auto`, `paper` or `rose`): `auto` draws both stamps and shows one by theme with `dark:` classes; name one where the background doesn't follow the theme. The manifest's `background_color` is the icon's navy, `#14213d`. The social preview images still show the old icon and follow with the colour changes.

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

- [#432](https://github.com/jshields-ca/LatestArr/pull/432) [`a3d9af6`](https://github.com/jshields-ca/LatestArr/commit/a3d9af6ca835302f6beca6284e559863afc6b7a8) - **Fixed:** Five small problems found in the interface review.

  - **Recipients on a phone:** the page no longer slides sideways. Import, From a source and Add recipient wrap under the heading, so Add recipient is back on screen.
  - **Dashboard:** the Sources tile says "All connected" only when every source has passed a test. Otherwise it says how many aren't tested yet, or how many need attention.
  - **Newsletters:** the switch beside each newsletter says **Scheduled** or **Paused**. It used to say "Enabled" even when it was off. Paused stops scheduled sends only; Send now still works.
  - **Dates** are written one way, like "Sun, Nov 8, 9:46 PM", with the exact time when you hover. Recent sends used to show seconds.
  - **Switches are larger,** so they're easier to tap.

  <details>
  <summary>Technical details</summary>

  Audit findings 1, 3, 5, 9 and 11 from the UI review ([#332](https://github.com/jshields-ca/LatestArr/issues/332)). The Recipients heading row and its button group use `flex-wrap` (the row was 543px wide at 390px). The dashboard counts `status === "unconfigured"` sources separately from errors. `Switch` is 44×24px (`h-6 w-11`), up from 36×20; the custom-cron toggle and the design editor's "More colours" summary are 24px tall. `lib/dates.ts` adds `formatDateTime` (no seconds; the year only when it isn't this one), `formatExactDateTime` and `formatDate`, in the viewer's locale; `DateTime` renders a `<time>` with the exact moment as its title. Send history, Backups and Users use them. Logs keep their own second-level timestamps. The newsletter switch isn't labelled "On" because the schedule's day field already is.

  </details>

- [#431](https://github.com/jshields-ca/LatestArr/pull/431) [`be40b9f`](https://github.com/jshields-ca/LatestArr/commit/be40b9fdacc042f5ec6bf1d031edc1ba2a768297) - **Improved:** LatestArr's fonts now ship inside the app, so opening it no longer fetches them from Google.

  - Nothing about your visit goes to a font host, and the app looks the same on a server with no internet access.
  - One exception: previewing an email design that uses the Ubuntu font still loads that font from Google, as the email itself does for the people who receive it. Choose Arial, Georgia or Verdana for a design that loads nothing.

  <details>
  <summary>Technical details</summary>

  Audit finding 2 from the UI review ([#332](https://github.com/jshields-ca/LatestArr/issues/332)). `@fontsource-variable/plus-jakarta-sans`, `/newsreader` (its `opsz.css`) and `/jetbrains-mono` 5.3.0 (OFL-1.1) are imported in `main.tsx`, and `index.html` no longer links `fonts.googleapis.com`. `--font-brand` pins `"opsz" 72` through `--font-brand--font-variation-settings`, the display cut the Google link used to request. The Content-Security-Policy still allows `fonts.googleapis.com` and `fonts.gstatic.com`, because the design editor's preview is a `srcdoc` iframe that inherits the page's policy and MJML loads Ubuntu from there; the comment in `app.ts` now says so. Checked in the built app: no requests to another site on the dashboard, Email servers, Logs and Newsletters pages, and all three families load from the app.

  </details>

- [#482](https://github.com/jshields-ca/LatestArr/pull/482) [`121e754`](https://github.com/jshields-ca/LatestArr/commit/121e75475d699753b208ee961d193af176e472b3) - **Fixed:** A design's logo is no longer downloaded from the server's own network. An editor could set a logo's address to something on your home network, such as a camera's snapshot, and a test send would email them the image. Logos from the internet work as before; for an image on your own network, upload it.

  <details>
  <summary>Technical details</summary>

  From GitHub code scanning (CodeQL).

  - **Alert 30, logo URLs:** `fetchLogoImage` now downloads through `fetchPublic` (`pipeline/public-fetch.ts`). It refuses private, loopback, link-local (including cloud metadata), CGNAT/Tailscale, multicast and reserved addresses, and IPv6 unique-local, link-local and IPv4-mapped forms of those. The check is on the address actually connected to, through the request's DNS lookup, so a name resolving to a private address is refused. A private address written as an IP is refused before connecting, and each of up to three redirects is checked again. A refused logo is linked instead, as any logo that can't be embedded already was. Linked logos and uploads are unchanged.
  - **Alert 28, template code injection:** code designs are Handlebars templates editors write. Prototype access is now pinned off (`allowProtoPropertiesByDefault` and `allowProtoMethodsByDefault: false`, Handlebars' defaults since 4.6), with tests that fail if it's turned on.
  - **Alert 27, slow regular expression:** the code-design check blanks `{{…}}` in one `indexOf` pass instead of a lazy regex, with the same output (checked against the regex on 2,000 random strings).

  </details>

- [#435](https://github.com/jshields-ca/LatestArr/pull/435) [`0028e5f`](https://github.com/jshields-ca/LatestArr/commit/0028e5f542a0695f0549c3ca85c916fc93064ace) - **Improved:** Deleting anything now asks the same way, in a dialog that names it and says what goes with it.

  - The dialog asks "Delete Home Plex?", says what else changes ("Newsletters that use it will stop including its items."), and its button says what it does: **Delete source**, not "Confirm".
  - It's the same for newsletters, designs, recipients, groups, sources, email servers, users and backups. Before, the row's buttons were swapped for "Delete? Confirm / Cancel", in three slightly different versions.
  - Keyboard users are put back where they were when any confirmation closes. Focus used to jump to the top of the page.

  <details>
  <summary>Technical details</summary>

  Audit finding 6 from the UI review ([#332](https://github.com/jshields-ca/LatestArr/issues/332)). `ConfirmDeleteButton` (`components/list-row.tsx`) now calls `confirmAction()` and takes `noun` and an optional `consequence`; the inline prompt is gone, along with the hand-rolled copies and their `confirmingDelete` state on the Sources, Newsletters and Email servers pages. The dialog is an `alertdialog` with Cancel focused first. `ConfirmHost` records the focused element when a question is asked and restores it in `onCloseAutoFocus`, falling back to `#main-content` when that element is gone or disabled (the row just deleted); this also fixes focus after the unsaved-changes and unlink-SSO confirmations. Each consequence was checked against the schema's cascades.

  </details>

- [#437](https://github.com/jshields-ca/LatestArr/pull/437) [`6c8504b`](https://github.com/jshields-ca/LatestArr/commit/6c8504bd37480fb9283e8095e54c1edc8ba70203) - **Improved:** The design editor works on a phone: a switch at the top shows either the options or the preview.

  - Before, the preview sat below every option, a long scroll away. Now **Options** and **Preview** are one tap apart, and the switch stays at the top as you scroll.
  - Each view keeps its place. Check the preview, switch back, and you're at the option you were editing.
  - On a wider screen, where both fit side by side, nothing changes, except that the preview's controls no longer slide under the header when you scroll.

  <details>
  <summary>Technical details</summary>

  Audit finding 12 from the UI review ([#332](https://github.com/jshields-ca/LatestArr/issues/332)). `NarrowViewSwitch` in `design-editor-page.tsx` is shown below `lg` (1024px), so it covers tablets held upright too; it's a pair of `aria-pressed` buttons, labelled "Code" in place of "Options" for a code design. The column not chosen is `hidden lg:flex`, and each view's `window.scrollY` is kept in a ref and restored on switching. The preview keeps updating while hidden. The preview column's sticky offset is now `calc(3.5rem + 3px + 1rem)`, below the app header and its stripe; `top-4` had put its "Preview with" row underneath the header once the page scrolled.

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

- [#430](https://github.com/jshields-ca/LatestArr/pull/430) [`6572d09`](https://github.com/jshields-ca/LatestArr/commit/6572d092c4e7a035ed86619822d0387d7d5aa641) - **Improved:** Pages with nothing to list yet show a greyed stamp, a heading and what to do next, in place of a plain text card.

  This covers Newsletters, Recipients and its groups, Sources and Email servers.

  <details>
  <summary>Technical details</summary>

  From the UI review ([#332](https://github.com/jshields-ca/LatestArr/issues/332)), logo extra L7. A new `EmptyState` (`components/ui/empty-state.tsx`) replaces the five copies of a `Card` holding only a title and description. `LogoMark` gains a `muted` variant, drawn in the muted text colour so it greys with either theme; it's `aria-hidden` here, since it's decoration. The headings and their wording are unchanged.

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

- [#484](https://github.com/jshields-ca/LatestArr/pull/484) [`3b91fa8`](https://github.com/jshields-ca/LatestArr/commit/3b91fa8908bc05b162b5c865b416720a793236a5) - **Fixed:** A newsletter included every library on a source, including ones your recipients can't see: a 4K copy of a movie appeared twice, with a link that didn't work for them, and titles from a library you keep to yourself were emailed to everyone. Each source linked to a newsletter now has **Libraries: Change**, where you choose **All libraries** or **Only these**. With **Only these**, a library added later stays out until you tick it. The choice also applies to **Most watched**, and a Plex server and the Tautulli reading it keep to the same libraries. ([#483](https://github.com/jshields-ca/LatestArr/issues/483))

  <details>
  <summary>Technical details</summary>

  - **API:** `PATCH /api/newsletters/:id/sources/:sourceId` now takes `libraryFilter` (an array of library ids, or `null` for all) alongside `mediaTypeFilter`; each is optional, but one is required. Ids must be letters, digits, `-` and `_` (they go into source URLs), at least one is needed, and a BookLore-family source, whose OPDS feed can't read only some libraries, refuses a choice. `POST /api/newsletters/:id/sources` validates `libraryFilter` the same way. Sources now report `libraryChoice`. The Plex and Audiobookshelf clients also URL-encode library ids.
  - **Shared servers:** for sources reporting the same server id (Plex and its Tautulli), each reads only libraries every one of them allows (`pipeline/library-choice.ts`). If a Plex or Tautulli source can't say which server it reads while another has libraries chosen, it's skipped for that send, with a warning on the Logs page, rather than read in full.
  - **Most watched:** Tautulli's `get_home_stats` rows are kept only when their `section_id` is a chosen library; a row without one is dropped while a choice is set. The all-time fallback pool uses the same choice.
  - **Library lists:** Plex and Tautulli list only movie, show and music libraries, the ones a newsletter reads; photo libraries are left out.
  - An existing empty choice, which linking used to accept, still means all libraries.

  </details>

- [#440](https://github.com/jshields-ca/LatestArr/pull/440) [`66f422a`](https://github.com/jshields-ca/LatestArr/commit/66f422aba062d53c86bfb3d9b695dcc5199d364d) - **Improved:** While a page loads, it shows grey bars in the shape of what's coming, in place of a spinner and a line of text.

  - **Less jumping:** the placeholder takes up the room the content will, so the page moves less when it arrives. The Dashboard keeps its title and layout from the start.
  - **No flash on a fast connection:** the bars wait a fifth of a second before showing, so a page that loads straight away never shows them.
  - **Where:** the Dashboard, Newsletters, Designs, Recipients, Sources, Email servers, Notifications, Users, Backups, Logs, the design editor and a newsletter's send history. Short waits inside buttons and dialogs keep their spinner.

  <details>
  <summary>Technical details</summary>

  Audit finding 17 from the UI review ([#332](https://github.com/jshields-ca/LatestArr/issues/332)), the last of its 17. `components/ui/skeleton.tsx` has `Skeleton` (one bar), `LoadingPlaceholder` (a `role="status"` wrapper whose label is read to screen readers while the bars are `aria-hidden`), and the shapes `ListSkeleton`, `TableSkeleton`, `CardsSkeleton` and `LinesSkeleton`. The bars pulse with `motion-safe:animate-pulse`, so they hold still under `prefers-reduced-motion`. `.placeholder-in` in `index.css` delays and fades the placeholder in; under reduced motion it keeps the delay and drops the fade. `docs/ui-guidelines.md` says when to use a placeholder and when a spinner.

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

- [#445](https://github.com/jshields-ca/LatestArr/pull/445) [`0ba23ac`](https://github.com/jshields-ca/LatestArr/commit/0ba23ac29ea45a51844a0b3b7c7106d56ca8313e) - **Improved:** A design's own buttons can be moved up and down, rather than deleted and added again in the order wanted.

  <details>
  <summary>Technical details</summary>

  Closes [#401](https://github.com/jshields-ca/LatestArr/issues/401). Up and down arrows on each row of **Your buttons** (`CtaRows` in `design-editor-page.tsx`), shown when there are two or more. Each is named after the button ("Move Requests up"), and focus follows the button to its new place, or to its other arrow once it reaches the top or bottom. The **Where to watch** buttons follow the order of a newsletter's sources and aren't changed here.

  </details>

- [#486](https://github.com/jshields-ca/LatestArr/pull/486) [`25d6e76`](https://github.com/jshields-ca/LatestArr/commit/25d6e76cb45addfd6ebe4bdeda8072096789aa04) - **Fixed:** The Backups page's restore commands assumed your container is called latestarr, and their copy buttons said "Couldn't copy" when LatestArr was opened at a plain http:// address. A **Container name** field now fills your container's name into every command, and copying works over http too. The restore command's own instructions no longer name a container. ([#485](https://github.com/jshields-ca/LatestArr/issues/485))

  <details>
  <summary>Technical details</summary>

  - **Container name:** typed on the Backups page and kept in the browser's local storage. Only Docker's name characters (`[a-zA-Z0-9][a-zA-Z0-9_.-]*`) are used, so a pasted name can't add anything else to a command someone copies and runs; anything else shows a hint and the commands keep `latestarr`.
  - **Copy:** browsers offer `navigator.clipboard` only in a secure context (https or localhost). `lib/clipboard.ts` falls back to copying from a hidden text field with `document.execCommand("copy")`.
  - **CLI:** `restore` now says `docker restart <container name>` and `docker exec -it <container name> node dist/cli.js restore --cancel`.

  </details>

- [#436](https://github.com/jshields-ca/LatestArr/pull/436) [`945892e`](https://github.com/jshields-ca/LatestArr/commit/945892ee0f1f8e4be34808b601cb224e8001b0d0) - **Improved:** Smaller consistency and accessibility fixes in Newsletters, the design editor and Logs.

  - **Newsletters:** the Content panel of an open newsletter now says "Changes here save as you make them", since the form beside it waits for Save changes.
  - **Design editor:** "More colours" opens with the same arrow as the other sections, and a section's summary shows only while it's closed.
  - **Logs:** each line is easier to tap, its time is easier to read, and screen readers and voice control hear the line itself in place of "Show details".
  - **Screen readers:** the newsletter editor's Schedule, Delivery and Content sections are announced by name.

  <details>
  <summary>Technical details</summary>

  Audit findings 4, 14 and the rest of 10 from the UI review ([#332](https://github.com/jshields-ca/LatestArr/issues/332)). The newsletter editor's three panels are `role="group"` labelled by their `SubsectionHeading`. In the design editor the section summary is `group-open:invisible`, and "More colours" uses a `ChevronRight` that turns in place of the native marker. A log row's button drops its `aria-label` (a `label-content-name-mismatch`), keeps `aria-expanded`, and carries the row's padding so the target is 24px; the time is `zinc-400` (4.12:1 before). `docs/ui-guidelines.md` is new, linked from CONTRIBUTING.md, and records the patterns this review settled.

  On finding 4: the audit said the Content panel saved with no sign that it had. That was wrong. It already confirmed each change with "Saved" or a toast, as the saving rule from [#295](https://github.com/jshields-ca/LatestArr/issues/295) asks; what was missing was saying so up front.

  </details>

- [#463](https://github.com/jshields-ca/LatestArr/pull/463) [`c6e5943`](https://github.com/jshields-ca/LatestArr/commit/c6e59433d2f3f0085740a68d8226dae3a16f8f93) - **Improved:** When you add a source that still needs testers, the note says where to report: open an issue if something doesn't work, or say so in Discussions if it does.

  <details>
  <summary>Technical details</summary>

  The two "help test" issues ([#196](https://github.com/jshields-ca/LatestArr/issues/196), [#244](https://github.com/jshields-ca/LatestArr/issues/244)) are being closed, so the add-source dialog links to the bug report form and GitHub Discussions instead. The README's sources table and tip say the same. A source's config now has `needsTesters` instead of a `testersIssue` URL.

  </details>

- [#478](https://github.com/jshields-ca/LatestArr/pull/478) [`a2a30b2`](https://github.com/jshields-ca/LatestArr/commit/a2a30b2f76f85e92eec572b34146931a2642fb7b) - **Improved:** Small fixes from a last pass over every page before 0.13.0.

  - **A page's main button stays top right** on a wide screen, even when its description is long (as on Designs).
  - **Icon-only buttons show what they do** when you hover over them, like Edit on sources, email servers, recipients and groups.
  - **Screen readers and voice control:** the account button's name includes your role, the account and **From a source** menus have names, and the "No access" page has its own heading and tab title.
  - **Importing users,** a Plex account with no name is listed as "Unnamed user" with its number, instead of a blank row.

  <details>
  <summary>Technical details</summary>

  Findings 1–4, 6 and 7 of [#473](https://github.com/jshields-ca/LatestArr/issues/473) (axe: `label-content-name-mismatch`, `aria-dialog-name`, `page-has-heading-one`, `label`). `PageHeader`'s text block is `flex-1 basis-72`. "Back to Dashboard" is "Back to dashboard" on the no-access and not-found pages. The **File format** disclosure in Import recipients responds across its whole band.

  </details>

- [#481](https://github.com/jshields-ca/LatestArr/pull/481) [`f9955a6`](https://github.com/jshields-ca/LatestArr/commit/f9955a6167a82d940bd8d10bdc45ba7adb0caf80) - **Improved:** Importing users from Plex, Tautulli and other sources lets you choose the group, and a few things look the same everywhere.

  - **The group is your choice.** Pick **Don't add to a group**, one of your groups, or **New group…** (named after the source to start with, as before). Typing the name of a group you already have adds them to it, whatever its capitals, instead of making a second one.
  - **Dialogs on a phone** end in a full-width main button, whether you're adding something or saving changes.
  - **Edit and Delete stay together** on Sources and Email servers, so Delete is never left on a line of its own on a phone.
  - **On Recipients,** Add group is outlined, so Add recipient is the page's one main button.

  <details>
  <summary>Technical details</summary>

  Closes [#472](https://github.com/jshields-ca/LatestArr/issues/472); findings 8–10 of [#473](https://github.com/jshields-ca/LatestArr/issues/473). `SaveActions` with `align="end"` (dialogs only) stacks `flex-col-reverse` below `sm`, like `DialogFooter`. The import dialog's group is a `Select` of `none`, `group:<id>` or `new`; group names match ignoring case and surrounding spaces, as the file import's do.

  </details>

## 0.12.8

### Patch Changes

- [#419](https://github.com/jshields-ca/LatestArr/pull/419) [`11a1c28`](https://github.com/jshields-ca/LatestArr/commit/11a1c283eb755a424a3a8eed3e61aac6cc5af78d) - **Improved:** Updated nine dependencies, including Nodemailer and the web server's file serving and cookie libraries.

  <details>
  <summary>Technical details</summary>

  From [#419](https://github.com/jshields-ca/LatestArr/issues/419): nodemailer 10.1.7 → 10.2.1, @fastify/static 10.1.6 → 10.1.8 (serves files with `#` or `?` in their names), @fastify/cookie 11.1.3 → 11.1.5, react-router-dom 7.18.5, lucide-react 1.62.0, vite 8.3.5, read-excel-file 9.3.13, typescript-eslint 8.72.1 and @types/mjml 5.4.2. No code changes. The From-header test (`from-header.test.ts`) still passes on the new Nodemailer.

  </details>

## 0.12.7

### Patch Changes

- [#406](https://github.com/jshields-ca/LatestArr/pull/406) [`6ebd324`](https://github.com/jshields-ca/LatestArr/commit/6ebd32425f5a92fc07dcc4d00b782f1bca0d6081) - **Fixed:** The design editor makes clear which buttons each colour and style changes.

  - **Where to watch** says its buttons have their own style, outlined at first, and that the Browse link follows it. The **Style** under **Your buttons** only changes buttons you add.
  - **Button text** says "Not used: every button is outlined" when it has no effect, because an outlined button uses Button colour for its text and border.
  - The colour note ends with the fix most people want: set the Where to watch Style to **Filled**.

  Nothing about how emails look has changed.

  <details>
  <summary>Technical details</summary>

  `AccentColours` takes an `unused` map shown in place of a colour's value. Button text counts as used when your buttons are filled, or the Where to watch style is filled (it also styles the Browse link). Fixes [#394](https://github.com/jshields-ca/LatestArr/issues/394).

  </details>

- [#404](https://github.com/jshields-ca/LatestArr/pull/404) [`1919984`](https://github.com/jshields-ca/LatestArr/commit/19199842cce3752a32a7ef406fff1d5741680add) - **Fixed:** Two hints in the app now say the right thing.

  - **Public URL for Plex and Tautulli** suggests `https://app.plex.tv` first. It works for anyone you share your server with, and needs no domain of your own. It used to say to use your Plex server's address.
  - **A dark design** now says Light and Dark previews look the same, because email apps in dark mode leave a dark design as it is. It used to say to switch the preview to Dark to check it, as if something should change.

  <details>
  <summary>Technical details</summary>

  `PublicUrlHint` (`sources-page.tsx`) has Plex and Tautulli wording. The design editor's dark-mode note uses a new `isDarkBackground` in `lib/colour.ts`, the same weighting as the server's `isDarkDesign`. Fixes [#396](https://github.com/jshields-ca/LatestArr/issues/396) and [#397](https://github.com/jshields-ca/LatestArr/issues/397).

  </details>

- [#407](https://github.com/jshields-ca/LatestArr/pull/407) [`b1aeb72`](https://github.com/jshields-ca/LatestArr/commit/b1aeb72cc7111c5572531c6ebd85b83ace1ea26f) - **Fixed:** You can type a hex colour like `181818` in the design editor.

  Each colour now has a box under its name for the hex value, as well as the swatch. Some systems' colour pickers, including Windows', have no hex field, so there was no way to enter an exact colour. Six digits, with or without the `#`, apply as you type. A short form like `[#181](https://github.com/jshields-ca/LatestArr/issues/181)` applies when you leave the box. Anything that isn't a colour is marked and ignored.

  <details>
  <summary>Technical details</summary>

  `ColourField` gets a text input alongside `<input type="color">`, using `parseHexColour` from `lib/colour.ts`. The server still validates every colour with `hexColor` in the design schema. Fixes [#395](https://github.com/jshields-ca/LatestArr/issues/395).

  </details>

- [#409](https://github.com/jshields-ca/LatestArr/pull/409) [`e925d76`](https://github.com/jshields-ca/LatestArr/commit/e925d76d34da1905bb2c34825674322ebcdf078d) - **Fixed:** You can import a source's users from the Recipients page, and they're listed by name.

  - **From a source** next to **Import** on the Recipients page lists your connected sources that can share their users (Plex, Tautulli, Jellyfin, Emby, Audiobookshelf and RomM). With none connected, it points to the Sources page. Before, this was only on each source's row on the Sources page, which was easy to miss after the setup checklist sent you to Recipients.
  - The list of users is sorted by name instead of the order the source gives.
  - For Tautulli, a person's Plex username is used when Tautulli's display name is just their email, so the list and the imported recipients show names, not emails.

  <details>
  <summary>Technical details</summary>

  `ImportSourceUsersDialog` moves to `components/import-source-users-dialog.tsx`. It loads the groups itself when it opens, so the Sources page no longer loads them. `ImportFromSourceButton` filters `listSources()` by `KINDS_WITH_USER_IMPORT` and refreshes the page's lists after an import. The Tautulli adapter's `listUsers` picks the first of `friendly_name` and `username` that isn't an email. Fixes [#398](https://github.com/jshields-ca/LatestArr/issues/398).

  </details>

## 0.12.6

### Patch Changes

- [#382](https://github.com/jshields-ca/LatestArr/pull/382) [`4465456`](https://github.com/jshields-ca/LatestArr/commit/446545651d97817c076aa80f5d12c6783e2f68cc) - **Fixed:** A design switched to code can go back to its options, with **Back to options** in the design editor.

  Before, **Edit as code** was one-way. The design returns to the options it had when it switched, keeping its intro, footer note and buttons; changes made to the code are dropped, and a confirmation says so first. A design that started as code, from the old template builder, gets the default options.

  <details>
  <summary>Technical details</summary>

  Adds `POST /api/templates/:id/convert-to-options` (editor role, listed in `security.test.ts`), which sets `mode: "design"` and clears `compiledMjml`. A design keeps its `settings` while in code mode, so nothing else needs restoring. Reported in [#381](https://github.com/jshields-ca/LatestArr/issues/381).

  </details>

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

## 0.12.3

No changes in this release.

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

- [#350](https://github.com/jshields-ca/LatestArr/pull/350) [`1dd566c`](https://github.com/jshields-ca/LatestArr/commit/1dd566cea1d239638e57fcb609771bdf1646fd1b) - **Fixed:** For a Tautulli source, the **Public URL** hint now says to use your Plex server's address, and that without one, items have no links.

  It said item links fall back to the Base URL, which is true for every other source but not Tautulli: Tautulli's address isn't a page recipients can use, so LatestArr makes no links from it.

  <details>
  <summary>Technical details</summary>

  `PublicUrlHint` in `pages/sources-page.tsx` takes the source kind, matching `buildExternalUrl` in `tautulli-adapter.ts`, which returns no link without `publicUrl` and builds a Plex Web link from it.

  </details>

## 0.12.1

### Patch Changes

- [#348](https://github.com/jshields-ca/LatestArr/pull/348) [`457d60f`](https://github.com/jshields-ca/LatestArr/commit/457d60fa33316e202b75a1b90ac60850ad284070) Thanks [@jshields-ca](https://github.com/jshields-ca)! - **Improved:** The Backups page's help links open the Backups guide on latestarr.app.

  **Restoring a backup** and the note about where backups are saved now link to the friendly guide instead of the repository's technical reference.

  <details>
  <summary>Technical details</summary>

  `RESTORE_DOCS_URL` and `BACKUP_PATH_DOCS_URL` in `pages/backups-page.tsx` point to `latestarr.app/docs/backups#restoring-a-backup` and `#where-theyre-saved`. The `README.txt` inside each backup still links to `docs/self-hosting.md#restoring-a-backup`, which ships with the code.

  </details>

- [#342](https://github.com/jshields-ca/LatestArr/pull/342) [`448f3a7`](https://github.com/jshields-ca/LatestArr/commit/448f3a7d9e81d5d447da23857b87562ffc23a011) Thanks [@jshields-ca](https://github.com/jshields-ca)! - **Fixed:** The Notifications page's cards now span the page like every other page's.

  They were narrower than the rest on a desktop. The fields inside them keep a comfortable width, as on the Backups page.

  <details>
  <summary>Technical details</summary>

  The `max-w-2xl` cap moves from the form to each card's `CardContent`.

  </details>

- [#343](https://github.com/jshields-ca/LatestArr/pull/343) [`b8fd221`](https://github.com/jshields-ca/LatestArr/commit/b8fd2214fa807d4b950e794780ab66406a46315d) Thanks [@jshields-ca](https://github.com/jshields-ca)! - **Improved:** Clearer **Base URL** and **Public URL** fields when adding or editing a source.

  Each field now has its own short explanation. The **Base URL** is where LatestArr connects, so a local address is fine. The **Public URL** is where recipients go when they click. Before, one hint under Public URL tried to explain both, and called the Base URL "the address above".

  <details>
  <summary>Technical details</summary>

  `BaseUrlHint` and `PublicUrlHint` in `pages/sources-page.tsx`, shared by the Add and Edit source dialogs, each linked to its input with `aria-describedby`.

  </details>

- [#339](https://github.com/jshields-ca/LatestArr/pull/339) [`ba14876`](https://github.com/jshields-ca/LatestArr/commit/ba148767d4b7f4e2b9dab24c346d190a8955454b) Thanks [@jshields-ca](https://github.com/jshields-ca)! - **Fixed:** Each person's result in a send's details reads as a word (**Sent**, **Failed**, **Bounced** or **Unsubscribed**), like the send's own status, instead of `sent` or `failed`.

  <details>
  <summary>Technical details</summary>
  - **`components/send-run-history.tsx`:** a `RECIPIENT_STATUS_LABEL` map for `SendRunRecipientResult["status"]`, alongside the run labels in `lib/send-run.ts` from [#336](https://github.com/jshields-ca/LatestArr/issues/336).

  </details>

## 0.12.0

### Minor Changes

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

- [#336](https://github.com/jshields-ca/LatestArr/pull/336) [`6a74e6f`](https://github.com/jshields-ca/LatestArr/commit/6a74e6fe23624f807e203b8e79b8f8829fe96342) Thanks [@jshields-ca](https://github.com/jshields-ca)! - **Improved:** A clearer Backups page.

  - **Status at a glance:** one card shows the last backup, the next one, where they're saved, and how many there are with their total size. A note in that card warns when they're on the same disk as the database, with a link to how to fix it.
  - **Always in agreement:** the last backup comes from the backups actually in the folder. After changing `BACKUP_PATH`, it no longer names a backup the list doesn't show.
  - **Backups first:** Saved backups comes next, newest first, with Download and Delete in each row.
  - **Settings summed up:** Schedule and retention says what's set in its header, like "Daily at 3:00 AM (UTC), keeps the latest 7.". Its form no longer stretches across the page.
  - **Restoring in three steps:** check, restore, and restart, each with a copy button, already filled in with your newest backup's name. The `ENCRYPTION_KEY` reminder sits with them.

  <details>
  <summary>Technical details</summary>
  - From release testing in [#281](https://github.com/jshields-ca/LatestArr/issues/281).
  - **`pages/backups-page.tsx`:** the status card is a definition list, and "Last backup" uses the newest file unless a later run failed. Backups list inside a card. The settings form is `max-w-xl`, with retention in its own group. `RestoreCard` has a `Command` component for copying with `navigator.clipboard`.
  - Tests cover the summary, the folder-based status, and copying a command.

  </details>

- [#308](https://github.com/jshields-ca/LatestArr/pull/308) [`43bec4e`](https://github.com/jshields-ca/LatestArr/commit/43bec4ed5f2fa93e83a7759bccf3a9a67e1f7ac1) Thanks [@jshields-ca](https://github.com/jshields-ca)! - **Improved:** BookOrbit's new logo now shows on the Sources page.

  <details>
  <summary>Technical details</summary>
  - Closes [#296](https://github.com/jshields-ca/LatestArr/issues/296).
  - `assets/logos/bookorbit.svg` is replaced by `bookorbit.webp` (243×243, 16 KB), BookOrbit's new logo from selfh.st/icons. Upstream removed the SVG on 2026-10-05 and now publishes this logo only as PNG and WebP.
  - `NOTICE.md` has been updated: the file, its source path, and the project link (`bookorbit.app`).
  - The name stays "BookOrbit", one word, as the project writes it. The sample-preview button added in this release says "Read on BookOrbit".

  </details>

- [#303](https://github.com/jshields-ca/LatestArr/pull/303) [`4bc955b`](https://github.com/jshields-ca/LatestArr/commit/4bc955ba05cabcc3a4a6073cfd11095db817ad51) Thanks [@jshields-ca](https://github.com/jshields-ca)! - **Fixed:** In the design editor, changing **Background** seemed to change the text colour, and changing **Text** the background. The preview was following your browser's dark mode, and a design's dark version uses Text as the background and Background as the text. Previews now have a **Light / Dark** switch, start in Light, and remember your choice. A note under the colour pickers explains how dark mode is worked out. The newsletter preview has the same switch.

  <details>
  <summary>Technical details</summary>
  - Fixes [#285](https://github.com/jshields-ca/LatestArr/issues/285).
  - An `srcdoc` iframe's `prefers-color-scheme` follows the viewer's browser, so a viewer in dark mode saw `darkPaletteFor()`'s output.
  - New `withPreviewScheme()` (`lib/email-preview.ts`) rewrites the email's `prefers-color-scheme` queries to always-true or never-true, according to the chosen scheme. This also works for code-mode templates with their own dark-mode CSS.
  - New `EmailPreviewFrame` and `PreviewSchemeToggle` (`components/email-preview-frame.tsx`), used by the design editor and the newsletter preview dialog.
  - The choice is kept in `localStorage` (`latestarr:email-preview-scheme`); it falls back to Light when storage is blocked.
  - The sent email is unchanged.

  </details>

- [#305](https://github.com/jshields-ca/LatestArr/pull/305) [`342d273`](https://github.com/jshields-ca/LatestArr/commit/342d273bd18996e1ab4814cbc696a040174b9c73) Thanks [@jshields-ca](https://github.com/jshields-ca)! - **Fixed:** Line breaks in a design's **Intro** and **Footer note** now show in the preview and in sent emails. Before, every line ran together into one paragraph. A blank line leaves a gap between paragraphs.

  <details>
  <summary>Technical details</summary>
  - Fixes [#289](https://github.com/jshields-ca/LatestArr/issues/289).
  - New `textWithLineBreaks()` in `render/mjml-template.ts` escapes each line and joins them with `<br>`. One or more blank lines become a single `<br><br>`.
  - `{{introText}}` and `{{footerNote}}` are now bound as a Handlebars `SafeString`, so code-mode designs get the line breaks too. The text is still escaped, so HTML typed into either box shows as text.
  - The plain-text version keeps the breaks, since `<br>` converts to a newline.

  </details>

- [#310](https://github.com/jshields-ca/LatestArr/pull/310) [`35ca3f2`](https://github.com/jshields-ca/LatestArr/commit/35ca3f20bfd6e037b4ba211deb8735ac545500aa) Thanks [@jshields-ca](https://github.com/jshields-ca)! - **Improved:** Adding people to a group on the Recipients page is quicker. The dropdown is now a search box. Type part of a name or email to narrow the list (capitals and accents don't matter), then click a person or press Enter to add them. The box stays open, so you can add several people in a row. The list is sorted by name, with numbers first, instead of the order people were added, and inactive people are marked. The recipient list and the edit panel's group list use the same sorting.

  <details>
  <summary>Technical details</summary>
  - Closes [#287](https://github.com/jshields-ca/LatestArr/issues/287).
  - New `components/ui/combobox.tsx`, an accessible ARIA combobox built on the existing Radix Popover. Focus stays in the text box, the active option is tracked with `aria-activedescendant`, and Arrow keys, Home, End, Enter and Escape work. Up to 50 matches show, with a "type to narrow" note beyond that.
  - New `lib/text.ts`:
    - `compareText`: `Intl.Collator` with numeric sorting and base sensitivity;
    - `foldForSearch` and `matchesSearch`: NFD folding, ignoring case and accents.
  - The recipient table's name and email sort and its search use these too.

  </details>

- [#304](https://github.com/jshields-ca/LatestArr/pull/304) [`05de27a`](https://github.com/jshields-ca/LatestArr/commit/05de27a3c7a3f1ec107c77117468b6763f50a9b4) Thanks [@jshields-ca](https://github.com/jshields-ca)! - **Fixed:** On the Recipients page, group changes made in a recipient's edit panel now show straight away in the Groups section below. That covers adding them to a group, removing them, and creating a new group. Before, an open group didn't show the new member, and a group created in the panel wasn't listed until you refreshed the page.

  <details>
  <summary>Technical details</summary>
  - Fixes [#286](https://github.com/jshields-ca/LatestArr/issues/286).
  - The page now loads groups once and shares them. A `GroupSyncContext` lets the edit panel report a new group (added to the list) and membership changes (which bump a version that open groups reload their members on).
  - Members reloads keep the current list showing and ignore stale responses.

  </details>

- [#336](https://github.com/jshields-ca/LatestArr/pull/336) [`6a74e6f`](https://github.com/jshields-ca/LatestArr/commit/6a74e6fe23624f807e203b8e79b8f8829fe96342) Thanks [@jshields-ca](https://github.com/jshields-ca)! - **Fixed:** Send statuses read as words, and the design editor fits a phone.

  - **Readable statuses:** Recent sends and History said `success`, `failed`, or `partial_failure`. They now say **Sent**, **Failed**, or **Partly sent**, which is amber rather than red, since most of it went out. **Waiting** and **Sending** cover sends that haven't finished.
  - **Design name on phones:** the design editor squeezed the name box to a couple of letters at phone width. It now has its own row, with **Edit as code** and **Save** below it.

  <details>
  <summary>Technical details</summary>
  - **`lib/send-run.ts`:** a `STATUS_LABEL` map, and `partial_failure` uses the `warning` badge variant.
  - **`design-editor-page.tsx`:** the name field gets `min-w-[12rem]`, so the header wraps instead of shrinking it.
  - Found while taking screenshots for latestarr.app.

  </details>

- [#326](https://github.com/jshields-ca/LatestArr/pull/326) [`1692832`](https://github.com/jshields-ca/LatestArr/commit/1692832422177cb20fdcbc9dfe6a8bdc5ca41d29) Thanks [@jshields-ca](https://github.com/jshields-ca)! - **New:** A quiet **Sponsor** link in the web app's footer, and a line under **Star on GitHub** in the star popover, both linking to GitHub Sponsors. They're plain links: no banners, pop-ups or reminders, and nothing in the newsletters people receive.

  <details>
  <summary>Technical details</summary>
  - Closes [#266](https://github.com/jshields-ca/LatestArr/issues/266).
  - The footer gains `Sponsor` (heart icon) after Discussions, in the same tertiary style as the other links. The star popover gains a muted secondary link under its button.
  - Both point to https://github.com/sponsors/jshields-ca and open in a new tab. App-shell tests check both.

  </details>

- [#333](https://github.com/jshields-ca/LatestArr/pull/333) [`2b7f073`](https://github.com/jshields-ca/LatestArr/commit/2b7f07390b563dbcff3136441a7a707f2db8246c) Thanks [@jshields-ca](https://github.com/jshields-ca)! - **Improved:** Confirmations in LatestArr's own style, and a clearer import summary.

  - **Confirmations in the app's own style:** discarding unsaved changes, **Undo last import**, **Edit as code**, and **Unlink SSO** now ask in a LatestArr dialog instead of the browser's plain prompt. Each button says what it does, like **Discard** or **Undo import**.
  - **Clearer import summary:** after an import you see the counts (Added, Updated, Group memberships, Groups created, Skipped) and a separate note about **Undo last import**.
  - **Tidier More colours:** the design editor's extra colours are one per row, so long names like "Label background" no longer wrap.

  <details>
  <summary>Technical details</summary>
  - From release testing in [#281](https://github.com/jshields-ca/LatestArr/issues/281).
  - **`components/confirm-dialog.tsx`:** `confirmAction(options)` returns a promise, and one `<ConfirmHost />` is mounted in `App`. Both work like toasts, through a module-level store. With no host mounted, a confirm stays unanswered, which counts as Cancel.
  - **`lib/unsaved-changes.ts`:** `confirmDiscard()` is now async, `askToDiscard()` is new, and `guardClose` closes once the user discards. Sidebar links prevent navigation, ask, then navigate.
  - **`EditRecipientDialog`:** keeps `{ memberIds, newGroups }` against the saved ids, and on Save it updates the details, creates groups, and adds then removes memberships. After a partial failure it reloads their groups.
  - **CONTRIBUTING.md "Saving":** everything in a form waits for its Save, and confirmations use `confirmAction`, never `window.confirm`.

  </details>

- [#335](https://github.com/jshields-ca/LatestArr/pull/335) [`4557331`](https://github.com/jshields-ca/LatestArr/commit/4557331bc8bc73f89079455f494cdb9da239a36a) Thanks [@jshields-ca](https://github.com/jshields-ca)! - **Improved:** Viewers get a fully read-only view, and everyone can see their role.

  - **Read-only means read-only:** on newsletters and designs, every control is disabled for viewers, dropdowns included, and they're never asked about unsaved changes.
  - **Your role:** editors and viewers see a small **Editor** or **Viewer** badge beside their name in the header.

  <details>
  <summary>Technical details</summary>
  - From release testing in [#281](https://github.com/jshields-ca/LatestArr/issues/281).
  - **`components/ui/select.tsx`:** Radix's Select opens on pointerdown, which a disabled `<fieldset>` doesn't stop. The wrapper now controls `open`, and refuses to open while the trigger matches `:disabled`, which covers a disabled fieldset as well as its own `disabled` prop. There's a new `select.test.tsx`.
  - **`useUnsavedChanges`:** registered only when the user can edit, in the newsletter details form and the design editor. The design editor's Back button doesn't ask a viewer.
  - **`UserSummary`:** a neutral `Badge` with the role, titled "You have viewer access".

  </details>

## 0.11.2

### Patch Changes

- [#270](https://github.com/jshields-ca/LatestArr/pull/270) [`ddf02b5`](https://github.com/jshields-ca/LatestArr/commit/ddf02b5f2a11116dec964a185e29ca0128a9c70b) Thanks [@jshields-ca](https://github.com/jshields-ca)! - **Improved:** LatestArr has a new icon: a postage stamp with an L, lifted off a rose tile. It replaces the envelope and sparkle in the app, the browser tab, and the social previews, and comes in light and dark versions. The app now also has icons for adding it to your phone's or computer's home screen.

  <details>
  <summary>Technical details</summary>
  - Chosen in [#269](https://github.com/jshields-ca/LatestArr/issues/269), after four exploration rounds (kept on the `design/icon-exploration` branch).
  - `docs/assets/brand/generate.mjs` is the single source for the icon:
    - the brand SVGs (tile, dark, light, maskable, marks, one colour) and PNGs;
    - `apps/web/public` (`favicon.svg`, `favicon-32.png`, `apple-touch-icon.png`, `icon-192.png`, `icon-512.png`, `icon-maskable-512.png`);
    - `apps/web/src/components/logo-geometry.ts`, which the in-app `LogoMark` draws from, using per-instance mask IDs.
  - `index.html` adds the PNG favicon, the Apple touch icon, and a `manifest.webmanifest`. The browser theme colour moves to `#c31d4c`.
  - The social images are rendered from `docs/assets/brand/social-preview.html`: `docs/assets/social-preview.png` (1280×640, GitHub and README) and `docs/assets/brand/og-image.png` (1200×630, the website).
  - Usage notes are in `docs/assets/brand/brand.md`.

  </details>

## 0.11.1

### Patch Changes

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

## 0.11.0

### Minor Changes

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

- [#214](https://github.com/jshields-ca/LatestArr/pull/214) [`08172d5`](https://github.com/jshields-ca/LatestArr/commit/08172d5c7cd24f7d7e1181bcab5191e0bf8156dd) Thanks [@jshields-ca](https://github.com/jshields-ca)! - **Improved:** Import users works for every source that has users, including Plex, Jellyfin, and Emby. Those servers don't share email addresses, so the import list now has an email field next to anyone without one; fill it in and that person is imported too. Audiobookshelf and RomM sources can now import their users as well, with the emails those servers already have. For Emby, a user linked to Emby Connect with an email address is filled in for you.

  <details>
  <summary>Technical details</summary>

  Closes [#213](https://github.com/jshields-ca/LatestArr/issues/213).

  - Import users dialog: users without an email get an "Email for {name}" field. A complete address selects them, and clearing it deselects them. Import sends typed addresses alongside the source's own.
  - Audiobookshelf `listUsers`: `GET /api/users` (needs an admin token); active users only, with `email` when set.
  - RomM `listUsers`: `GET /api/users` (needs the client API token's `users.read` scope, which the error message now names on a 401 or 403); enabled users only, with `email` when set.
  - Jellyfin/Emby `listUsers` skips disabled accounts. Emby uses `ConnectUserName` as the email when it is one (untested on a real server; see [#196](https://github.com/jshields-ca/LatestArr/issues/196)).
  - Import users now appears for Plex, Tautulli, Jellyfin, Emby, Audiobookshelf, and RomM. The BookLore family has no user API over OPDS.

  </details>

- [#211](https://github.com/jshields-ca/LatestArr/pull/211) [`e367342`](https://github.com/jshields-ca/LatestArr/commit/e367342bb3c1d3bc3c1c5232a71bfc5c7e15bb5e) Thanks [@jshields-ca](https://github.com/jshields-ca)! - **New:** Jellyfin and Emby sources, for movies, TV episodes, books, and audiobooks. Add one with an API key. Newsletters show each item's poster, details, and a link that opens it in your server's web app, and you can import the server's users as recipients. **These need testers:** they're built from the published API docs but haven't been tried on a real server yet. If you run Jellyfin or Emby, please [tell us how it went](https://github.com/jshields-ca/LatestArr/issues/196).

  <details>
  <summary>Technical details</summary>

  Part of [#196](https://github.com/jshields-ca/LatestArr/issues/196) (the issue stays open until both are confirmed on real servers).

  - New `@latestarr/adapter-jellyfin` package: one client over the API Jellyfin and Emby share (`/System/Info`, `/Library/MediaFolders`, `/Users`, `/Items`, `/Items/{id}/Images/Primary`), with two thin adapters, `jellyfin` and `emby`. They differ only in how the key is sent (Jellyfin: `Authorization: MediaBrowser Token="…"`; Emby: `X-Emby-Token`) and in the web app's item link format. The key is never put in a URL.
  - Recent items are sorted by date added (neither server filters on it), requested once per chosen library, and cut at the lookback window. Episodes are titled by series with an `SxxExx - episode` subtitle and use the series poster. Books and audiobooks show their author; audiobooks show their length.
  - Web: both appear in Add source with an API-key hint and a "needs testers" note linking to [#196](https://github.com/jshields-ca/LatestArr/issues/196), and support Import users. README marks both "🧪 Needs testers" with a call for testers.

  </details>

- [#236](https://github.com/jshields-ca/LatestArr/pull/236) [`cde219a`](https://github.com/jshields-ca/LatestArr/commit/cde219ace076f4eb093be22f5891dfb292ab547e) Thanks [@jshields-ca](https://github.com/jshields-ca)! - **Improved:** Sources now show each service's own logo, including Jellyfin and Emby, and the Source type list is alphabetical. The setup checklist also suggests failure alerts and a second admin, both optional.

  <details>
  <summary>Technical details</summary>
  - Bundled `jellyfin.svg` and `emby.svg` from selfh.st/icons (CC BY 4.0), credited in `assets/logos/NOTICE.md`. ([#231](https://github.com/jshields-ca/LatestArr/issues/231))
  - Source types are sorted by display name; the Add source dialog defaults to the first. ([#231](https://github.com/jshields-ca/LatestArr/issues/231))
  - A source row's leading icon is the service logo, with the category icon kept as a fallback (`hasSourceLogo`); the type badge is now plain text. ([#232](https://github.com/jshields-ca/LatestArr/issues/232))
  - The dashboard checklist adds optional **Get failure alerts** (done when an email or webhook alert is enabled for failures) and **Add another admin** (done with more than one user). Screen readers now hear "Done" on completed steps. ([#233](https://github.com/jshields-ca/LatestArr/issues/233))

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

- [#192](https://github.com/jshields-ca/LatestArr/pull/192) [`02ace28`](https://github.com/jshields-ca/LatestArr/commit/02ace2820a9fbaf0fc3b4d8004dabec445b5b133) Thanks [@jshields-ca](https://github.com/jshields-ca)! - **Improved:** The web UI works better on phones. The Recipients table shows each email under the name instead of cutting it off, dialogs fit the screen and scroll when they're long, buttons no longer squash together, small icons are easier to tap, and iPhones no longer zoom in when you tap a text field.

  <details>
  <summary>Technical details</summary>

  Closes [#187](https://github.com/jshields-ca/LatestArr/issues/187). Measured every page at 375px wide (horizontal overflow, element widths, tap targets under 24px) before and after.

  - `components/ui/button.tsx`: `size="icon"` buttons get `shrink-0`; they were being squeezed to 23px wide in crowded rows.
  - `components/list-row.tsx`: the actions cluster wraps below `sm` instead of shrinking its children (Sources' four actions didn't fit in 309px).
  - `components/ui/dialog.tsx`: `w-[calc(100%-1.5rem)]` side margins, `max-h-[calc(100dvh-2rem)]` with `overflow-y-auto` (dvh tracks mobile browser toolbars), `p-5 sm:p-6`, and a 32px Close target. Removed the per-page `max-h-[90vh]` overrides this makes redundant. The sheet's Close button gets the same target.
  - `components/ui/input.tsx`, `textarea.tsx`, `select.tsx`: `text-base sm:text-sm`. iOS Safari zooms the page when focusing any field under 16px.
  - Recipients table: below `sm` the Email column is hidden and the address shows as a second line in the Name cell; the Status label is hidden (the switch keeps its `aria-label`); Status and Actions shrink to their content. Sort header buttons get a 28px-tall target.
  - Newsletters: linked-source/group chip "×" buttons (also on Recipients) grow from 16px to 24px without changing chip height.
  - Header GitHub/Star icon buttons grow to 28px targets via `-m-1.5 p-1.5`, so the visuals don't move.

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

### Patch Changes

- [#201](https://github.com/jshields-ca/LatestArr/pull/201) [`8fdac6f`](https://github.com/jshields-ca/LatestArr/commit/8fdac6fe94a9272e4882102007c9985eee5495ed) Thanks [@jshields-ca](https://github.com/jshields-ca)! - **Fixed:** The Logs page description now matches what it shows (sends, delivery and source problems, sign-ins, and settings changes) and says the log clears when the server restarts. The page also now shows all 500 entries the server keeps, not just the latest 200, and the empty message reflects the level filter.

  <details>
  <summary>Technical details</summary>

  Closes [#198](https://github.com/jshields-ca/LatestArr/issues/198). The old description promised "source sync errors" (LatestArr never syncs sources in the background; they're only contacted during sends and connection tests) and "routine request traffic is filtered out", which read as false once [#177](https://github.com/jshields-ca/LatestArr/issues/177) started logging every settings change. `logs-page.tsx` now requests `limit=500`, the server's buffer size (`apps/server/src/log-buffer.ts`), instead of the endpoint's default of 200, so "latest 500" is accurate. The empty state is per level filter ("No errors since the server last started.").

  </details>

- [#221](https://github.com/jshields-ca/LatestArr/pull/221) [`f8224b7`](https://github.com/jshields-ca/LatestArr/commit/f8224b70fe1687e38dc3fee2408168929908d058) Thanks [@jshields-ca](https://github.com/jshields-ca)! - **Fixed:** TV episodes from Plex and Tautulli now show the show's poster instead of a wide video still, so every image in the newsletter is the same shape. Items with no runtime, page count, or rating no longer leave an empty line, and a rating on its own no longer starts with a stray "·".

  <details>
  <summary>Technical details</summary>

  Closes [#217](https://github.com/jshields-ca/LatestArr/issues/217).

  - Plex uses `grandparentThumb` for episodes, and Tautulli uses `grandparent_thumb`, each falling back to the episode's own `thumb`. Seasons already use their own portrait art.
  - The render context gains `detailsLine`: runtime, pages, length, or platform, then rating, joined with " · ". Designs render the details line only when it has content. The code-mode reference lists `detailsLine`, and the individual fields are unchanged for existing code designs.

  </details>

- [#241](https://github.com/jshields-ca/LatestArr/pull/241) [`cf24191`](https://github.com/jshields-ca/LatestArr/commit/cf2419137588ef2e0428560bfb694386d6e18ace) Thanks [@jshields-ca](https://github.com/jshields-ca)! - **Fixed:** The main button on each page now glides up on hover and eases when pressed, instead of jumping into place.

  <details>
  <summary>Technical details</summary>
  - Tailwind v4 compiles `hover:-translate-y-0.5` and `active:scale-[0.98]` to the separate `translate` and `scale` properties, but `button.tsx` only transitioned `transform`.
  - The transition list now names `translate` and `scale`, so the lift and press use the intended spring easing. ([#240](https://github.com/jshields-ca/LatestArr/issues/240))

  </details>

- [#243](https://github.com/jshields-ca/LatestArr/pull/243) [`5977cfe`](https://github.com/jshields-ca/LatestArr/commit/5977cfe9e6c82c406390357d97094d2182cd1d16) Thanks [@jshields-ca](https://github.com/jshields-ca)! - **Fixed:** The GitHub star in the header glows and grows on hover again. Its one-time pulse when the page loads had been switching the hover effect off.

  <details>
  <summary>Technical details</summary>
  - `.star-glow-intro` used animation fill mode `both`, so the finished pulse kept applying its last frame, and that overrode the hover and focus styles on `.star-glow`.
  - It now uses `backwards`. The pulse ends at the resting state, so nothing needs holding. ([#242](https://github.com/jshields-ca/LatestArr/issues/242))

  </details>

- [#229](https://github.com/jshields-ca/LatestArr/pull/229) [`724e97f`](https://github.com/jshields-ca/LatestArr/commit/724e97f1844cd94dbbf6c6e51afae9aa67efc192) Thanks [@jshields-ca](https://github.com/jshields-ca)! - **Improved:** The Add source dialog's example name and addresses now match the source type you pick (for example `http://localhost:8096` for Jellyfin), instead of always showing Tautulli's. A design switched to code no longer opens with about 25 lines of generated dark-mode styles. One short comment stands in for them and adds them when the email is sent; delete it to leave them out.

  <details>
  <summary>Technical details</summary>

  Closes [#228](https://github.com/jshields-ca/LatestArr/issues/228).

  - `sources-page.tsx`: each source kind has `examples` for the Name, Base URL, and Public URL placeholders, used in the Add and Edit dialogs.
  - `render/design.ts`: `buildDesignMjml(settings, { darkModeMarker: true })` writes a `<!-- latestarr:dark-mode … -->` marker instead of the generated head styles, and `expandDarkModeMarker` replaces it with them at render time. That happens in the send pipeline, previews, and the sample preview. Convert-to-code uses the marker. Code designs without it, including old drag-and-drop templates, are unchanged.

  </details>

## 0.10.0

### Minor Changes

- [#161](https://github.com/jshields-ca/LatestArr/pull/161) [`412aeb2`](https://github.com/jshields-ca/LatestArr/commit/412aeb24f8d8bd115cf32ce76e1da52c22229e61) Thanks [@jshields-ca](https://github.com/jshields-ca)! - **Improved:** The expanded newsletter row is now organized into two clearly labeled panels — Schedule (with its own Delivery subsection) and Content (Template/Sources/Groups) — instead of one long stack of boxes, and the collapsed row's schedule line now highlights the frequency and time instead of reading as one flat muted sentence.

  <details>
  <summary>Technical details</summary>

  Addresses production feedback that the Details tab (`NewsletterDetailsForm`/`NewsletterCard` in `apps/web/src/pages/newsletters-page.tsx`) dumped everything — Name, Schedule, Delivery, Subject template, Template, Sources, Groups — as one flat vertical stack, and that the collapsed row's summary line (e.g. "Weekly on Monday at 8:00 AM (America/Winnipeg) · 7-day lookback") was a single undifferentiated muted string.

  - Added `describeScheduleParts()` (`apps/web/src/lib/schedule.ts`) — same parsing as the existing `formatScheduleForDisplay`, but returns `{ frequency, when, timezone }` separately instead of one sentence, so the collapsed row can render frequency as a `Badge` and the day/time in a bolder weight, with timezone/lookback staying muted.
  - Restructured the expanded Details tab into a `sm:grid-cols-2` layout: the left column is `NewsletterDetailsForm` (Name, then a "Schedule" panel containing the existing `ScheduleField` — cron/advanced toggle unchanged — plus a nested "Delivery" subsection for lookback/SMTP profile/subject template); the right column is a new "Content" panel wrapping the existing `TemplatePicker`/`LinkedSources`/`LinkedGroups` (unchanged behavior — same add-via-dropdown, remove-via-chip pattern). Stacks to one column below `sm`.
  - No functional changes to any picker or the schedule/cron logic — this is a layout and typography pass only.

  </details>

- [#147](https://github.com/jshields-ca/LatestArr/pull/147) [`d2c7c33`](https://github.com/jshields-ca/LatestArr/commit/d2c7c33833d4ab6a2eb802e7270b51a9a83113be) Thanks [@jshields-ca](https://github.com/jshields-ca)! - **New:** Import a Plex or Tautulli source's known users as recipients, grouped together, from the Sources page.

  <details>
  <summary>Technical details</summary>

  `SourceAdapter` (`packages/adapters/core/src/source-adapter.ts`) gains an optional `listUsers?(config): Promise<SourceUser[]>`, the same optional-capability pattern as `fetchPopularItems`/`fetchImageBytes`. Implemented for:

  - **Tautulli**, via its `get_users` API (`getUsers` in `tautulli-client.ts`) — includes each user's `email` when Tautulli has it (synced from the underlying Plex server's shared-user list), filtering out its "Local" pseudo-user (id 0).
  - **Plex**, via the local server's own `/accounts` endpoint (`getAccounts` in `plex-client.ts`) — usernames only, no email. A local server token can't reach plex.tv's own account API, which is the only place a shared user's email is visible; `SourceUser.email` is optional specifically to let a caller (and `NewItem`'s doc comment) handle this per-source gap rather than assuming every source can supply one.

  New `GET /sources/:id/users` (`apps/server/src/http/routes/sources.ts`) 404s (not a 200 with an empty array) when the adapter doesn't implement `listUsers`, so the web UI can tell "unsupported" apart from "zero users right now."

  New "Import users" action on a Plex/Tautulli source row (`apps/web/src/pages/sources-page.tsx`) opens a dialog listing the source's users — pre-checked when they have an email, disabled when they don't (a recipient can't exist without one) — and imports the selected ones via the existing bulk-import endpoint (`POST /recipients/import`, from the CSV/text-paste import feature), then adds each newly-created recipient to a group named after the source, reusing an existing group of that name on a repeat import rather than creating a duplicate.

  </details>

- [#156](https://github.com/jshields-ca/LatestArr/pull/156) [`1ede68a`](https://github.com/jshields-ca/LatestArr/commit/1ede68ab16469567c23ef4ea2d8a572bb9839dff) Thanks [@jshields-ca](https://github.com/jshields-ca)! - **Improved:** The Logs page now looks and behaves like an actual console — a dense, monospace-font scrolling view instead of separated card panels — and can auto-refresh live instead of requiring a manual Refresh click.

  <details>
  <summary>Technical details</summary>

  Addresses production feedback on the v0.9.0+dev Logs page (`apps/web/src/pages/logs-page.tsx`):

  - Replaced the bordered-card `LogRow` list with a single terminal-style panel (`bg-zinc-950`, `divide-y divide-zinc-900`) where each entry is one line: `HH:MM:SS  LEVEL  message`, level-colored text instead of a badge, expandable inline via a chevron for entries with extra fields (error details, request metadata).
  - Added a JetBrains Mono web font (`index.html`'s existing single Google Fonts request, `--font-mono` in `index.css`'s `@theme inline` block) so the console view and any future code/log surface can reach for `font-mono`.
  - Added a "Live" toggle button that polls `GET /logs` every 3s while enabled (`setInterval` in a `useEffect` keyed on `[live]`, cleared on toggle-off/unmount); polling reuses the existing level filter and refreshes silently (no full-page loading spinner) so it doesn't flicker mid-tail.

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

- [#144](https://github.com/jshields-ca/LatestArr/pull/144) [`85d8768`](https://github.com/jshields-ca/LatestArr/commit/85d87682caa118fd1529873949b81061e7b2d525) Thanks [@jshields-ca](https://github.com/jshields-ca)! - **Improved:** The dashboard's setup checklist collapses to a thin, full-width bar once setup is complete, positioned above the stat tiles instead of sharing a half-width row with Recent sends — and every dashboard card now uses the same circular icon-chip treatment instead of a mix of bare icons and colored tiles.

  <details>
  <summary>Technical details</summary>

  Two related changes to `apps/web/src/pages/dashboard-page.tsx`:

  - The checklist card and its collapsed "Setup complete" summary were two separately-shaped `Card`s swapped in and out of a two-column grid alongside Recent sends, so the collapsed state still took up as much horizontal room as the full checklist. They're now one `Card` — a single header (icon chip + title + toggle) with conditionally-rendered content — functioning as a real accordion: one row tall when collapsed, positioned in its own full-width row above the stat tiles.
  - Introduced a shared `CardIconChip` component (the circular tinted-background icon treatment the stat tiles already used) and applied it to the checklist header and the Recent sends header too, replacing a bare `CheckCircle2`/no icon at all. Added `emerald` and `tertiary` entries to the accent palette (renamed from `STAT_ACCENTS` to `CARD_ICON_ACCENTS`) for the checklist's "done" state and to match Recent sends' existing tertiary-glass card tint.

  </details>

- [#158](https://github.com/jshields-ca/LatestArr/pull/158) [`c34efa3`](https://github.com/jshields-ca/LatestArr/commit/c34efa3dc27b3ba4facf77811738d8f073e8e8df) Thanks [@jshields-ca](https://github.com/jshields-ca)! - **Improved:** The Recipients page is now a dense, sortable table with a search box and real pagination — click Name/Email/Status to sort, search narrows results live, and large lists page 25 at a time — instead of one long scrolling list of cards.

  <details>
  <summary>Technical details</summary>

  Addresses production feedback that a real-world recipient list (~50 rows from a Tautulli user import) made `apps/web/src/pages/recipients-page.tsx`'s flat card list hard to navigate. A few layout options were sketched and reviewed before picking this one.

  - Replaced the per-recipient `ListRow` cards with a `<table>` (`RecipientTableRow`), each row: Name, Email, an inline Active/Inactive `Switch`, and Edit/Delete actions.
  - Added click-to-sort column headers (`SortableColumnHeader`) for Name/Email/Status, toggling ascending/descending on repeat clicks, with proper `aria-sort` on each `<th>` and a visible up/down/unsorted icon.
  - Added a client-side search box (`matchesRecipientQuery`) filtering by email or display name, case-insensitive substring match — no API changes, `listRecipients()` still fetches the full list once.
  - Replaced incremental "Show more" with real Previous/Next pagination (`RECIPIENTS_PAGE_SIZE = 25`), resetting to page 1 whenever the search query changes.
  - Header shows a live count ("N recipients" / "N of M match" while searching).

  </details>

- [#171](https://github.com/jshields-ca/LatestArr/pull/171) [`36279f2`](https://github.com/jshields-ca/LatestArr/commit/36279f2c45b6b76623494507c065b68b9d9428f5) Thanks [@jshields-ca](https://github.com/jshields-ca)! - **Improved:** The "Enabled" toggle no longer takes up a full-width row of its own — it's now folded into the newsletter's header action cluster, alongside Send now and Delete.

  <details>
  <summary>Technical details</summary>

  Closes out the remaining part of [#167](https://github.com/jshields-ca/LatestArr/issues/167) (the button-crowding and Send-now-visibility parts were addressed separately). The toggle was a small control that didn't need a whole `SettingRow` to itself; moved it into `NewsletterCard`'s header `actions` (`apps/web/src/pages/newsletters-page.tsx`) as a compact `<label>`-wrapped `Switch`, and removed the now-empty standalone row.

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

- [#157](https://github.com/jshields-ca/LatestArr/pull/157) [`4997147`](https://github.com/jshields-ca/LatestArr/commit/49971474fd4c0d36421fd8f667807abbe6bb4c13) Thanks [@jshields-ca](https://github.com/jshields-ca)! - **Improved:** The Dashboard's "Recent sends" card now shows the same expandable send detail as the Newsletters page's History tab — included items, per-recipient delivery status, and a link to view a copy of the sent HTML — instead of just a status line.

  <details>
  <summary>Technical details</summary>

  Addresses production feedback that the enhanced send-run history from the Newsletters page (added in [#137](https://github.com/jshields-ca/LatestArr/issues/137)/[#148](https://github.com/jshields-ca/LatestArr/issues/148)) wasn't reflected on the Dashboard.

  Extracted the newsletters-page's `SendRunHistoryList`/`SendRunDetails` pair into a shared `apps/web/src/components/send-run-history.tsx`, dropping the separate `newsletterId` prop in favor of reading it off `run.newsletterId` (already present on every `SendRun`) so the same list can render runs spanning multiple newsletters. Added an optional `newsletterName` field the Dashboard's cross-newsletter feed populates and the per-newsletter History tab leaves unset. `apps/web/src/pages/newsletters-page.tsx` and `dashboard-page.tsx` both now import from the shared module instead of each keeping their own copy — `dashboard-page.tsx`'s old flat `RecentRunRow` is gone.

  </details>

- [#143](https://github.com/jshields-ca/LatestArr/pull/143) [`038c41d`](https://github.com/jshields-ca/LatestArr/commit/038c41dd8f29fac8f7cab4eb55cdfda8214b69ef) Thanks [@jshields-ca](https://github.com/jshields-ca)! - **Improved:** The Edit SMTP profile dialog is now split into Connection / Authentication / Sender identity tabs instead of one long scrolling form.

  <details>
  <summary>Technical details</summary>

  Same pattern as the newsletter edit page's Details/History split (`newsletters-page.tsx`) — the Port & encryption group (port field, the always-visible port-convention reference, and the implicit-TLS switch) took up a lot of vertical space on its own, which is what made the dialog feel cramped as a single stacked view. `EditSmtpProfileDialog` in `apps/web/src/pages/smtp-profiles-page.tsx` now wraps Host/Port/encryption, Username/Password, and From name/From email in `Tabs`, with Name staying outside the tabs since it's the profile's own label. The Add SMTP profile dialog is unchanged — it's shorter and wasn't the one reported as cramped.

  </details>

- [#146](https://github.com/jshields-ca/LatestArr/pull/146) [`91e6ad5`](https://github.com/jshields-ca/LatestArr/commit/91e6ad55f87329fd0b4ce833b8dc170565e613b2) Thanks [@jshields-ca](https://github.com/jshields-ca)! - **New:** Bulk-import recipients by pasting a list of emails or uploading a CSV, instead of adding people one at a time.

  <details>
  <summary>Technical details</summary>

  New "Import" button on the Recipients page opens a dialog with a paste area (or an "Upload CSV" button that reads a file's text into the same field). `apps/web/src/lib/recipient-import.ts` parses the pasted/uploaded text tolerating the formats people actually paste: one bare email per line, `email,Name` or `Name,email` CSV-style pairs (either order), `Name <email>` mailto-style entries, and a flat comma/semicolon-separated address list copied straight from a mail client's To field — with a live "N recipients ready to import, M lines couldn't be parsed" preview and the unparseable lines shown before anything is submitted.

  New `POST /recipients/import` (`apps/server/src/http/routes/recipients.ts`) accepts the parsed rows and processes them one at a time rather than as a single multi-row insert, so one bad or duplicate row doesn't fail the whole batch — it returns which rows were `created` and which were `skipped` with a reason (invalid email, already exists, or duplicate within the same import), which the dialog displays after submitting.

  </details>

- [#171](https://github.com/jshields-ca/LatestArr/pull/171) [`36279f2`](https://github.com/jshields-ca/LatestArr/commit/36279f2c45b6b76623494507c065b68b9d9428f5) Thanks [@jshields-ca](https://github.com/jshields-ca)! - **Improved:** "Send now" is reachable from a newsletter's collapsed row — no need to expand it first — and no longer sits crowded next to the "Save changes" button.

  <details>
  <summary>Technical details</summary>

  Addresses feedback that Save changes and Send now rendered right next to each other with no clear separation between them, and that Send now was only reachable after expanding a newsletter row.

  Moved the "Send now" button from inside the Details tab into `NewsletterCard`'s always-visible header action cluster (`apps/web/src/pages/newsletters-page.tsx`), alongside Delete. The inline send-result/error feedback moved with it — now rendered right below the Enabled row, outside the `expanded` block, same as Enabled itself, so it shows regardless of whether the row happens to be expanded.

  </details>

- [#148](https://github.com/jshields-ca/LatestArr/pull/148) [`832eebc`](https://github.com/jshields-ca/LatestArr/commit/832eebc286ee6a8116ced59e1ec58a32788f8108) Thanks [@jshields-ca](https://github.com/jshields-ca)! - **New:** Recent Sends history now shows exactly who a send went to and what it included, with a link to the actual rendered copy — not just aggregate counts.

  <details>
  <summary>Technical details</summary>

  `send_runs` gains two columns, set once rendering succeeds (independent of whether individual recipient deliveries later fail): `items_snapshot` (a lightweight `{title, kind}[]` JSON snapshot — the same set `item_count_included` has always counted, now also captured with titles) and `rendered_html` (the actual HTML that was sent, stored verbatim rather than re-rendered on demand, so it reflects exactly what a recipient received even if templates/sources changed since).

  Per-recipient detail already existed in `send_run_recipient_results` (populated by the send pipeline, but never exposed) — new `GET /newsletters/:id/send-runs/:runId/recipients` joins it with `recipients` for each row's email/displayName. New `GET /newsletters/:id/send-runs/:runId/html` serves the stored `rendered_html` directly as `text/html` (a link target, not a JSON-fetched value). The existing list endpoint (`GET /newsletters/:id/send-runs`) explicitly excludes `rendered_html` from each row — it can be tens to hundreds of KB and the list can return many runs at once.

  The newsletter History tab's send-run rows gain a "Details" toggle (only shown when there's something to show) that lazily fetches recipients and renders included-item badges, a per-recipient status list, and a "View a copy of this send" link to the raw HTML endpoint.

  </details>

### Patch Changes

- [#139](https://github.com/jshields-ca/LatestArr/pull/139) [`b6f9680`](https://github.com/jshields-ca/LatestArr/commit/b6f9680f4ccf8c62df78928de65d2e8446637aa0) Thanks [@jshields-ca](https://github.com/jshields-ca)! - **Fixed:** The page footer now stays pinned to the bottom of the browser window on short pages instead of sitting mid-page above empty background.

  <details>
  <summary>Technical details</summary>

  The design-polish-round-2 layout change ([#125](https://github.com/jshields-ca/LatestArr/issues/125)) dropped `flex-1` from the header/sidebar/main content row to fix a different bug — an explicit `h-[calc(100vh-3.5rem)]` height on `aside` was forcing that row to a full viewport height regardless of the footer, causing scroll dead-space on short pages. Removing `flex-1` fixed that but introduced this one: without it, the content row no longer grows to fill leftover space in the `min-h-screen` flex column, so `AppFooter` renders right after short content instead of at the bottom of the viewport.

  Restored `flex-1` on the content row (`apps/web/src/components/app-shell.tsx`) without restoring `aside`'s explicit height — `flex-1` alone (paired with `min-h-screen` on the root) fills exactly the space the header and footer leave, with no explicit-height side effect that would force `100vh` regardless of footer height.

  Also fixed the local dev proxy (`apps/web/vite.config.ts`): `changeOrigin: true` rewrote the outgoing `Host` header to match the API server but left `Origin` as the Vite dev origin, which tripped the server's same-origin CSRF check (`requireSameOrigin`) on every mutating request when running `apps/web` and `apps/server` as separate dev servers. The proxy now rewrites `Origin` to match too.

  </details>

- [#142](https://github.com/jshields-ca/LatestArr/pull/142) [`557dea6`](https://github.com/jshields-ca/LatestArr/commit/557dea6a961c7d00b28a5fa6acdfe5b7d5981c69) Thanks [@jshields-ca](https://github.com/jshields-ca)! - **Fixed:** SMTP profile cards now correctly label STARTTLS connections (e.g. port 587) instead of showing a misleading "No TLS", and give the "Authenticated" badge success styling instead of neutral.

  <details>
  <summary>Technical details</summary>

  The connection-security badge only checked the `secure` boolean (implicit TLS, i.e. port 465), so any STARTTLS profile — the common case for providers like Dreamhost on port 587 — showed "No TLS" even though the connection is encrypted, just via an upgrade after the initial handshake rather than from the start. `connectionSecurityLabel()` in `apps/web/src/pages/smtp-profiles-page.tsx` now also checks `port`, matching the existing `PORT_GUIDE` convention (465 → Implicit TLS, 587 → STARTTLS, anything else → No TLS), and gives both TLS variants `success` badge styling. The "Authenticated" badge also switches from `neutral` to `success` when `hasAuth` is true.

  </details>

## 0.9.0

### Minor Changes

- f630fd5: **Improved:** Editing a newsletter is now a clear Details/History split — Details holds every configuration field (name, schedule, delivery, subject, and now the Template, Sources, and Recipient groups pickers too), and History shows only its send runs.

  <details>
  <summary>Technical details</summary>

  Addresses production feedback that the Template/Sources/Groups pickers lived only in the newsletter row's expanded "accordion" section, separate from the pencil-icon "Edit newsletter" dialog that held name/schedule/lookback/SMTP profile/subject — so a user opening a newsletter to configure it wouldn't find the Template dropdown where they'd expect it, and the accordion looked purely informational.

  Restructures each `NewsletterCard`'s expanded content (`apps/web/src/pages/newsletters-page.tsx`) into a new `Tabs`/`TabsList`/`TabsTrigger`/`TabsContent` primitive (`apps/web/src/components/ui/tabs.tsx`, wrapping `@radix-ui/react-tabs` — newly added to `apps/web/package.json`, following the same forwardRef/`cn` wrapping convention as `select.tsx` and `dialog.tsx`) with two tabs: **Details** and **History**. The former "Edit newsletter" dialog is gone — its fields (now `NewsletterDetailsForm`, same `updateNewsletter` call and validation, just rendered inline instead of inside a `Dialog`) live in the Details tab alongside the existing `TemplatePicker`, `LinkedSources`, and `LinkedGroups` components (unchanged). "Send now" stays in Details since it's an action tied to that configuration, not history. History is now just the `SendRunHistoryList`, nothing else. The "Enabled" toggle is untouched by this restructure — it stays on the always-visible collapsed row exactly as before, so it can still be flipped without expanding a newsletter at all. Field ids across the moved-in form are namespaced per newsletter (`newsletter-<id>-name`, etc.) to stay unique with multiple rows expanded at once. Radix's Tabs gives this ARIA `tablist`/`tab`/`tabpanel` roles and roving-focus arrow-key navigation for free, matching the accessibility this app already relies on elsewhere.

  </details>

- 0e4c89a: **New:** Sources now have an optional "Public URL" field, for when a source's own address isn't one you'd want a recipient clicking into — e.g. Tautulli's address is its own API host, not the Plex link people actually want, or a source's address is a Tailscale/LAN address unreachable from outside your network.

  <details>
  <summary>Technical details</summary>

  Adds a "Public URL (optional)" input to both the Add-source and Edit-source dialogs (`apps/web/src/pages/sources-page.tsx`), right under the existing Base URL field, with helper text explaining when a self-hoster would want it: "The address your recipients can actually reach — leave blank to use the address above. Useful when this source's address above is internal-only (e.g. a Tailscale IP or an API host like Tautulli that isn't itself the link you want people to click)." Wired into the same create/update API calls as `baseUrl` (`createSource`/`updateSource` in `apps/web/src/lib/api.ts`); left blank, it's simply omitted on create and clears any previously-set value on update. Server-side support (the `publicUrl` column and its use in building per-item links) ships alongside this in `@latestarr/server`.

  Also makes items in a GrapesJS-authored Media List block (and the composite "All New (This Period)" block, which reuses the same card markup) clickable: `mediaListCardBody` in `apps/web/src/lib/grapesjs-blocks.ts` now wraps an item's title and poster in `<a href="{{externalUrl}}">` when the rendered item has one, styled to inherit the surrounding title color with no underline, falling back to plain text/image when it doesn't — mirroring the same treatment the default (non-custom) newsletter layout got in `@latestarr/server`.

  </details>

### Patch Changes

- f3bc425: **Improved:** Button hovers and the "Star on GitHub" icon now feel smoother and easier to notice at the same time — a longer, gentler light sweep on buttons, and a clear pop-and-glow on the star when you hover it.

  <details>
  <summary>Technical details</summary>

  Addresses production feedback that round 1's button animation was "clunky and abrupt" while the GitHub-star hover was "too subtle" — two different problems, not opposite fixes.

  Buttons: the primary variant's hover lift (`button.tsx`) swaps its bouncy `cubic-bezier(0.34, 1.56, 0.64, 1)` easing (56% overshoot) for a gentle spring, `cubic-bezier(0.22, 1.08, 0.36, 1)` (~8% overshoot) at 240ms — enough life to feel intentional without the bounce that read as jittery on a 2px lift. `.btn-glint`'s light-sweep pseudo-element (`index.css`) gets the same easing swap (a pure ease-out-expo curve, `cubic-bezier(0.22, 1, 0.36, 1)`, since a straight-line translateX sweep has no business overshooting) plus a wider/brighter gradient band (30–70% stops instead of 40–60%, 0.45 alpha instead of 0.35) and a longer 0.85s duration (was 0.6s) so it reads as a deliberate, visible sweep rather than a quick flicker.

  GitHub star (`app-shell.tsx`'s `ProjectInfoCard`): previously just `text-amber-500` → `hover:text-amber-400`. Now a `.star-glow` class scales the star up (`scale(1.22)`) and adds a warm amber `drop-shadow` glow on hover/focus, plus a one-shot `.star-glow-intro` keyframe pulse (scale + glow, ~1.1s, 0.5s after mount, `both` fill mode so it never replays) to catch the eye once on first paint without becoming a nagging loop. Both respect `prefers-reduced-motion` (animations/transitions disabled, falling back to a plain color change).

  </details>

- f3bc425: **Fixed:** On pages with little content, the page footer no longer gets pushed off the bottom of the screen behind a wall of empty space — it now sits right after the content, without needing to scroll to find it.

  <details>
  <summary>Technical details</summary>

  Addresses production feedback that there was "a lot of dead space between the bottom of content and the footer" and that short pages forced a scroll just to reach it. The root cause (`app-shell.tsx`): the content row (`flex-1`, between the sidebar and `<main>`) and the sidebar (`h-[calc(100vh-3.5rem)]`, a viewport-relative fixed height) were both independently forcing that row to be at least one full viewport tall on every page, regardless of how much actual content there was — pushing the footer to just past the fold on every page, not only long ones.

  Fix: drop `flex-1` from the content row and the sidebar's explicit `h-[calc(100vh-3.5rem)]`. The sidebar now sizes via the row's default `align-items: stretch`, so its `border-r` divider still spans the full height of whichever of the sidebar/main is taller on any page with real content — no visual change there. The root `<div>`'s `min-h-screen` is left as-is, so short pages still fill at least one viewport; any leftover space now falls _below_ the footer (ordinary bottom-of-page whitespace) instead of being forced in _above_ it. Verified visually (headless Chromium against the dev build): a minimal page's `document.documentElement.scrollHeight` now equals `window.innerHeight` with no scrollbar, and the footer is visible immediately below the content.

  </details>

- f3bc425: **Improved:** The "LatestArr" wordmark in the header is bigger and plain white/foreground-colored instead of a rose gradient, with "Latest" in bold and "Arr" in a lighter weight for a clearer two-part logo.

  <details>
  <summary>Technical details</summary>

  Addresses production feedback that the wordmark's `bg-gradient-to-r from-primary to-primary/70 bg-clip-text text-transparent` treatment (`logo.tsx`) read as too loud next to the mark, and should instead match how the rest of the header's text behaves. Removes the gradient/clip-text entirely in favor of plain `text-foreground`, bumps the size from `text-xl` to `text-2xl` to hold its own next to the mark without the gradient, and splits the text into two `<span>`s — `font-bold` for "Latest", `font-normal` for "Arr" — for a deliberate two-weight wordmark instead of one uniformly-bold word. The `textClassName` prop (used by the login/setup pages for a smaller variant) still overrides the size via `cn`/tailwind-merge on the wrapping span, which the two inner spans inherit.

  </details>

- f3bc425: **Improved:** The tertiary blue accent now shows up in a few more places — a frosted-glass look on the header's version/GitHub cluster and a couple of secondary info panels, and a distinct blue tint on the footer's attribution links — instead of being limited to just the version badge.

  <details>
  <summary>Technical details</summary>

  Expands the tertiary token (`--tertiary`/`--tertiary-foreground`, see the "Tertiary" note in `index.css`) past its previous badge-only use, per production feedback that it was introduced but under-used. Picked 3 deliberately secondary-info surfaces rather than a global reskin, so it stays an accent, not competing with the rose primary:

  - `ProjectInfoCard` (`app-shell.tsx`, the version/GitHub/Star cluster in both the desktop header and mobile nav sheet): `bg-muted/40` → a translucent tertiary-tinted glass surface (`bg-tertiary/10`, `border-tertiary/25`, `backdrop-blur-sm`), consistent with it sitting inside the already-blurred sticky header.
  - `AppFooter`: a faint `bg-tertiary/[0.03]` wash and `border-tertiary/15` top border, tying the footer visually to the header's glass cluster.
  - Dashboard's "Recent sends" card (`dashboard-page.tsx`): `border-tertiary/20 bg-tertiary/[0.04] backdrop-blur-sm`, since it's a secondary activity-feed panel next to the actionable checklist card, not a primary CTA.

  Footer links (`app-shell.tsx`): the author/license/issue-tracker links move from plain `text-muted-foreground` to a new `footerLinkClassName` using `text-tertiary` (with a dimmed `hover:text-tertiary/75`), the same pattern the app's `link` button variant already uses for `text-primary` — reserved for these three secondary links, not applied to the header's own GitHub icon link, which stays muted so the two clusters don't visually clash.

  </details>

## 0.8.0

### Minor Changes

- 8b65554: **New:** Add a single "All New (This Period)" block to the template editor — drop it into a newsletter and it shows everything added recently, grouped by type (movies, TV episodes, TV seasons, books, audiobooks, games), instead of needing to drag in and configure six separate blocks by hand.

  <details>
  <summary>Technical details</summary>

  Addresses the most common request in production feedback on the Media List blocks: "there isn't any options for 'all new' based on the lookback settings in the Newsletter itself... they would expect all of the latest media (audiobooks, tv shows, movies, books, etc) for that lookback period." Getting that today meant dragging in all six content-kind presets one at a time and turning on each one's "Show all items in the period" trait by hand — this is the same result as one block.

  Dragging in "All New (This Period)" exports one heading + Media List pair per adapter content kind, each reading from the same lookback-scoped `items` pool a per-kind block already does and each already using the existing, shipped `showAll="true"` mechanism (from a previous release's "Show all items in the period" trait) rather than a capped count. A kind with nothing added this period is skipped entirely — heading included, not just its (empty) list — via a new `ifAnyItems` Handlebars block helper (`apps/server/src/render/mjml-template.ts`) that applies the exact same pool + content-type filter `mediaList` itself does, purely to decide whether to render a heading. Without it, a newsletter with e.g. no new games this week would still show a bare "Games" heading over nothing.

  It's registered as its own GrapesJS component type (`media-list-all-new`), not a second implementation of the card markup: the poster+text `<table>` layout and the `{{#mediaList ...}}` hash-argument tag are now both extracted into shared functions (`mediaListCardBody`/`mediaListOpenTag` in `apps/web/src/lib/grapesjs-blocks.ts`) that the standalone Media List block's own `toHTML()` also calls, so the two can't drift apart. Like the standalone block, its canvas preview is a friendly static summary (real per-kind grouping only happens at MJML export time, against real item data at send time) and has no configurable traits — narrowing to one kind is what the existing per-kind presets are for.

  </details>

### Patch Changes

- a386217: **Improved:** Buttons now feel smoother and more premium to hover over — a subtle light sweep and an easier lift, instead of an abrupt bump.

  <details>
  <summary>Technical details</summary>

  Addresses production feedback that the primary button's hover lift felt "bumpy" rather than premium. The hover-triggered lift/shadow now transitions on a slower, spring-like `cubic-bezier(0.34, 1.56, 0.64, 1)` curve at 220ms (up from the shared 150ms linear-ish default), scoped to the `default` variant only via `hover:` utilities so every other button's snappy press-state timing is untouched. A one-shot diagonal light sweep (`.btn-glint` in `index.css`, a `::after` gradient translated across the button and clipped by `overflow-hidden`) plays once per hover-enter rather than looping, and is disabled under `prefers-reduced-motion`.

  </details>

- a386217: **Improved:** The LatestArr logo is more prominent, the version/GitHub/Star links now sit right next to it on mobile too (matching how they already looked on desktop), and the old hidden "About" info icon has been replaced with a real page footer showing the license, the author, and a link to report an issue.

  <details>
  <summary>Technical details</summary>

  Makes the wordmark more prominent (a larger `LogoMark`, larger tracked-out text with a subtle rose gradient fill) and moves the version/GitHub/Star cluster up next to the `Logo` in the mobile nav sheet, matching where it already sits in the desktop header — the two surfaces now read as one consistent design. Removes the sidebar's "About" info-icon popover (author/license/site) entirely and replaces it with a real page footer, visible on every page instead of hidden behind a click: author link, GPLv3 license link, a "Report an issue" link to the GitHub issue tracker, and an "In Active Development" badge.

  </details>

- c5e8616: **Fixed:** Saving a template no longer briefly rebuilds the entire editor canvas behind the scenes (harmless today, but wasteful and a source of subtle glitches down the line).

  <details>
  <summary>Technical details</summary>

  Root-caused while investigating a test that failed intermittently on CI (`template-editor-page.test.tsx`'s "warns on tab close/refresh..." test, "expected true to be false"). Two separate issues, found via instrumented reproduction rather than assumed:

  1. **Real production bug**: `handleSave`'s `setTemplate(updated)` on a successful save gives `template` a new object identity every time. The GrapesJS-init `useEffect` was keyed on `[template]`, so this retriggered it — and a dependency-array change always runs the _previous_ run's cleanup (`editor.destroy()`, `editorRef.current = null`) before the new run's own `editorRef.current` guard is even evaluated, so the guard couldn't prevent it. Every save destroyed and fully reinitialized the GrapesJS editor (confirmed via an instrumented test run: `mockInit` called twice, `destroy` called once, for a single save). Fixed by keying the effect on `Boolean(template)` instead — true exactly once, on the null-to-loaded transition — which matches the effect's actual intent ("initialize once, when data first arrives") without discarding the canvas on every subsequent save. Added a regression assertion (`mockInit`/`mockEditor.destroy` call counts) to the existing save test.

  2. **Real test-helper race** (this was the CI flake's actual cause, confirmed by reproducing it locally — 2 failures in 60 runs before the fix, 0 in 80 after): `simulateEditorContentChange()` fired GrapesJS's mocked content-change handlers immediately after `await screen.findByText("Weekly Digest")` resolved. But `findByText`'s MutationObserver-based resolution isn't guaranteed to happen after _every_ passive effect from the same commit has flushed — the GrapesJS-init effect (which registers the content-change handler at all) is a separate, independently-scheduled effect, so `contentChangeHandlers` could still be empty at that point, making the simulated "edit" a silent no-op. Fixed by having the shared test helper itself wait for a handler to actually be registered before firing it, rather than relying on each call site to remember to check — the same synchronization other tests in this file already used for `mockInit`, just not applied here.

  </details>

- a386217: **Improved:** It's now easier to see which page you're on — the active item in the sidebar gets a clear accent bar, not just a subtle color change.

  <details>
  <summary>Technical details</summary>

  Gives the sidebar/nav-sheet's active nav item a left-edge accent bar (a 3px `bg-primary` pill) on top of its existing background tint, and gives the hover state a slightly slower, clearer background transition — production feedback was that the active state alone was easy to miss at a glance. `navItems` remains a flat list (no section grouping was added, since the current six items don't split into a natural, non-arbitrary category split).

  </details>

- a386217: **Improved:** Added a new accent color (a calm blue) used for informational badges like the version number and the "In Active Development" label, giving the app's look a bit more depth.

  <details>
  <summary>Technical details</summary>

  Adds a third palette hue — `--tertiary`/`--tertiary-foreground` (indigo/blue, hue ~228) — as a genuine design token alongside `--primary`, following production feedback that the "Bloom" palette had nowhere to go for calm, informational UI beyond the rose primary and the ad hoc violet secondary accent. Indigo/blue was picked as the clearest complementary/triadic partner to rose while staying clear of green (already success) and red/orange (already destructive, and Plex's own brand color); both the light and dark pairs clear 4.5:1+ text contrast the same way every other token pair in `index.css` does. Wired into Tailwind as `bg-tertiary`/`text-tertiary-foreground` and exposed as a new `Badge` `tertiary` variant, used for the header's running-version badge and the new footer's "In Active Development" badge — reserved for informational labels, never a semantic success/warning/destructive state.

  </details>

## 0.7.1

### Patch Changes

- 51311b4: Bump eslint (9 → 10) and @eslint/js (9 → 10) across every package, and jsdom (25 → 29.1.1) in apps/web's test environment. Dev-tooling only, no runtime dependency changes.

  The Dependabot PRs for eslint/@eslint/js (#97, #105) failed CI with a stale, out-of-sync pnpm-lock.yaml on their branch — reproduced locally with a freshly regenerated lockfile and confirmed all 40 lint/typecheck/build/test tasks pass cleanly; `eslint-plugin-jsx-a11y`'s declared peer range hasn't caught up to eslint 10 yet, but it lints without error in practice.

  jsdom's own Dependabot PR (#104) proposed 25 → 30, but jsdom 30 dropped Node 20 support entirely (`engines: "^22.22.2 || ^24.15.0 || >=26.0.0"`), which broke this repo's Node 20.x CI job with `TypeError: webidl.util.markAsUncloneable is not a function` — a real Node-runtime incompatibility, not a lockfile issue. Landing on 29.1.1 instead (the latest jsdom release that still supports Node 20.19+) gets most of the version currency without dropping Node 20 CI support, which is a bigger call than a routine dependency bump.

- 23ebd9a: Bump react and react-dom (18 → 19) and their `@types` packages. Dev/runtime dependency only.

  Low migration risk in this codebase: `main.tsx` already uses `ReactDOM.createRoot` (no legacy `ReactDOM.render` to migrate), there's no direct `react-dom/test-utils` import (React 19 moved `act` into `react` itself), and no component uses `defaultProps` on a function component (removed in 19). `@testing-library/react@16` (already in use) and `react-router-dom@7` already support React 19.

  `pnpm turbo run lint typecheck build test` is fully green (40/40 tasks, 225 web tests, no React deprecation warnings in test output). Beyond the test suite, built the app and drove it with a real headless Chromium session against the built server (signup → dashboard → navigated Sources/Recipients/Newsletters/Templates → opened the Add Source dialog) — no console errors, no visual regressions, confirmed by screenshot.

- 73a6d37: Bump vite (6 → 8, apps/web only), vitest (4 → 5, every package), and @vitejs/plugin-react (4 → 6, apps/web only). Dev-tooling only, no runtime dependency changes.

  Bumped all three together since they're an interlocking build/test toolchain — vitest 5 pins a vite 6+ peer, and @vitejs/plugin-react needs to track the vite major it's paired with. `pnpm turbo run lint typecheck build test` is fully green (40/40 tasks, 189 server tests, 225 web tests); no config changes needed in `apps/web/vite.config.ts` or any `vitest.config`.

## 0.7.0

### Minor Changes

- 642ba8b: Design system refresh addressing v0.6.0 production feedback: typography, type hierarchy, visual personality, and consistent save/error feedback across every admin page.

  - **Typography**: adds Plus Jakarta Sans as the app's UI/body face (via `--font-sans`), replacing the unstyled default system-font stack. Newsreader — previously reserved for the "LatestArr" wordmark — now also sets each page's own `<h1>` (a new `PageHeader` component, used on Dashboard, Sources, Recipients, SMTP Profiles, Newsletters, and Templates) at a larger display size, giving the app an actual typographic voice at the one spot per page where it doesn't compete with body text.
  - **Hierarchy**: standardizes the in-page section-label tier (previously plain `text-sm font-medium` — the same weight as plenty of nearby bold body text, e.g. "Template", "Sources", "Recipient groups", "Send history" on the Newsletters page) into a new `SubsectionHeading` component: a small uppercase, tracked-out label distinct from both the page `<h1>` and from bold body copy. Page titles and `<h2>` section headers were already consistent and are unchanged.
  - **Visual personality**: adds violet as a restrained secondary accent (Tailwind's own palette, matching how Badge's success/warning variants and the dashboard's stat tiles already work — no new color tokens) via a new `accent` Badge variant, used on the dashboard's "Optional" checklist tag and a template's "Designed" status. Floating chrome that has real content behind it to blur — Popover, Select, Dialog/Sheet content, and the new toast notifications — gets a translucent, blurred ("glassy") background instead of a flat opaque one; static cards get a faint inset highlight ring for the same read without the wasted compositing cost of blurring nothing. Every button now gets a quick press-down scale on `:active` (previously only the primary variant's hover-lift existed, from the original Bloom rebrand), and the primary button's hover-lift transition now animates only `transform`/`box-shadow`/`background-color`/`color`/`border-color` instead of `transition-all`.
  - **Toasts**: adds a Radix-based toast system (`ui/toast.tsx` + `ui/use-toast.ts` + a `Toaster` mounted once in `App.tsx`, following this codebase's existing Radix-wrapper pattern) and wires it into every save/update/delete/toggle/test/send action across Sources, Recipients, Groups, SMTP Profiles, Newsletters, and Templates — including several actions (the Newsletters template picker, group-member add/remove, the enabled toggle) that previously gave no feedback at all, or reused unrelated inline error state. The template editor's existing inline "Saved" indicator is untouched; it now gets a corresponding toast alongside it rather than being replaced.
  - Reuses the existing `SourceLogo` component on the Newsletters page's linked-source badges, which were missing the per-source-kind icon that the Sources page itself already shows.

  All recolored/retinted surfaces were checked against WCAG AA (4.5:1) in both themes, including the new translucent surfaces at worst-case backdrop extremes.

### Patch Changes

- 5b299e6: Redesign the relationship between the top banner and the sidebar footer, addressing feedback from a production user: the header was mostly dead space (just the theme toggle), the sidebar footer's account email got cut off next to the Edit profile/Sign out buttons, and the Star icon linked straight out to GitHub with no context. The version/GitHub/Star/About cluster and the account summary (name, email, edit, sign out) now live in the desktop header, which has the width to give the email room to stay legible (still truncates gracefully with a `title` tooltip if needed) instead of the cramped 240px sidebar column; the sidebar itself is now just branding-free navigation. The Star icon now opens a small popover — matching the existing About popover's pattern — with a short explanation of why starring helps, and a button that actually links out to GitHub, instead of linking out immediately. The version badge's text is also a size larger while keeping the same mini-card styling. The mobile nav sheet keeps the same compact card layout as before, unchanged.
- f18f469: Addresses the most common piece of v0.6.0 production feedback: newsletters rendering "very plain, no images/posters/covers." Only the RomM adapter ever populated `posterUrl` — Plex, Tautulli, Audiobookshelf, and the BookLore family all left it empty, so their items never got a poster in the default template or a Media List block, even though the rendering side already supported one.

  Wires poster/cover art through for all four remaining adapters: Plex maps its `thumb` field to a token-bearing absolute URL; Tautulli adds the `thumb`/`art` fields its API was already returning but the client wasn't reading, resolved through its own `pms_image_proxy` command; Audiobookshelf maps `media.coverPath` to its token-bearing cover endpoint; and the BookLore-family client gains real OPDS `<link rel="...image">` parsing (preferring the full image over the thumbnail), which it had none of before.

  Rather than putting a source's own URL (frequently LAN-only, and often carrying that source's credentials as a query param) directly into a sent email, a new pipeline step (`apps/server/src/pipeline/embed-images.ts`) fetches each item's image server-side at send time — using the same stored, decrypted credentials the pipeline already polls that source with, via a new `SourceAdapter.fetchImageBytes()` (replacing the previously unimplemented `resolveImageUrl`) — resizes it to a thumbnail with `sharp`, and attaches it to the outgoing email as a Nodemailer CID attachment. The rendered HTML references it with `<img src="cid:...">`; a recipient's mail client never makes an outbound request of its own. This is applied uniformly to the default template and to the GrapesJS Media List block. Every step fails soft, per item: an unreachable source, a failed fetch, or an image `sharp` can't decode falls back to a small blank-pixel data URI for that one item rather than failing the whole send.

  Embedding only ever happens for images a Media List block's own selection (count/order/showAll/emptyFallback) actually renders — real `posterUrl`s are swapped for opaque placeholder tokens before the template renders, and only the tokens that survive into the compiled HTML get fetched, resized, and attached afterward. Otherwise a block showing 5 items out of an 80-item library would fetch, resize, and attach all 80 posters even though only 5 ever appear in the email, undermining the whole "keep message size sane" point of CID embedding. Referenced images are also fetched/resized concurrently rather than one at a time, and the "most watched" and "empty-pool fallback" item pools are fetched concurrently with each other rather than sequentially. Every adapter's image fetch (`fetchImage`/`fetchOpdsImage`) is also now bounded by a 10s `AbortSignal.timeout()` — since `resolvePosterPlaceholders` awaits every referenced item's image via `Promise.all`, one source that hangs instead of erroring would otherwise stall the whole send indefinitely rather than failing that one item's poster softly.

  Also replaces every adapter client's `baseUrl.replace(/\/+$/, "")` trailing-slash trim with a new shared `trimTrailingSlashes()` helper (`@latestarr/adapter-core`) — a plain linear scan instead of a regex CodeQL flagged as a polynomial-time ("catastrophic backtracking") pattern on uncontrolled input.

  Also, from the same feedback:
  - **TV episode titles**: a `tv_episode` item's prominent title was just the bare episode name (e.g. "Winter Is Coming"), with the series name buried in the subtitle — it now leads with the series title, with "SxxExx - Episode Name" as the subtitle, for both Plex and Tautulli. Rendered items also now show a release date alongside the added date when the source provides one.
  - **Content-kind labeling**: BookLore-family items are now labeled "Ebook", "Comic", or "Book" (derived from the OPDS acquisition link's MIME type), and Audiobookshelf items "Audiobook" or "Podcast", surfaced as a small badge next to the title in both the default template and the Media List block — without widening the shared `MediaKind` enum for it.
  - **Smarter Media List blocks**: a new "Random order" trait picks random items from the matching pool instead of always the first N; a new "Show all items in the period" trait removes the count cap entirely; and a new "When nothing matches this period" trait offers a random-items-instead fallback (sampled from an all-time pool, only fetched when a block actually needs it) or a plain link back to the source, instead of silently rendering an empty section.

## 0.6.0

### Minor Changes

- 12df8b1: Newsletter admin fixes from design review and a real send-now test run: newsletter cards now show a human-readable schedule ("Weekly on Monday at 8:00 AM") instead of the raw cron string for schedules the Simple picker can express; the Add newsletter dialog defaults Timezone to the browser's own zone instead of always UTC, and pre-selects the SMTP profile when there's exactly one; the Add/Edit newsletter dialogs group their Schedule and Delivery fields into labeled sections instead of one flat list; a "Send now" that completes with nothing actually sent (no linked source or recipient group) is now visually distinguished from a real send in Send History and on the Dashboard; a genuine send failure (e.g. an unreachable source) now returns a specific, structured error instead of a bare "Internal Server Error", shown inline the moment the send fails; and Send History now refreshes automatically right after a "Send now" click resolves instead of requiring a page reload.
- 5fb2608: Replace the native `<select>` dropdown with a custom-rendered one built on `@radix-ui/react-select`. Every other primitive in the app (Button, Dialog, Switch, Input) is already fully themed, but the browser's own OS dropdown chrome still showed through whenever a Select was opened — bright white on Linux/Windows, breaking out of the app's dark, all-custom aesthetic. The dropdown popover now matches the app's dialogs (same border/shadow/radius/animation language) in both light and dark mode. `Select`'s props are unchanged for every existing call site.

### Patch Changes

- 291d466: Dashboard polish from testing feedback: recent sends now show which newsletter, item/recipient counts, and outcome per entry (reusing the same Send History status logic as the Newsletters page) instead of just a status badge and timestamp; the setup checklist collapses to a small "Setup complete" summary once every required step is done, expandable again to double-check anything, instead of either vanishing or staying full-size forever; the stat tiles (Sources/Recipients/SMTP Profiles/Newsletters) now use per-tile accent-colored icon chips, a hover lift, and a secondary metric where one is meaningful (open sources needing attention, recipient group count, active newsletters); the checklist and Recent sends cards sit side by side on wide screens instead of stacking narrow and leaving the right side of the page empty; and the destructive/warning/success Badge text colors were adjusted to clear WCAG AA contrast against their tinted backgrounds in both themes.
- ac67cff: Expand the template editor's block library beyond the previous three generic blocks (Header, Footer, Media List) so it's actually discoverable: six new "content-kind" preset blocks (Movies, TV episodes, TV seasons, Books, Audiobooks, Games) let a user drag in a ready-to-go section for a specific *arr media kind instead of dragging the generic Media List and then hunting for its Content type trait afterward — each preset is just the existing Media List component with that trait pre-set, not a second implementation. Also add two standard newsletter-builder primitives the library was missing entirely: a Divider (`mj-divider`) and a Spacer (`mj-spacer`). The block panel is now organized under "Layout" (Header, Footer, Divider, Spacer) and "Content" (Media List and its six presets) category headers instead of one flat, unlabeled list.

  Also fixes a real bug surfaced while verifying the new preset blocks against the actual MJML compile pipeline (not just the editor canvas): the Media List component's exported `<table>` markup sat directly under `<mj-column>` with no `<mj-raw>` wrapper, so MJML's compiler silently dropped it (no thrown error under "soft" validation) — meaning the _existing_, already-shipped Media List block rendered its section as empty in a real compiled/sent newsletter despite looking correct in the editor. This affects every content type, not just the new presets, and is fixed alongside them since it shares the same `toHTML()` code.

- 2b050c7: Add a proper "Page not found" screen (with a link back to the Dashboard) for unknown routes, replacing the blank content area you'd get from mistyping a URL like `/smtp-profiles` instead of `/smtp`. Also fix the first-admin signup form only flagging the Password field when submitted empty — Name and Email now get the same red-border-and-inline-message treatment when they're missing too.
- 4aa2379: Restyle the Send History list on the newsletter card so each send-run reads as a distinct, scannable row instead of plain wrapped text: a status icon (matched to the existing badge colors), the timestamp and outcome badge on one line, item/recipient counts and any error message below, all inside a bordered row. Failed and partially-failed sends get a red left accent and tinted background so problems stand out without reading every row. No changes to what data is fetched or when it refreshes.
- 2d6dbc9: Redesign the sidebar's bottom "about" area (version, GitHub links, author, license, site) as a compact bordered mini-card instead of stacked plain text. The version now shows as a small badge, and the "Jeremy Shields · GPLv3 · scootr.ca" attribution moves behind a keyboard-accessible Info popover (built on Radix Popover) so the footer reads as one deliberate row rather than an afterthought, in both the desktop sidebar and the mobile nav sheet.
- b74e7bb: Simplify the SMTP profile Add/Edit dialog's port and encryption copy. Based on direct user testing feedback, the two-sentence paragraph explaining STARTTLS vs. implicit TLS under the "Use implicit TLS" toggle assumed email-server knowledge most self-hosters don't have. It's replaced with a "Port & encryption" section containing a compact, always-visible reference (587 = STARTTLS, 465 = implicit TLS, 25/2525 = usually unencrypted) and a one-line hint under the toggle, both wired up with `aria-describedby` for accessibility. The toggle's behavior (including auto-defaulting on for port 465) is unchanged.
- fcdd37e: Sources page polish from testing feedback: each source kind now shows its service's own logo (Tautulli, Plex, BookLore, BookOrbit, Grimmory, Audiobookshelf, and RomM) next to its kind label in the sources list and in the Add/Edit dialog's Source type picker, bundled locally rather than hotlinked; and the OPDS username/password fields for the BookLore-family sources (BookLore, BookOrbit, Grimmory) now have a plain-language hint explaining that OPDS is just the login for that app's own web reader, not a separate API key.
- 9f184d3: Fix five usability bugs in the template editor: GrapesJS's default panel buttons (Open Blocks, Settings, Layers, etc.) rendered as blank squares because their built-in icons depend on Font Awesome, which this app never loads; the editor's selection/active-state accent showed GrapesJS's own stock orange (from the grapesjs-mjml plugin's custom theme) instead of the app's Bloom pink; clicking the Media List block's preview card selected an inner generic child instead of the block itself, hiding its real Content type/Sort/Number of items traits behind an unlabeled "select parent" step; the Move up/down toolbar buttons rendered as thin unicode arrows next to GrapesJS's bold icons and silently no-opped at the top/bottom of a list with no feedback; and the editor had no unsaved-changes protection at all, so a refresh or the page's own Back button silently discarded in-progress work.
- af3bf57: Consolidate the admin CRUD pages (Sources, Recipients & Groups, SMTP Profiles, Newsletters, Templates) onto a shared `ListRow` component instead of five hand-rolled row layouts that had drifted apart in spacing, hover treatment, and how metadata badges sat next to a row's name. Every row now uses the same leading-icon/primary/secondary/actions shape and the same responsive header layout (stacked on mobile, side-by-side from `sm:` up), so moving between pages no longer shows subtly different row heights or gaps. Also dedupes the identical `ConfirmDelete` inline prompt that Recipients and Templates each defined on their own into a shared `ConfirmDeleteButton`. No page's behavior, click targets, or `aria-label`s changed — this is a visual/structural consolidation only.

  Also gives Recipient Groups an Edit dialog (previously groups could only be added and deleted, so fixing a typo in a group's name meant losing its members by recreating it). It mirrors Recipients' own Edit dialog and reuses the `PATCH /recipient-groups/:id` server route that already existed for it.

## 0.5.0

### Minor Changes

- d5673c5: Give the Media List builder block real poster/cover-art and metadata (runtime, page count, audiobook duration, platform, rating), expand its content-type picker to all six adapter media kinds (movies, TV episodes, TV seasons, books, audiobooks, games), and add real, non-drag Move up/down buttons to every component's toolbar in the template editor.
- dc52fb4: Add a simple Daily/Weekly/Monthly schedule picker (with a raw-cron "Advanced" fallback) and a timezone selector to the newsletter Add/Edit dialogs, plus a new Edit dialog so a newsletter's schedule, lookback window, subject template, and SMTP profile can be changed after creation without recreating it.

### Patch Changes

- d9b6881: Give each source kind a distinct icon on the Sources page and show its friendly label (e.g. "BookOrbit") instead of the raw adapter id (e.g. "bookorbit").

## 0.4.6

### Patch Changes

- d5a8c93: Add a way to edit your own display name and change your password from the admin UI — previously there was no way to do either without direct database access. A new "Edit profile" button next to the sidebar's user info opens a dialog for both; changing the password requires the current password, and accounts that sign in via SSO (no local password) get a clear error if they try.

## 0.4.5

### Patch Changes

- e7f8671: Polish the sidebar's project links: the "view on GitHub" link now uses an actual GitHub mark instead of a generic folder icon, and the star link is a filled, coloured star instead of an outline in the same muted grey as everything else. The scootr.ca globe icon is replaced with a plain attribution line below ("Jeremy Shields · GPLv3 · scootr.ca"), which also corrects an earlier draft that had mislabeled the project's license as AGPL — LatestArr is GPLv3.

## 0.4.4

### Patch Changes

- 1f54bab: Add the ability to edit an existing Recipient, SMTP Profile, or Source connection instead of having to delete and re-create it to fix a typo or rotate a credential. Recipients gain email editing (previously only display name and active/inactive were editable). Sources gain a `PATCH /api/sources/:id` endpoint (previously the only mutations were create/delete/test). Credential fields on Sources and the username/password on SMTP Profiles are never pre-filled (they're not returned decrypted) — leave them blank to keep the stored value, or fill in every credential field for that source kind to replace them all at once.

## 0.4.3

### Patch Changes

- c547058: Fix SMTP connections silently failing with an OpenSSL "wrong version number" error on providers like Dreamhost. The "Use TLS" toggle defaulted on regardless of port, which makes the mailer attempt implicit TLS (wrapping the socket in TLS immediately) — but port 587 (the form's own default) is a STARTTLS port, which expects a plain connection that upgrades to TLS after the initial handshake, not implicit TLS. Sending an implicit-TLS handshake to a STARTTLS-only port fails immediately. The toggle (relabeled "Use implicit TLS (port 465)") now defaults based on the port entered and only overrides that guess once changed manually, and the mailer now sets `requireTLS` when not using implicit TLS so a STARTTLS upgrade failure surfaces as a clear error instead of silently falling back to an unencrypted connection.

  Also fix the Docker container/project name inheriting whatever directory `docker-compose.yml` happens to live in (e.g. `test-latestarr-latestarr-1`) — `docker-compose.yml` now pins its own project and container name to `latestarr` regardless of the checkout's folder name.

## 0.4.2

No changes in this release.

## 0.4.1

No changes in this release.

## 0.4.0

### Minor Changes

- 6c2f604: Make the GrapesJS template builder keyboard-operable. Previously the block panel, layer manager, and every other builder panel button were unreachable by Tab (GrapesJS renders them as plain `<span>`s with no tabindex), and blocks could only be added by dragging — a keyboard-only user had no way to open the builder's panels or add a block to a newsletter layout at all. Panel buttons and blocks are now focusable and Enter/Space-activatable, and every block gets a non-drag "click to add" fallback (appends to the end of the canvas), matching what GrapesJS's own docs recommend for this exact gap.
- a097e99: Add an unauthenticated `GET /api/version` endpoint, and show the running version plus links to the GitHub repo (view + star) and the author's site in the admin sidebar. Also make the docker-compose host port configurable via a `PORT` env var, for anyone whose default `3000` collides with another running service.

## 0.3.0

### Minor Changes

- 69c5e61: Replace the placeholder dashboard with a real setup checklist (connect a source, add recipients/a group, configure SMTP, optionally build a template, create a newsletter), live stats, and recent send history once setup is complete. Added a `docker-compose.yml` and `.env.example` so self-hosters have an actual quick start instead of a bare Dockerfile.

## 0.2.0

### Minor Changes

- 05c9f01: Rebrand from the original teal/cyan accent to "Bloom," a rose accent chosen to stand apart from the blue/teal/purple already common across the self-hosted media ecosystem (and from Plex's own orange). Along with it:

  - The light theme's neutrals move from stark white to a warm, rose-tinted scale, with a softer tinted shadow replacing the previous flat `shadow-sm` on every card, and a hover lift + shadow on primary buttons.
  - Status badges gain an opt-in `dot` prop (a small pulsing indicator, respecting `prefers-reduced-motion`) — used on the Sources screen's "Connected" status, the one genuinely live indicator in the app.
  - The logo mark changes from a double-chevron to an envelope with a spark, reading as "a newsletter just arrived" rather than a generic up-trend glyph.
  - The "LatestArr" wordmark specifically now renders in Newsreader, a serif built for reading/publication contexts, while every other heading and all body/UI text stays on the default sans stack.

- 77623d0: Add the Tailwind v4 + Radix + shadcn-style design system foundation for the admin WebUI: dark-mode-first theme with a teal/cyan brand accent and light-mode toggle, an original logo/favicon, base components (Button, Card, Switch, Input, Label, Separator, Sheet), a reusable settings-row pattern for clear control/label relationships, and a responsive app shell (sidebar nav on desktop, hamburger drawer on mobile) replacing the placeholder UI.
- f253894: Add the admin WebUI's authentication flow: a first-run setup screen to create the initial admin account, a login page (local credentials, plus a "Continue with SSO" option when OIDC is configured), session-aware route protection that redirects unauthenticated visitors to sign in, and a logout control. Adds a small `GET /auth/providers` endpoint so the frontend can detect whether OIDC is enabled and whether the initial admin account has been created yet.
- a55c7cf: Add the drag-and-drop newsletter builder: a GrapesJS-based editor (`/templates/:id/edit`, code-split so its ~700kB isn't shipped to every page) with a curated MJML block set plus a custom block library — Header, Footer, and a dynamic Media List block. Media List is the one genuinely dynamic block: a user configures it entirely through three Traits (Content type, Sort, Count) with no HTML/CSS knowledge required, and it exports as a `{{#mediaList ...}}` Handlebars block helper that the server's render pipeline resolves against real item data at send time — including a "most watched" sort backed by the Tautulli `fetchPopularItems` capability added in an earlier release. The Template API now accepts `compiledMjml` on create/update so the builder's export can be persisted alongside the reusable `designJson` project data.
- 4e26ca7: Add the Newsletters admin screen: create newsletters, toggle enabled, link/unlink sources and recipient groups, trigger a manual send, and view send history — the last of the four Phase 3 admin CRUD screens.
- d19e9e9: Add the Recipients admin screen: manage recipients (add, toggle active/inactive, delete) and recipient groups (add, delete, and manage membership by adding/removing existing recipients), wired to the existing /recipients and /recipient-groups API.
- dbe0fc8: Add the SMTP profiles admin screen: add a profile, test its connection, send a test email, and delete it, wired to the existing /smtp-profiles API.
- d1f0de8: The Sources admin screen no longer hardcodes "Tautulli" as the only connectable source type. It now fetches the list of registered adapter kinds from a new `GET /sources/kinds` endpoint and lets users pick any of them (Tautulli, Plex, BookLore, BookOrbit, Grimmory, Audiobookshelf, RomM), showing the right credential fields (API key, token, or OPDS username/password) for whichever kind is selected.
- 52a8f0c: Add the Sources admin screen: list connections with their status, add a new Tautulli source, test a connection, and delete a source — the first of the Phase 3 admin CRUD screens.
- f90146b: Add a Templates admin screen (list, create, delete) backed by the existing Template CRUD API. Each template shows whether it's been through the drag-and-drop builder yet ("Designed" vs "Not yet designed") — the builder itself, and editing a template's design, lands in a later PR.
- 2b58d0c: Wire newsletters to templates: the Newsletters admin screen now has a Template picker (set at creation, or changed/unset on an existing newsletter) with a direct link into the GrapesJS builder for the linked template. The Newsletter CRUD API accepts `templateId` on create and update (including explicit `null` to unlink). This completes the newsletter builder feature end-to-end — a newsletter can now actually use a custom-designed template for its sends.

### Patch Changes

- c9d59fc: Wire `jest-axe` into the test suite and add automated accessibility checks against every admin page's list, empty, and dialog states, plus Login, Setup, and Dashboard. This caught a real, app-wide issue: `CardTitle` rendered as `<h3>` while every page places it directly under its own `<h1>` with no `<h2>` in between, skipping a heading level. Fixed by rendering `CardTitle` as `<h2>`, which is correct everywhere it's used (a page nesting it under its own `<h2>` section heading just ends up with sibling `<h2>`s, which is still valid).
- 646d74b: Serve the built admin WebUI directly from apps/server in production, so the Docker image is usable end-to-end instead of API-only. Every backend route now lives under `/api` so it can never collide with a client-side route of the same name (e.g. `/sources` the admin page vs. `/sources` the endpoint) now that both are served from one origin.
