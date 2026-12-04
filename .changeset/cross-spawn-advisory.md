---
"@latestarr/server": patch
---

**Security:** Cleared GitHub's critical advisory for `cross-spawn` ([GHSA-ghv9-86vm-4v8m](https://github.com/advisories/GHSA-ghv9-86vm-4v8m)), a command injection when spawning batch files on Windows. It didn't affect running LatestArr: `cross-spawn` only comes in through ESLint, a development tool, and isn't in the Docker image, which runs on Linux. No action is needed beyond updating as usual.

<details>
<summary>Technical details</summary>

- `pnpm.overrides` pins `cross-spawn@7` to `^7.1.2` (was 7.0.6 through `eslint`), as for `glob` and `minimatch`. `pnpm audit` reports no known vulnerabilities.
- `pnpm why --prod cross-spawn` finds nothing: it's a dev dependency only. The override can go once ESLint requires 7.1 or later itself.

</details>
