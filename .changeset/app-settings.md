---
"@latestarr/server": minor
"@latestarr/web": minor
---

**New:** a **Settings** page for admins (#496), under **System** in the sidebar, with the settings that apply to the whole install:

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
