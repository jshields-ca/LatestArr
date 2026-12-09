---
"@latestarr/server": patch
"@latestarr/web": patch
---

**New:** Admins see when a newer LatestArr release is out. **Update available** appears at the foot of the sidebar; click it, or the version number, for the release date, links to what's new and the upgrade notes, and the command to update. A release that fixes a security problem shows **Security update** instead, with a banner on the dashboard. **Hide until the next release** puts it away. Only admins see any of this.

Once a day LatestArr asks GitHub for its latest release. The request carries nothing about your install, and GitHub sees only the server's IP address, as it does when Docker pulls the image. Set `LATESTARR_UPDATE_CHECK=false` to turn it off, and then no request is made. If your compose file is from an earlier release, add `LATESTARR_UPDATE_CHECK: ${LATESTARR_UPDATE_CHECK:-}` under `environment:` first, as the compose file only passes in the settings it lists.

<details>
<summary>Technical details</summary>

- `UpdateChecker` (`apps/server/src/update-check.ts`) fetches `https://api.github.com/repos/jshields-ca/LatestArr/releases/latest` at startup and every 24 hours, with a generic `User-Agent`, a 10-second timeout, redirects refused and a 1 MB cap. The answer is validated with zod; only the version (strict `X.Y.Z`), the date and a release URL built from the version are kept. Drafts and pre-releases are skipped. A failed check is logged at debug level and keeps the last good answer.
- `GET /api/update` (admins only, added to `security.test.ts`) returns the cached status. `/api/version` is unchanged. The browser never contacts GitHub, and no fetched text is rendered: the site links (`/docs/changelog#0132`, `/docs/installation/upgrading#upgrading-to-0132`, `/docs/security#0132`) are built from the version number.
- A security release carries `<!-- latestarr:security -->` in its highlights file; `scripts/build-release-notes.mjs` keeps it in the release body (see "Security releases" in CONTRIBUTING.md).
- Dismissing is per user, in the browser (`latestarr:update-dismissed:<user id>`).
- `LATESTARR_UPDATE_CHECK` is passed through `docker-compose.yml` and documented in `.env.example` and `docs/self-hosting.md`, with a new "What LatestArr connects to" section.

</details>
