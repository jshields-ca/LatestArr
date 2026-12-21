---
"@latestarr/server": minor
"@latestarr/web": minor
"@latestarr/adapter-core": minor
"@latestarr/adapter-pley": minor
---

**New:** A Pley source can sign in on Pley's own page instead of with a password ([#526](https://github.com/jshields-ca/LatestArr/issues/526)). LatestArr never sees the password, and its token can only read the libraries. It needs LatestArr at a public https address (`WEB_ORIGIN`) and Pley's "apps by other publishers" turned on; the username-and-password sign-in still works everywhere else. Where Pley's page can be used, the Add source dialog picks it for you.

<details><summary>Technical details</summary>

- OAuth 2.1 with PKCE, as one of Pley's "apps by other publishers": each install is its own app, whose client ID is `WEB_ORIGIN/api/pley/client.json` (served publicly, scope `library`, grant types `authorization_code` and `refresh_token`), and Pley sends the browser back to `WEB_ORIGIN/api/pley/callback`. `GET /api/pley/oauth` and `POST /api/pley/authorize` are admin only. The sign-in waits in memory for 10 minutes, bound to the admin who started it, and the `iss` Pley sends back is checked. The browser signs in at the source's Public URL when it has one.
- New optional `SourceConnectionConfig.saveCredentials`: an adapter that has to change its credentials saves them through it (and updates `credentials` in place for the rest of that use). The server passes it wherever it builds a source's config.
- Pley's access tokens last an hour. Its refresh tokens each work once, and one used twice ends the sign-in, so refreshes are shared by everyone holding the same token, and a token's replacement is remembered for anyone who read it before it was saved. A refresh token goes out only after a fresh server proof. If Pley refuses an access token, LatestArr renews it and tries once more. Deleting the source revokes the grant.
- Pley's sign-in metadata must name the Base URL's own origin as its issuer and keep its consent page on that origin. LatestArr keeps only the page's path and puts it on the Base URL's (or Public URL's) origin, so the browser only goes to an address the admin typed. A source's Base URL must now be `http://` or `https://` (other schemes were never usable).

</details>
