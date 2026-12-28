# @latestarr/db

## 0.14.0

### Minor Changes

- [#556](https://github.com/jshields-ca/LatestArr/pull/556) [`9338c29`](https://github.com/jshields-ca/LatestArr/commit/9338c290441947865e64e2e4dd984223d0a94247) - **New:** a newsletter can have its own **From address** ([#491](https://github.com/jshields-ca/LatestArr/issues/491)), next to its From name and Reply-to under **Delivery**. Only admins can change it. It has to be at the email server's domain, so it stays covered by your SPF, DKIM and DMARC setup. To send from another domain, turn on **Allow any From address** under the email server's **Sender identity**. Leave it off unless that server is set up to send for that domain. The field warns you when an address will land in spam or be refused.

  **Updated:** a send that the mail server refused because of its From address now says so, and points to the newsletter's From address.

  <details><summary>Technical details</summary>

  - New `smtp_profiles.allow_any_from` column (migration 0017, default off), set through `POST`/`PATCH /api/smtp-profiles` as `allowAnyFrom`.
  - `senderIdentity.fromEmail` is checked on `POST /api/newsletters` and `PATCH /api/newsletters/:id` only when it changes. It needs the admin role (otherwise 403), a chosen email server, and the email server's domain unless that server has `allowAnyFrom` (otherwise 400, with what to do). An address saved before this release keeps sending and saving other fields doesn't touch it, though the web app shows a deliverability warning. Anyone who can edit the newsletter can clear it, which goes back to the email server's address.
  - Domains are compared case-insensitively on the part after the last `@`. Subdomains count as different domains.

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

- [#548](https://github.com/jshields-ca/LatestArr/pull/548) [`66525a3`](https://github.com/jshields-ca/LatestArr/commit/66525a34f856ec17c07f514775017e8764e1accb) - **Updated:** The SQLite library (better-sqlite3) is now version 13. Nothing changes in how LatestArr stores or backs up data, and no action is needed.

  <details>
  <summary>Technical details</summary>

  - better-sqlite3 12.11.1 → 13.2.0 (bundled SQLite 3.54.1). Version 13 ships ready-built binaries for Linux (glibc and musl), macOS and Windows on x64 and arm64 inside the package, so installing it no longer downloads or compiles anything. It sets `"gypfile": false` to say so, but pnpm still ran `node-gyp rebuild` because the package was listed in `pnpm.onlyBuiltDependencies`. That failed in the Docker build, whose Alpine stage has no Python or compiler. better-sqlite3 now moves to `pnpm.ignoredBuiltDependencies`, so pnpm skips the build and the bundled binary loads at run time. The Dockerfile is unchanged, and the image gains no build tools. Supersedes [#468](https://github.com/jshields-ca/LatestArr/issues/468).

  </details>

## 0.13.3

No changes in this release.

## 0.13.2

No changes in this release.

## 0.13.1

### Patch Changes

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

## 0.13.0

### Minor Changes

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

## 0.12.8

No changes in this release.

## 0.12.7

No changes in this release.

## 0.12.6

No changes in this release.

## 0.12.5

No changes in this release.

## 0.12.4

No changes in this release.

## 0.12.3

No changes in this release.

## 0.12.2

No changes in this release.

## 0.12.1

No changes in this release.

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

## 0.11.2

No changes in this release.

## 0.11.1

No changes in this release.

## 0.11.0

### Minor Changes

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

- [#208](https://github.com/jshields-ca/LatestArr/pull/208) [`fae90c9`](https://github.com/jshields-ca/LatestArr/commit/fae90c9d32ce0bd94b337c0f8c8fb21ddb2ed2f0) Thanks [@jshields-ca](https://github.com/jshields-ca)! - **Improved:** A newsletter's intro, footer note, buttons, and font are now part of its design, set in the design editor where the live preview shows them. The newsletter's settings keep to what goes out, when, and to whom. When you upgrade, each newsletter's existing text, buttons, and font move into a design automatically, so every email looks exactly as before. A newsletter on Default with any of those set gets its own copy of Default, named after it.

  <details>
  <summary>Technical details</summary>

  Closes [#207](https://github.com/jshields-ca/LatestArr/issues/207) (part of [#199](https://github.com/jshields-ca/LatestArr/issues/199)).

  - Design settings gain `content: { intro, footerNote, ctas }` (up to 4 buttons, http(s) links only). The pipeline passes them to every template as `{{introText}}`, `{{footerNote}}`, and `{{#each ctas}}`, so code templates keep working. The Default design no longer takes a per-newsletter font.
  - `render/migrate-content-into-designs.ts` runs once at startup (flagged by the `migration.contentIntoDesigns` settings key). Newsletters sharing a design with different text get a copy each; newsletters with no text keep the original. The old `newsletters` columns stay unused for one release so you can roll back.
  - The newsletter API no longer accepts `emailFont`, `introText`, `footerNote`, or `ctas`. The design editor gets a "Text and buttons" section; Save waits until every button is complete, and half-finished buttons are left out of the preview.

  </details>

## 0.10.0

### Minor Changes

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

- [#148](https://github.com/jshields-ca/LatestArr/pull/148) [`832eebc`](https://github.com/jshields-ca/LatestArr/commit/832eebc286ee6a8116ced59e1ec58a32788f8108) Thanks [@jshields-ca](https://github.com/jshields-ca)! - **New:** Recent Sends history now shows exactly who a send went to and what it included, with a link to the actual rendered copy — not just aggregate counts.

  <details>
  <summary>Technical details</summary>

  `send_runs` gains two columns, set once rendering succeeds (independent of whether individual recipient deliveries later fail): `items_snapshot` (a lightweight `{title, kind}[]` JSON snapshot — the same set `item_count_included` has always counted, now also captured with titles) and `rendered_html` (the actual HTML that was sent, stored verbatim rather than re-rendered on demand, so it reflects exactly what a recipient received even if templates/sources changed since).

  Per-recipient detail already existed in `send_run_recipient_results` (populated by the send pipeline, but never exposed) — new `GET /newsletters/:id/send-runs/:runId/recipients` joins it with `recipients` for each row's email/displayName. New `GET /newsletters/:id/send-runs/:runId/html` serves the stored `rendered_html` directly as `text/html` (a link target, not a JSON-fetched value). The existing list endpoint (`GET /newsletters/:id/send-runs`) explicitly excludes `rendered_html` from each row — it can be tens to hundreds of KB and the list can return many runs at once.

  The newsletter History tab's send-run rows gain a "Details" toggle (only shown when there's something to show) that lazily fetches recipients and renders included-item badges, a per-recipient status list, and a "View a copy of this send" link to the raw HTML endpoint.

  </details>

## 0.9.0

No changes in this release.

## 0.8.0

No changes in this release.

## 0.7.1

### Patch Changes

- e4532fd: Bump better-sqlite3 (11 → 12.11.1) — the DB driver, and the last of the deferred major-version Dependabot pass. Runtime dependency, and a native module, so this carries the same "native module" build risk as before across platforms, not just app-level behavior.

  Landed on 12.11.1 rather than Dependabot's proposed 13.0.3: better-sqlite3 13 dropped Node 20 support entirely (`engines: {"node": ">=22"}`), which would break this repo's Node 20.x CI job — the same class of issue jsdom 30 had (see the earlier `bump-eslint-jsdom` changeset). 12.11.1 is the latest release that still supports Node 20.x through 26.x.

  - `packages/db/src/client.ts`'s usage (`new Database(path)`, `.pragma()`) and `migrate.ts`'s `drizzle-orm/better-sqlite3/migrator` are both stable, long-standing API surface — unaffected by the 11→12 bump.
  - `drizzle-orm`'s own peer range for `better-sqlite3` is `>=7`, so no drizzle-orm compatibility concern either.
  - The native module installs cleanly (`prebuild-install` resolved a prebuilt binary, no compile-from-source fallback needed) on this platform/Node combination.
  - `pnpm turbo run lint typecheck build test` is fully green (40/40 tasks) — `packages/db`'s own tests (WAL mode, foreign keys, migrations) pass, plus every server route test that touches the DB.
  - The actual cross-compile for the Docker image's `node:22-alpine` (musl libc) target isn't something this sandbox can validate directly (no Docker daemon available here) — that's what the PR's own CI "Docker build" job checks for real, same as every other bump in this batch.

- 51311b4: Bump eslint (9 → 10) and @eslint/js (9 → 10) across every package, and jsdom (25 → 29.1.1) in apps/web's test environment. Dev-tooling only, no runtime dependency changes.

  The Dependabot PRs for eslint/@eslint/js (#97, #105) failed CI with a stale, out-of-sync pnpm-lock.yaml on their branch — reproduced locally with a freshly regenerated lockfile and confirmed all 40 lint/typecheck/build/test tasks pass cleanly; `eslint-plugin-jsx-a11y`'s declared peer range hasn't caught up to eslint 10 yet, but it lints without error in practice.

  jsdom's own Dependabot PR (#104) proposed 25 → 30, but jsdom 30 dropped Node 20 support entirely (`engines: "^22.22.2 || ^24.15.0 || >=26.0.0"`), which broke this repo's Node 20.x CI job with `TypeError: webidl.util.markAsUncloneable is not a function` — a real Node-runtime incompatibility, not a lockfile issue. Landing on 29.1.1 instead (the latest jsdom release that still supports Node 20.19+) gets most of the version currency without dropping Node 20 CI support, which is a bigger call than a routine dependency bump.

- 73a6d37: Bump vite (6 → 8, apps/web only), vitest (4 → 5, every package), and @vitejs/plugin-react (4 → 6, apps/web only). Dev-tooling only, no runtime dependency changes.

  Bumped all three together since they're an interlocking build/test toolchain — vitest 5 pins a vite 6+ peer, and @vitejs/plugin-react needs to track the vite major it's paired with. `pnpm turbo run lint typecheck build test` is fully green (40/40 tasks, 189 server tests, 225 web tests); no config changes needed in `apps/web/vite.config.ts` or any `vitest.config`.

## 0.7.0

No changes in this release.

## 0.6.0

No changes in this release.

## 0.5.0

No changes in this release.

## 0.4.6

No changes in this release.

## 0.4.5

No changes in this release.

## 0.4.4

No changes in this release.

## 0.4.3

No changes in this release.

## 0.4.2

No changes in this release.

## 0.4.1

No changes in this release.

## 0.4.0

No changes in this release.

## 0.3.0

No changes in this release.

## 0.2.0

No changes in this release.
