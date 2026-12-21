---
"@latestarr/server": minor
"@latestarr/web": minor
"@latestarr/adapter-core": minor
"@latestarr/adapter-pley": minor
---

**New:** Pley is a source ([#526](https://github.com/jshields-ca/LatestArr/issues/526)). Newsletters can list Pley's new movies, TV episodes, music and audiobooks, with Watch on Pley buttons, library choice, and user import. Pley has no API key for its own API, so you sign in with a Pley username and password (and a two-step code, if the account uses it): LatestArr keeps only the sign-in Pley gives back, never the password, and signs it out when you delete the source. Thanks to [buddhaCode](https://github.com/buddhaCode) for asking for it and explaining how Pley works.

<details><summary>Technical details</summary>

- New `packages/adapters/pley`, using Pley's native `/api` (session token as `Authorization: Bearer`, `X-Pley-Features: audiobooks` so audiobook libraries show). Movies, albums and audiobooks are read from `/api/libraries/{id}/items?sort=added`; TV walks shows in that order (by newest episode), reading each show's seasons and episodes, and stops at the first show whose newest episode is older than the window (at most 200 shows). Item links go to `/item/{id}` on the Public URL.
- Before the token is sent, the server proves it's the one signed in to: an HMAC-SHA256 answer to a random challenge on `GET /api/server`, under the key from `GET /api/server/proof-key` (kept with the token), believed for 30 minutes. A Pley without proofs is not checked.
- With "Show each item once across servers" on, episodes get their show's IMDb/TMDB IDs from `GET /api/items/{show}`. Movies get none: asking for a movie's details starts Pley reading its video ahead.
- New optional adapter hooks: `prepareCredentials` (turns typed credentials into what's stored, at add and when credentials are typed again; `SignInError` with `needs` gives a 400 naming the field, an unreachable server a 502) and `releaseCredentials` (best-effort, on delete and on signing in again).

</details>
