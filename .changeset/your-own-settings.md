---
"@latestarr/db": minor
"@latestarr/server": minor
"@latestarr/web": minor
---

**New:** a **Your account** page for your own settings (#496), in place of the Edit profile dialog. They're saved to your account so they follow you to any browser:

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
