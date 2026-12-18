---
"@latestarr/db": patch
---

**Updated:** The SQLite library (better-sqlite3) is now version 13. Nothing changes in how LatestArr stores or backs up data, and no action is needed.

<details>
<summary>Technical details</summary>

- better-sqlite3 12.11.1 → 13.2.0 (bundled SQLite 3.54.1). Version 13 ships ready-built binaries for Linux (glibc and musl), macOS and Windows on x64 and arm64 inside the package, so installing it no longer downloads or compiles anything. It sets `"gypfile": false` to say so, but pnpm still ran `node-gyp rebuild` because the package was listed in `pnpm.onlyBuiltDependencies`. That failed in the Docker build, whose Alpine stage has no Python or compiler. better-sqlite3 now moves to `pnpm.ignoredBuiltDependencies`, so pnpm skips the build and the bundled binary loads at run time. The Dockerfile is unchanged, and the image gains no build tools. Supersedes #468.
</details>
