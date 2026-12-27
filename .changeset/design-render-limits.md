---
"@latestarr/server": patch
---

**Security:** Building an email from a design now happens on its own thread, with a time and memory limit, so a very complex code design can no longer hold up the rest of LatestArr while it renders. One that goes past the limit is refused with a message saying so. Viewers can still preview every saved design, but previewing code that isn't saved now needs the Editor role, as writing it always has. Only someone signed in to your LatestArr could have caused this. Emails come out exactly the same.
