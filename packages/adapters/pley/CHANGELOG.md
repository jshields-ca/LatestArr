# @latestarr/adapter-pley

## 0.14.0

### Minor Changes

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

### Patch Changes

- Updated dependencies [[`ecf88e5`](https://github.com/jshields-ca/LatestArr/commit/ecf88e5af501d9b27f8555c3942c3dfcad032b27), [`e459a2e`](https://github.com/jshields-ca/LatestArr/commit/e459a2e8cd70ffc4619f776853b0f6d6320d140a), [`2cb48fd`](https://github.com/jshields-ca/LatestArr/commit/2cb48fd24a7cf5abe16b608b88b3d622f83e0cfa), [`5f5cb05`](https://github.com/jshields-ca/LatestArr/commit/5f5cb056596c06784cfcd17cf391317a1c4f08c4)]:
  - @latestarr/adapter-core@0.14.0
