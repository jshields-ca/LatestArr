# Third-party service logos

The images in this folder are the brand marks of the self-hosted services
LatestArr connects to as sources. They're bundled locally (rather than
hotlinked) so the Sources page keeps working offline and doesn't leak
browsing signals to a third-party host.

| File | Service | Source |
| --- | --- | --- |
| `tautulli.svg` | [Tautulli](https://tautulli.com/) | [selfh.st/icons](https://selfh.st/icons) ([svg/tautulli.svg](https://github.com/selfhst/icons/blob/main/svg/tautulli.svg)) |
| `plex.svg` | [Plex](https://www.plex.tv/) | [selfh.st/icons](https://selfh.st/icons) ([svg/plex.svg](https://github.com/selfhst/icons/blob/main/svg/plex.svg)) |
| `jellyfin.svg` | [Jellyfin](https://jellyfin.org/) | [selfh.st/icons](https://selfh.st/icons) ([svg/jellyfin.svg](https://github.com/selfhst/icons/blob/main/svg/jellyfin.svg)) |
| `emby.svg` | [Emby](https://emby.media/) | [selfh.st/icons](https://selfh.st/icons) ([svg/emby.svg](https://github.com/selfhst/icons/blob/main/svg/emby.svg)) |
| `booklore.svg` | [BookLore](https://github.com/booklore-app/booklore) | [selfh.st/icons](https://selfh.st/icons) ([svg/booklore.svg](https://github.com/selfhst/icons/blob/main/svg/booklore.svg)) |
| `bookorbit.webp` | [BookOrbit](https://bookorbit.app/) | [selfh.st/icons](https://selfh.st/icons) ([webp/bookorbit.webp](https://github.com/selfhst/icons/blob/main/webp/bookorbit.webp)), the new logo from October 2026, which is published only as a raster image |
| `grimmory.svg` | [Grimmory](https://github.com/Grimmory/grimmory) | [selfh.st/icons](https://selfh.st/icons) ([svg/grimmory.svg](https://github.com/selfhst/icons/blob/main/svg/grimmory.svg)) |
| `audiobookshelf.svg` | [Audiobookshelf](https://www.audiobookshelf.org/) | [selfh.st/icons](https://selfh.st/icons) ([svg/audiobookshelf.svg](https://github.com/selfhst/icons/blob/main/svg/audiobookshelf.svg)) |
| `romm.svg` | [RomM](https://romm.app/) | [selfh.st/icons](https://selfh.st/icons) ([svg/romm.svg](https://github.com/selfhst/icons/blob/main/svg/romm.svg)) |

All nine are unmodified copies from the [selfh.st/icons](https://github.com/selfhst/icons)
collection, which is licensed under
[Creative Commons Attribution 4.0 International (CC BY 4.0)](https://github.com/selfhst/icons/blob/main/LICENSE).
selfh.st/icons exists specifically so self-hosted dashboards and tools can
display a service's brand mark without hotlinking to it, which is the exact
use here.

These are also each individually the trademark of their respective project;
this notice and CC BY 4.0 cover redistribution of the icon file itself, not
any trademark rights, and use here is solely to identify/represent the
corresponding source in LatestArr's UI and on the buttons that link to it
in a newsletter (nominative use), not to imply
endorsement by, or affiliation with, any of these projects.

The server keeps an identical copy of each file's contents in
`apps/server/src/render/button-icon-art.ts`, which draws them as PNGs for
button icons in emails (#403). Update both together.
