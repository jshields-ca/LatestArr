---
"@latestarr/server": minor
"@latestarr/web": minor
---

**New:** icons on buttons (#403). Each of **Your buttons** can show a small icon before its words: an app's icon (Plex, Jellyfin, Emby, Audiobookshelf, BookLore, BookOrbit, Grimmory, RomM, Tautulli), a symbol (play, film, book, music, calendar, chat and more) drawn in the button's text colour, or an image from an address. **Where to watch** buttons can show each app's icon too, with **Show each app's icon** under Buttons.

- Icons go in the email as small PNG images, like an uploaded logo, so they show in Gmail and Outlook and don't depend on another site. An image address is copied into each email when it's sent; the preview links to it instead.
- Off unless you choose one, so existing newsletters look the same after updating.
- Code designs can use `{{icon.src}}` and `{{icon.width}}` inside `{{#each ctas}}` and `{{#each sourceButtons}}`.
