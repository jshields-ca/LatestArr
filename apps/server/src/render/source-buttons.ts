// "Watch on Plex", "Play on RomM": a button per linked source that has a
// public URL, so a newsletter points people somewhere to watch, read, or
// play what's new. Only the public URL is used; a base URL is often an
// internal address recipients can't reach.

export interface SourceButton {
  label: string;
  url: string;
  /** Content kinds the source provides, for placing it under a section. */
  kinds: string[];
  /** The label under one kind's section, where the verb fits what's there:
   *  "Listen on BookOrbit" under Audiobooks, "Read on BookOrbit" under Books. */
  labelsByKind?: Record<string, string>;
  /** The app's built-in icon (#403), for designs that show them. */
  iconName?: string;
}

export interface SourceButtonInput {
  kind: string;
  name: string;
  publicUrl?: string | null;
  kinds: string[];
  /** The kinds whose sections show this source's button, as set on the
   *  source (#540); null or absent means all of `kinds`. */
  watchKinds?: readonly string[] | null;
}

/** The kinds a source's button shows under: what it provides, less any
 *  its "Where to watch" choice leaves out (#540). */
export function buttonKinds(source: Pick<SourceButtonInput, "kinds" | "watchKinds">): string[] {
  const { kinds, watchKinds } = source;
  return watchKinds ? kinds.filter((kind) => watchKinds.includes(kind)) : [...kinds];
}

// A Tautulli source's public URL is the Plex address people watch on.
const SERVICES: Record<string, { verb: string; service: string }> = {
  plex: { verb: "Watch on", service: "Plex" },
  tautulli: { verb: "Watch on", service: "Plex" },
  jellyfin: { verb: "Watch on", service: "Jellyfin" },
  emby: { verb: "Watch on", service: "Emby" },
  booklore: { verb: "Read on", service: "BookLore" },
  bookorbit: { verb: "Read on", service: "BookOrbit" },
  grimmory: { verb: "Read on", service: "Grimmory" },
  audiobookshelf: { verb: "Listen on", service: "Audiobookshelf" },
  romm: { verb: "Play on", service: "RomM" },
  pley: { verb: "Watch on", service: "Pley" },
};

// The app icon each kind of source's button can show (#403). A Tautulli
// source's button goes to Plex, so it gets Plex's. Pley has no icon yet.
const ICON_BY_KIND: Record<string, string> = {
  plex: "plex",
  tautulli: "plex",
  jellyfin: "jellyfin",
  emby: "emby",
  booklore: "booklore",
  bookorbit: "bookorbit",
  grimmory: "grimmory",
  audiobookshelf: "audiobookshelf",
  romm: "romm",
};

// The verb for a section, so a source with several kinds reads right in each.
const VERB_BY_KIND: Record<string, string> = {
  movie: "Watch on",
  tv_episode: "Watch on",
  tv_season: "Watch on",
  book: "Read on",
  audiobook: "Listen on",
  game: "Play on",
  album: "Listen on",
  podcast_episode: "Listen on",
};

export function buildSourceButtons(sources: SourceButtonInput[]): SourceButton[] {
  const byUrl = new Map<string, SourceButtonInput & { publicUrl: string; kinds: string[] }>();
  for (const source of sources) {
    const url = source.publicUrl?.trim();
    if (!url) continue;
    // A source whose "Where to watch" choice leaves out every kind it has
    // gets no button at all, anywhere in the email (#540).
    const kinds = buttonKinds(source);
    if (kinds.length === 0 && source.kinds.length > 0) continue;
    const existing = byUrl.get(url);
    // The same address twice (a Plex and its Tautulli, say) is one button,
    // under every section either source's choice allows.
    if (existing) existing.kinds = [...new Set([...existing.kinds, ...kinds])];
    else byUrl.set(url, { ...source, publicUrl: url, kinds });
  }

  const unique = [...byUrl.values()];
  const serviceLabel = (source: SourceButtonInput) => {
    const known = SERVICES[source.kind];
    return known ? `${known.verb} ${known.service}` : `Open ${source.name}`;
  };
  const counts = new Map<string, number>();
  for (const source of unique) counts.set(serviceLabel(source), (counts.get(serviceLabel(source)) ?? 0) + 1);

  return unique.map((source) => {
    const label = serviceLabel(source);
    const known = SERVICES[source.kind];
    // Two Plex servers become "Watch on Home Plex" and "Watch on Cabin Plex".
    const named = counts.get(label)! > 1;
    const distinct = named && known ? `${known.verb} ${source.name}` : label;
    const labelsByKind = known
      ? Object.fromEntries(
          source.kinds.map((kind) => [kind, `${VERB_BY_KIND[kind] ?? known.verb} ${named ? source.name : known.service}`]),
        )
      : undefined;
    const iconName = ICON_BY_KIND[source.kind];
    return {
      label: distinct,
      url: source.publicUrl,
      kinds: source.kinds,
      ...(labelsByKind && { labelsByKind }),
      ...(iconName && { iconName }),
    };
  });
}
