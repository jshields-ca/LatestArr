---
"@latestarr/adapter-core": minor
"@latestarr/adapter-audiobookshelf": minor
"@latestarr/server": minor
"@latestarr/web": minor
---

**New:** podcasts get their own **Podcasts** section (#511). Audiobookshelf podcast libraries now bring in each newly downloaded episode, not just shows added for the first time, and a design folds a podcast's new episodes into one row ("3 new episodes"), as it does for TV. It's off until you turn it on: on a newsletter's **Sources**, turn on **Podcasts** next to **Includes** under your Audiobookshelf source. The section can be renamed and moved in a design like the others. Raised by [crispybegs](https://github.com/crispybegs) in #510.

**Updated:** podcasts no longer appear in the **Audiobooks** section. Before, a podcast show added for the first time was listed there as an audiobook with a "Podcast" badge, and new episodes of shows you already had never showed up.

<details><summary>Technical details</summary>

- New media kind `podcast_episode` (section key `podcast` in a design's wording, counted as "podcast episodes"; renaming the section changes only its heading, as for TV). Missing from a saved design's section order, it goes last.
- Audiobookshelf reads a podcast library's episodes from its home page **Newest Episodes** shelf (`GET /api/libraries/:id/personalized?limit=N`), the only list of episodes by date downloaded; Audiobookshelf limits it to the last 60 days. Each episode is titled with its podcast's name, with the episode title as subtitle, the podcast's cover, the episode length, and a link to the podcast's page (Audiobookshelf has no page per episode).
- `supportsMediaKinds` is now `["audiobook", "podcast_episode"]` with `defaultMediaKinds: ["audiobook"]`, so existing newsletters don't change until a podcast kind is chosen. Podcast libraries list as `podcast_episode` in the library picker. Every read now lists the libraries first to tell book libraries from podcast ones.

</details>
