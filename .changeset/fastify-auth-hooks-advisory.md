---
"@latestarr/server": patch
---

**Security:** Updated Fastify to 5.12.10 for GitHub's high advisory [GHSA-xf8g-mcp2-r5vm](https://github.com/advisories/GHSA-xf8g-mcp2-r5vm), along with Nodemailer 10.6.7 and the rest of [#565](https://github.com/jshields-ca/LatestArr/pull/565). Fastify could send a protected response after its sign-in check had already said no, if the client hung up at just the wrong moment and a later hook was still running. LatestArr's sign-in check and two of its recipient routes are built that way, so the advisory applies on paper; we couldn't make it happen against LatestArr, but there's no reason to wait on it. No action is needed beyond updating as usual.
