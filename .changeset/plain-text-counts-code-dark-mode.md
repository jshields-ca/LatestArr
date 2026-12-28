---
"@latestarr/server": patch
---

Two small email fixes found while testing 0.14.0. In the plain-text part of an email, the counts under the date range now read "3 movies, 2 episodes" instead of running together as "3 movies2 episodes". And a code design saved before 0.14.0 keeps the dark mode colour for its faintest text (the footer and dates), which the new Default readability changes had left out.
