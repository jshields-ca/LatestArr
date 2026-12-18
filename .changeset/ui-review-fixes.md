---
"@latestarr/server": minor
"@latestarr/web": minor
---

**New:** a failed send now says why (#512). Open the send's **Details** in **History**: each person who didn't get it shows the reason in plain words, such as "LatestArr couldn't connect to the email server", with the mail server's own message under it. When everyone failed for the same reason, it's said once at the top, with a link to **Email servers**.

**New:** each newsletter's row shows its **next send** and how its **last send** went. Click **Last send** to open its History. A newsletter that can't send says so on its row, such as "Won't send: no email server", and turning on **Scheduled** for one warns you.

**Updated:** a source counts as tested once a preview or send has read it, so it no longer shows as "Not yet tested" on Sources and the dashboard after it has worked.

**Updated:** small headings are in sentence case rather than all caps, and the newsletter form no longer says "Schedule" twice. An email server that isn't picked reads "None chosen". The Users page now explains how to change your own name or password with the account menu.

**Fixed:** loading pages no longer counts toward the rate limit, so reloading a few pages quickly can't show a "Rate limit exceeded" error page. The limit still covers the API.

<details><summary>Technical details</summary>

- `GET /api/newsletters` adds a `summary` to each newsletter: `sourceCount`, `recipientCount` (active, subscribed people across its groups, each counted once), `nextSendAt` (null when paused) and `lastRun` (`id`, `status`, `startedAt`, `finishedAt`, `itemCountIncluded`, `recipientCount`). Other newsletter responses are unchanged.
- A preview, test send or send that reads a source sets its status to `ok`, `lastCheckedAt` to now and clears `lastError`. A failure doesn't change the status. Only Test does that.
- The global rate limit (300 requests a minute) now applies only to `/api/*`. The stricter limits on sign-in routes are unchanged.

</details>
