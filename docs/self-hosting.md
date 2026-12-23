# Self-hosting LatestArr

> The friendly, step-by-step guides are at **[latestarr.app/docs](https://www.latestarr.app/docs)**. This file is the technical reference that ships with the code: every setting, default and command in one page.

From a fresh install to a first sent newsletter. The [README's Quick start](../README.md#quick-start) is the short version of steps 1–3.

## 1. Prerequisites

- **Docker**, with Compose or another way to run one container with a persistent volume (Portainer, `docker run`).
- **A 64-bit host:** `linux/amd64` or `linux/arm64`, such as Apple Silicon or a Raspberry Pi 4 or 5 on a 64-bit OS. 32-bit ARM isn't supported.
- **At least one source** LatestArr can reach: Tautulli, Plex, Jellyfin, Emby, a BookLore-family app, Audiobookshelf, RomM or Pley. See [Supported sources](../README.md#supported-sources).
- **An email server or provider** to send from. See [Deliverability](deliverability.md) for keeping digests out of spam.
- **For internet access only:** a reverse proxy with HTTPS. LatestArr itself only serves plain HTTP. See [Running behind a reverse proxy](#running-behind-a-reverse-proxy).

## 2. Configure

The [Quick start](../README.md#quick-start) downloads the latest release's `env.example` straight to `.env`. From a clone of this repository instead:

```bash
cp .env.example .env
```

Set **`ENCRYPTION_KEY`**, the only required setting. It encrypts the credentials LatestArr stores: source API keys and tokens, email server passwords and webhook URLs.

```bash
openssl rand -base64 32
```

Keep a copy somewhere other than `.env`, such as a password manager. Backups don't include it. Without it, those stored credentials can't be read and have to be entered again.

Everything else is optional. These are the settings most installs touch:

| Variable | Default | Set it when |
| --- | --- | --- |
| `WEB_ORIGIN` | `http://localhost:3000` | You open LatestArr at any other address. Password reset links, SSO sign-ins and newsletters' Unsubscribe links use it; at `localhost`, newsletters go without one. |
| `PUBLIC_URL` | `WEB_ORIGIN` | Recipients reach LatestArr at a different address from you, e.g. when [only the unsubscribe page is public](deliverability.md#publish-only-the-unsubscribe-page). Newsletters' Unsubscribe links use it. |
| `PORT` | `3000` | Port 3000 is taken on the host. Update `WEB_ORIGIN` to match. |
| `TZ` | `UTC` | You want the daily backup at 3:00 AM your time, e.g. `America/Winnipeg`. |
| `TRUST_PROXY` | off | LatestArr is behind a reverse proxy. See [below](#running-behind-a-reverse-proxy). |
| `BACKUP_PATH` | `/app/data/backups` | Backups should go to another disk or a NAS. See [Backups](#backups). |
| `LATESTARR_VERSION` | `latest` | You want to pin a version, e.g. `v0.12.0`. |
| `LOG_LEVEL` | `info` | You want more (`debug`) or less (`warn`) detail. See [Logs](#logs). |
| `LATESTARR_UPDATE_CHECK` | on | You don't want LatestArr to ask GitHub once a day whether a newer release is out: set it to `false`. See [What LatestArr connects to](#what-latestarr-connects-to). |
| `OIDC_*` | blank | You want SSO. See [Setting up OIDC/SSO](#setting-up-oidcsso). |

[`.env.example`](../.env.example) documents every variable.

**One `.env` for a whole stack?** Write any of these with a `LATESTARR_` prefix instead, such as `LATESTARR_ENCRYPTION_KEY` or `LATESTARR_PORT`, so they can't clash with another app's `PORT` or `TZ`. The prefixed name wins when both are set. This works with the provided `docker-compose.yml`. Inside the container, and with `docker run -e` or Portainer's **environment**, the names stay as listed.

## 3. Start the container

```bash
docker compose pull
docker compose up -d
```

- **The image:** `ghcr.io/jshields-ca/latestarr`. Every tagged release is published there for `amd64` and `arm64`, and Docker picks the right one. `:latest` is the newest release, not the newest commit.
- **What runs:** one container on port `3000`, with the SQLite database in the `latestarr-data` volume at `/app/data`. There's no separate database or cache to run.
- **Building it yourself** (contributors): `docker compose -f docker-compose.yml -f docker-compose.build.yml up -d --build` builds from [`docker/Dockerfile`](../docker/Dockerfile).

### Without Compose

```bash
docker run -d \
  -p 3000:3000 \
  -e ENCRYPTION_KEY="your-saved-key" \
  -v latestarr-data:/app/data \
  --restart unless-stopped \
  --name latestarr \
  ghcr.io/jshields-ca/latestarr:latest
```

Use the same `ENCRYPTION_KEY` every time you recreate the container.

### Portainer, or any one-file setup

To paste a stack into Portainer (**Stacks → Add stack → Web editor**), or anywhere else without the `.env` file, use this with your own key and address:

```yaml
services:
  latestarr:
    container_name: latestarr
    image: ghcr.io/jshields-ca/latestarr:latest
    ports:
      - "3000:3000"
    environment:
      ENCRYPTION_KEY: "paste-your-key-here"   # openssl rand -base64 32; keep a copy
      WEB_ORIGIN: "http://localhost:3000"     # the address you open LatestArr at
      TZ: "America/Winnipeg"                  # so the daily backup runs at 3:00 AM your time
    volumes:
      - latestarr-data:/app/data
    restart: unless-stopped

volumes:
  latestarr-data:
```

- **More settings:** any variable from [`.env.example`](../.env.example) goes under `environment` the same way.
- **Keeping the key out of the stack:** write `ENCRYPTION_KEY: ${ENCRYPTION_KEY}` and set it under **Environment variables** in Portainer.
- **Updating:** **Pull and redeploy** on the stack.

## 4. First run

Open `http://localhost:3000`, or wherever you've exposed it, and create the admin account. That form only appears while there are no users; add everyone else from the **Users** page.

The dashboard's setup checklist then walks through the same pages you'll use day to day:

1. **Connect a source.** Enter its credentials and two addresses, then use **Test connection** before saving:
   - **Base URL:** where LatestArr connects. It only has to work from LatestArr's server, so a local address is fine.
   - **Public URL** (optional): where recipients go when they click an item or a Where to watch button. Left blank, item links use the Base URL and there's no Where to watch button. **Tautulli** is the exception: its address isn't one recipients can use, so without a Public URL its items have no links. For Plex and Tautulli, `https://app.plex.tv` works for anyone you share your server with; no domain of your own is needed.
   - **Where to watch** (on **Edit**, for a source with more than one kind of content): the sections that show this source's button, in every newsletter. Turn off Books and Audiobooks on Jellyfin when your books live in BookOrbit, and only BookOrbit's button shows there. It doesn't change what newsletters read from the source. Turning off every section hides its button everywhere.
   - **BookLore, BookOrbit and Grimmory** use an OPDS account, not your normal sign-in. Create one in the app's settings, under OPDS. Audio-only items (e.g. BookOrbit audiobooks) show as audiobooks. To choose which of its libraries a newsletter reads, leave that OPDS account's sort order at **Recent**.
   - **Pley** has no API key for its own API, so LatestArr signs in with a Pley username and password (and the two-step code, if the account uses it) when you save, keeps only the sign-in Pley gives back, never the password, and signs it out when you delete the source. The sign-in lasts until it goes 90 days unused, or until that account's password changes or it signs out everywhere; then **Edit** the source and sign in again. Before each use, LatestArr has the server prove it's the one it signed in to, so it only works with Pley on the same network as LatestArr, or behind a reverse proxy there that passes on the original `Host`. Use an account that can see the libraries you want in newsletters; an administrator's can also import Pley's users as recipients.
     - **Or sign in on Pley's page**, when LatestArr has a public https address: **On Pley's page** under **Sign in** is picked for you when it can be used, and LatestArr sends you to Pley to allow it. LatestArr never sees the password, and its token can only read the libraries. This needs `WEB_ORIGIN` to be LatestArr's public `https://` address on a domain name with no port (Pley reads a small description LatestArr serves at `/api/pley/client.json` from the internet, and sends you back to `/api/pley/callback`), and Pley's administrator to turn on apps by other publishers under **Settings → Server → Apps**. Start it from LatestArr at that address. Pley asks again a year after you allow it, and ends the sign-in after 90 days unused; then **Edit** the source and choose **Sign in again on Pley's page**. User import needs the username and password sign-in.
   - **Audiobookshelf** podcast libraries add new episodes to a **Podcasts** section, which is off until you turn it on for a newsletter (on its **Sources**, turn on **Podcasts** next to **Includes** under the Audiobookshelf source). Each downloaded episode counts, and a design's **Group a show's new episodes** folds a podcast's episodes into one row. Audiobookshelf only lists episodes downloaded in the last 60 days, so a longer **Lookback** doesn't reach further back for podcasts.
2. **Add recipients and a group.** Add people one at a time, import your source's users, or [import a list](#importing-recipients). A newsletter sends to groups, not to individual people.
3. **Add an email server.** On the **Email servers** page, add your SMTP server and use **Send test email**. Set **From name** and **From email** as described in [Deliverability](deliverability.md).
4. **Choose a design** (optional). Duplicate the built-in **Default** and change it with a live preview, or use **Edit as code** for hand-written MJML (**Back to options** returns to the options it had, dropping code changes). Newsletters use Default until you choose another. **Most items per section** limits how many items each section shows; left blank, a section shows up to 100.
5. **Create a newsletter.** Choose:
   - its schedule, a simple one (**Repeats**) or a cron expression, and a timezone;
   - how many days back to look for new items (**Lookback**). LatestArr reads everything added in that window, up to 1,000 items per source (per library for Plex and Audiobookshelf), and logs a warning if a source reaches that;
   - its sources and recipient groups. **Plex and Tautulli for the same server can both be linked:** each new item is listed once, with Plex's details and links, and Tautulli adds **Most watched**. Two *different* servers reading the same files (Plex and Jellyfin, say) list each new item twice, unless you turn on **Show each item once across servers** under the newsletter's sources. That lists a film, episode or book once when both servers give it the same IMDb, TMDB, TVDB or ISBN, keeping the copy from the source listed first. Episodes also match on their show's IDs with the same season and episode number, which costs a request or two per source each time. Items without those IDs (music, podcasts, games, and anything a server hasn't matched) are still listed from both;
   - which **libraries** it reads from each source: **All libraries**, or **Only these** to leave out ones your recipients can't see, such as a 4K copy or a library you keep to yourself. With **Only these**, a library added later stays out until you tick it. Libraries left out on a Plex server are left out of its Tautulli too, and of **Most watched**. If one of the two can't be reached to check which server it reads, the send fails and alerts, as when a source fails, rather than going out without it. For a BookLore, BookOrbit or Grimmory source, **Only these** reads each chosen library's own OPDS catalog, which lists newest first only while the OPDS account's sort order is left at its default, **Recent**;
   - optionally, a design, a [subject](#subject-variables), and a **From name** and **Reply-to** of its own (under **Delivery**). Admins can also set a **From address** at the email server's domain ([more](deliverability.md)). Left blank, the email server's are used. Unsubscribe requests by email go to the Reply-to, so use an address someone reads.

   **Preview** shows the next issue and can **Send test** to one address. **Send now** sends to everyone straight away.
6. **Get failure alerts.** See [Failure alerts](#failure-alerts).
7. **Add another admin**, so someone can reset your password if you forget it. See [Locked out?](#locked-out).

### Importing recipients

On the **Recipients** page, **Import** takes a pasted list, a CSV, or an Excel file (`.xlsx`, first sheet only; `.xls` isn't supported). **Download a template** gives you a starting file. Up to 1,000 rows at a time.

- **With a heading row,** columns are matched by name, in any order and ignoring case:
  - email (required): `Email`, `E-mail` or `Email address`;
  - name: `Name`, `Full name` or `Display name`;
  - groups: `Groups` or `Group`, with several separated by `;`.

  Other columns are ignored.
- **Without headings,** use one person per line: `jane@example.com`, `jane@example.com, Jane`, or `Jane <jane@example.com>`.

**Review** shows the result before anything is saved: new people, changed names, groups to create and join, and skipped rows with the reason. Groups are matched by name and created if missing. An import never removes anyone from a group.

**Undo last import** is available for 24 hours, or until the next import. It removes the people and groups the import added, takes people out of groups it added them to, and restores names it changed. Anything changed since is kept, and Undo tells you what.

### Changing several recipients at once

The **Recipients** table shows each person's groups, and the menu beside the search box narrows the list to one group or to people in no group.

Tick the box on each row you want, or the box in the table's heading for everyone on the page. With more than one page, **Select all** then takes in everyone who matches the search and group filter. The buttons that appear above the table apply to everyone ticked:

- **Make active** and **Make inactive** switch them on or off. An inactive person stays in their groups but is skipped by every send. Being inactive isn't kept if they're deleted and added again.
- **Mark unsubscribed** is for people who asked to stop. Unlike inactive, it's kept even if they're deleted and added again, and only they (from their link) or an admin can undo it. See [Unsubscribing](deliverability.md#unsubscribing).
- **Add to group** and **Remove from group** ask which group.
- **Delete** asks first and says how many. It can't be undone.

Each is one change, recorded as one line on the **Logs** page.

### Subject variables

A subject can include these variables, filled in on each send in the newsletter's timezone:

| Variable | Example |
| --- | --- |
| `{newsletter}` | the newsletter's name |
| `{date}` | September 29, 2026 |
| `{shortDate}` | Sep 29 |
| `{period}` | Sep 22 – 29, 2026 |
| `{month}`, `{year}` | September, 2026 |
| `{count}` | 12 (new items) |
| `{counts}` | 8 movies, 4 episodes |

Dates and counts follow the design's date order (in **Title, dates and counts**) and section names (in **Sections**): with the day first, `{date}` is 29 September 2026 and `{period}` 22 – 29 Sep 2026, and a section renamed Films counts "8 films".

For example, `{count} new from {period}`. **Insert a variable** adds one, and the line under the field previews the next subject. A misspelled variable is refused when you save. A blank subject uses the newsletter's name.

## Running behind a reverse proxy

LatestArr serves plain HTTP on port 3000. Put a reverse proxy in front of it for HTTPS (Caddy, nginx, Traefik, or your platform's ingress), and:

1. **Pass the original `Host` header through.** LatestArr only accepts sign-ins and changes when the browser's address matches the `Host` it receives (its CSRF check). If the proxy rewrites `Host`, every sign-in fails with "Cross-origin request rejected". Caddy and Traefik keep it by default; nginx needs `proxy_set_header Host $host;`.
2. **Forward the client's address and protocol** with `X-Forwarded-For` and `X-Forwarded-Proto`. Most proxies do by default.
3. **Set `TRUST_PROXY=true`.** LatestArr then reads those headers, so:
   - the session cookie is marked `Secure`;
   - sign-in limits and the Logs page see each person's own IP, not the proxy's.

   Leave it unset when nothing sits in front of LatestArr. Otherwise anyone could fake their IP with a header and get round the sign-in limit.
4. **Set `WEB_ORIGIN`** to the `https://` address people use. Password sign-in doesn't depend on it, but SSO, password reset links and newsletters' Unsubscribe links do.

Caddy:

```
newsletter.example.com {
    reverse_proxy localhost:3000
}
```

nginx (inside your `server { ... }` block for HTTPS):

```nginx
location / {
    proxy_pass http://localhost:3000;
    proxy_set_header Host $host;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto $scheme;
}
```

## Exposing LatestArr to the internet

LatestArr is built to be reachable from the internet. Your part:

- **Always use HTTPS,** through a [reverse proxy](#running-behind-a-reverse-proxy) with `TRUST_PROXY=true`. Never publish port 3000 directly.
- **Use strong passwords, or SSO.** Passwords need at least 12 characters. Sign-in allows 10 attempts a minute per IP, and failed attempts show on the Logs page.
- **Keep `ENCRYPTION_KEY` secret and backed up.**
- **Keep LatestArr updated.** Security fixes only go into the latest release; see [SECURITY.md](../SECURITY.md).

What LatestArr does:

- **Sign-in required everywhere** except signing in and out (including SSO), first-run setup, password reset by email, and the version and health checks. A test checks every route, so a new one can't be left open by accident.
- **Sessions** are random tokens, stored hashed, in `HttpOnly`, `SameSite=Lax` cookies. Deactivating a user or resetting their password signs them out everywhere.
- **CSRF protection:** changes are only accepted from LatestArr's own pages. Responses carry a strict Content Security Policy and other security headers.
- **Temporary passwords** can only be used to choose a new one.
- **Non-root:** the container runs as the unprivileged `node` user.
- **No leaks in errors or logs:** server errors are logged in full but never sent to the browser, and passwords, API keys and tokens are never logged.
- **Limits on sources:** requests time out after 30 seconds and images are capped at 20 MB, so a broken or hostile source can't hang a send.

### What LatestArr connects to

LatestArr only connects out to what you set up, plus one check of its own:

- **Your sources** (Plex, Jellyfin, Tautulli and the rest), to read what's new, and the poster and cover images they point to.
- **Your email servers**, to send newsletters, tests and alerts.
- **Your webhooks**, for failure alerts, if you set any.
- **Your SSO provider**, if you set one up.
- **GitHub's API, once a day,** to see whether a newer release is out. It's one request for the latest release, with nothing about your install in it: no version and no ID. GitHub sees the server's IP address, as it does when Docker pulls the image. Only admins see the answer, as **Update available** at the foot of the sidebar, or **Security update** with a banner on the dashboard when the release fixes a security problem. Turn it off under **Settings**, or set `LATESTARR_UPDATE_CHECK=false`, which wins over the setting. Either way, no request is made. The compose file only passes in the settings it lists, so a compose file from before 0.13.2 needs this line under `environment:` first:

  ```yaml
  LATESTARR_UPDATE_CHECK: ${LATESTARR_UPDATE_CHECK:-}
  ```

  To check it took, recreate the container (`docker compose up -d`): `docker logs latestarr` shows "Update check is off", and the dialog behind the version at the foot of the sidebar says so too.

**Internal addresses are allowed on purpose.** Sources, email servers and webhooks are usually on your own network, so admins can point LatestArr at internal addresses, and **Test connection** shows whether they answer. Give admin accounts only to people you trust with your network.

## Setting up OIDC/SSO

LatestArr works with any standard OIDC provider, using PKCE. It's been used with Authelia, Authentik and Keycloak. Register a confidential client with your provider, then set:

| Variable | Value |
| --- | --- |
| `OIDC_ISSUER` | The provider's issuer URL. `<issuer>/.well-known/openid-configuration` must be reachable. |
| `OIDC_CLIENT_ID`, `OIDC_CLIENT_SECRET` | From the client you registered. |
| `OIDC_REDIRECT_URI` | `<your WEB_ORIGIN>/api/auth/oidc/callback`, registered with the provider as an allowed redirect URI. |
| `OIDC_SCOPES` | Optional. Defaults to `openid profile email`. |

Password sign-in stays available alongside SSO.

- **Letting someone in with SSO:** add them on the **Users** page with the email their provider uses, and leave the password blank. Their first SSO sign-in links to that account if the provider marks the email as verified (`email_verified`). SSO never creates accounts by itself.
- **Linking an existing account:** sign in with your password, select your name in the header, choose **Your account**, then **Link SSO**. This works whatever email the provider has, verified or not. **Unlink SSO** is there too, for accounts that also have a password.
- **Signing in from another address,** such as the LAN IP: your provider always returns you to `OIDC_REDIRECT_URI`, so **Continue with SSO** first moves you to that address, and you're signed in there.
- **If SSO doesn't sign you in,** the sign-in page says why, and the Logs page has the detail, for example an unverified email, or no account with that email.

## Users

The **Users** page lists everyone who can sign in, with their role. Only admins can open it.

| Role | Can |
| --- | --- |
| **Viewer** | See newsletters, designs, previews, send history (without recipients' addresses), and which sources are connected. Can't change anything. |
| **Editor** | Everything a viewer can, plus create, edit and delete newsletters and designs, send newsletters and tests, and manage recipients and groups. |
| **Admin** | Everything, including sources, email servers, users, settings, backups and logs. |

Pages and buttons a role can't use are hidden, and the server refuses those requests too. On the Users page you can:

- **Add a user** with a role (viewer unless you choose otherwise) and a temporary password you give them yourself. They choose their own password at first sign-in. Leave the password blank for SSO-only users.
- **Change a role.** It applies from their next click, without signing in again.
- **Reset a password** to a new temporary one. This signs them out everywhere.
- **Deactivate** someone to sign them out and block sign-in, or **reactivate** them later.
- **Delete** a user. Designs they made are kept.

You can't deactivate, delete or change the role of your own account, and the last active admin can't be removed. Change your own name or password on [Your account](#your-own-settings).

## Settings

Admins can change settings for the whole install on the **Settings** page, under **System** in the sidebar. Settings that are only yours are on [Your account](#your-own-settings).

- **Alerts:** hear about failed sends and backups. See [Failure alerts](#failure-alerts). They had their own page, **Notifications**, before 0.14.0.
- **System email:** the email server for password reset links. It used to be on the Email servers page.

- **Stay signed in for:** how long before people have to sign in again. The default is 30 days, and it can be set from 1 to 365. A change applies to new sign-ins.
- **Keep send history:** how long to keep who got each send and what was in it. The default is forever, or choose from 30 days to 5 years. Older sends are deleted when you save and once a day after that. Each newsletter's latest send is always kept.
- **Check for new releases:** see [What LatestArr connects to](#what-latestarr-connects-to). If `LATESTARR_UPDATE_CHECK` is set, it wins, and the switch is locked and says so.

Each change is recorded on the **Logs** page with who made it. Settings that decide who LatestArr trusts (`ENCRYPTION_KEY`, `WEB_ORIGIN`, `TRUST_PROXY`, `PUBLIC_URL`, `OIDC_*` and the rest) stay in the environment only, so a stolen admin session can't change them.

## Your own settings

Everyone can change their own settings on the **Your account** page. Open it from your name in the header, or from the foot of the menu on a phone. They're saved to your account, so they follow you to any browser you sign in on.

- **Profile and password:** your display name, password and SSO link. A new password signs you out everywhere else.
- **Display:** the theme (dark, light, or match your device), the time zone dates are shown in, and a 12-hour or 24-hour clock. These only change how the app shows dates to you. Each newsletter keeps its own time zone for sending.
- **Update notices** (admins): turn off the notice when a new release is out. A security release is still shown. Hiding a notice until the next release also holds in every browser.
- **Sign-ins:** each browser or device you're signed in on, when it was last used, and the address it signed in from. Sign out one you don't recognize, or choose **Sign out everywhere else**, then change your password.

## Locked out?

Forgotten your password? From the easiest fix to the last resort:

1. **Ask another admin** to use **Reset password** on the **Users** page. You get a temporary password and choose your own at your next sign-in.
2. **Use "Forgot password?"** on the sign-in page. It emails a link that works once, for 30 minutes. It only appears when:
   - an admin has chosen a **System email** server under **Settings**;
   - `WEB_ORIGIN` matches the address you use. If it doesn't, the links would be broken, and Settings says so.

   The page gives the same answer whether or not the email has an account, and sends an account at most one email every couple of minutes.
3. **Run the recovery command on the server.** It works without email. Running commands on the host already means you control the install, so that's the proof of ownership.

   ```bash
   docker exec -it latestarr node dist/cli.js reset-password --email you@example.com
   ```

   It asks for the new password twice, without showing it. It then signs that account out everywhere and reactivates it if it was deactivated. Nothing secret is printed, and it's recorded on the Logs page.
   - **From a script:** `printf %s "$PASSWORD" | docker exec -i latestarr node dist/cli.js reset-password --email you@example.com --password-stdin`
   - **Forgotten the email?** `docker exec -it latestarr node dist/cli.js list-admins`

**Signing in with SSO?** Reset your password with your SSO provider. If the provider is down, the recovery command can give your account a password.

## Logs

The **Logs** page shows recent server activity, newest first. Expand an entry to see its details. It includes:

- every newsletter send (manual, scheduled, or caught up after downtime) and how many people it reached;
- recipients that couldn't be delivered to, and sources that couldn't be reached;
- sign-ins and failed sign-ins;
- changes to newsletters, recipients and settings, with the person who made them.

The same lines go to `docker logs latestarr`. The page keeps the latest 500 entries in memory, so it starts empty after a restart.

`LOG_LEVEL` sets the detail: `info` (the default), `debug` (adds per-source item counts for each send) or `warn` (problems only). Passwords, API keys and email contents are never logged.

## Failure alerts

Under **Settings**, **Alerts** can tell you when:

- a scheduled send fails, including a newsletter that can't send at all;
- a scheduled send only reaches some recipients;
- a backup fails, scheduled or manual.

All three are on by default, but nothing is sent until you turn on a destination: email through one of your email servers, a webhook (Discord, Slack, ntfy, Apprise or generic JSON), or both. **Send test alert** checks them before you rely on them.

- **Send now doesn't alert,** since you see its result yourself.
- **At most one alert an hour** per newsletter, and one an hour for backups.
- **Prefer a webhook** if you can. When the mail server is the problem, an email alert can't get through either.

## When a send doesn't reach everyone

**To see why a send failed,** open the newsletter's **History** (or click **Last send** on its row) and choose **Details**. Each person who didn't get it shows the reason, in plain words with the mail server's own message under it. When everyone failed for the same reason, such as an email server that refused the connection, it's said once at the top.

A newsletter row also warns when it **won't send**: no email server, no sources, or nobody active in its recipient groups.

**If LatestArr stops mid-send** (a crash, a restart or an upgrade), it closes that send when it next starts:

- The newsletter's **History** shows who got it. The send is marked partly sent, or failed if nobody got it, and you're alerted.
- It isn't resent automatically. Missed-send catch-up counts it as that period's send, so nobody gets a duplicate.

**Send to the rest** finishes a partly sent newsletter, whatever the cause: LatestArr stopped, the mail server turned some people away, or a rate limit cut it off. Open the send's **Details** in **History** and choose it.

- **What it sends:** the same email, with the same items, subject and images.
- **Who gets it:**
  - only people who didn't get it, including failed deliveries, for example after you fix an SMTP setting;
  - anyone added to the newsletter's groups since;
  - not anyone deactivated since.

  The confirmation shows how many people, and who.
- **The result:** their results are added to the same send, which counts as sent once everyone has it.
- **Who can use it:** editors and admins. Each use is logged.
- **Which send:** only the newsletter's latest send, while it's no older than the newsletter's **Include items added in the last** days. After that, use **Send now**.
- **One possible duplicate:** if LatestArr stopped mid-send, the person it was sending to at that moment may have got the email without it being recorded.
- **Storage:** LatestArr keeps each newsletter's latest send's images so it can send them again. They're removed when the next send goes out.

## Backups

By default, LatestArr backs up its database every day at 3:00 AM and keeps the last seven. The time is in `TZ`, or UTC if that's unset. On the **Backups** page (admins only) you can change the schedule and what's kept, **Back up now**, and download or delete backups. **Restore steps** beside a backup shows the commands to restore that one.

- **One `.zip` file each,** named like `latestarr-backup-20260929T030000Z-v0.12.0-scheduled.zip`. It holds the database and a `manifest.json`, with the version, time, item counts, and a fingerprint of your key, never the key itself.
- **Safe while running:** backups use SQLite's online backup and pass SQLite's integrity check before they're kept. A failed backup shows on the Backups and Logs pages, and alerts you if you've turned that on.
- **Retention:** keep the latest _N_, or the newest from each of the last few days, weeks and months. Old backups are only removed after a new one succeeds, and the newest is always kept.
- **Before upgrades:** a new version backs up first, the first time it starts on your database ("Before upgrade"). The last three of those are kept regardless of retention.

**Where they go.** By default `/app/data/backups`, on the same volume as the database, so one failed disk takes both. To keep them elsewhere, mount another disk or a NAS share and set `BACKUP_PATH`:

```yaml
services:
  latestarr:
    environment:
      BACKUP_PATH: /backups
    volumes:
      - latestarr-data:/app/data
      - /mnt/nas/latestarr-backups:/backups
```

LatestArr's `node` user (UID 1000) must be able to write there. The container sets that up when it starts, where the filesystem allows. If it can't, a backup fails with an error naming the folder, linked to [how to fix it](https://www.latestarr.app/docs/backups#cant-write).

**Keep `ENCRYPTION_KEY` separately.** Backups leave it out on purpose. Without it, a restored backup works, but its source and email server passwords and webhook URLs have to be entered again.

**Backups are sensitive.** They hold every recipient's email address and your send history. Only admins can download them, and each download is logged.

### Restoring a backup

The recovery command checks a backup and swaps it in the next time LatestArr starts. Your current database is kept beside it as `latestarr.db.before-restore-<time>`.

1. **Check it** (optional): `docker exec -it latestarr node dist/cli.js check-backup <file>`. This shows when it was made, by which version, what it holds, and whether it matches this server's `ENCRYPTION_KEY`.
2. **Restore it:** `docker exec -it latestarr node dist/cli.js restore <file>`. `<file>` is a name from the Backups page, or a path inside the container.
3. **Restart:** `docker restart latestarr`.

For a backup you downloaded, copy it into the backup folder first: `docker cp latestarr-backup-….zip latestarr:/app/data/backups/`.

- **Made with a different key:** the restore stops and explains. Set `ENCRYPTION_KEY` to the key of the install the backup came from, restart, and run it again. Or add `--ignore-key-mismatch` and enter the credentials again afterwards. LatestArr also warns at startup when its key can't read the stored credentials.
- **Made by a newer version:** it won't restore on an older one. Upgrade first.
- **Changed your mind before restarting?** `docker exec -it latestarr node dist/cli.js restore --cancel`.
- **If the container won't start at all:** stop it, unzip the backup, and put its `latestarr.db` in place of the one in the data volume. Delete `latestarr.db-wal` and `latestarr.db-shm` beside it, then start the container.

## Upgrading

```bash
docker compose pull
docker compose up -d
```

Admins see when a newer release is out at the foot of the sidebar; click it for the release's notes and these steps. In Portainer, use **Pull and redeploy**. On start, LatestArr [backs up](#backups) the database, then migrates it, with nothing to run by hand. If you're skipping several versions, read their [release notes](https://github.com/jshields-ca/LatestArr/releases) first. To stay on one version, set `LATESTARR_VERSION`, e.g. `v0.12.0`.
