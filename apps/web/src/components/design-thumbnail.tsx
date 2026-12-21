import { Code } from "lucide-react";

import { mix, topEdgeColours } from "@/lib/colour";
import type { DesignSettings } from "@/lib/design";

const FONT_STACKS: Record<string, string> = {
  ubuntu: "Ubuntu, 'Helvetica Neue', Arial, sans-serif",
  arial: "Arial, Helvetica, sans-serif",
  georgia: "Georgia, 'Times New Roman', serif",
  verdana: "Verdana, Geneva, sans-serif",
};

/**
 * The top of a design's email, drawn from its settings (#498): the page
 * tint, the card with its top edge, the name, a section heading and an
 * item. Not a render of the email, which would cost a preview per design;
 * close enough to tell designs apart at a glance. Hidden from screen
 * readers, as the card's text says the same.
 */
export function DesignThumbnail({ settings, code = false }: { settings: DesignSettings; code?: boolean }) {
  const { colors } = settings;
  if (code) {
    return (
      <div aria-hidden="true" className="flex h-32 items-center justify-center gap-2 rounded-t-lg border-b border-border bg-muted text-sm text-muted-foreground">
        <Code className="size-4" />
        Code design
      </div>
    );
  }
  const edge = topEdgeColours(settings);
  const page = mix(colors.background, colors.accent, 0.045);
  const line = (width: string, colour: string, height = 5) => (
    <span className="block rounded-full" style={{ width, height, background: colour, opacity: 0.55 }} />
  );
  return (
    <div aria-hidden="true" className="h-32 overflow-hidden rounded-t-lg border-b border-border px-5 pt-4" style={{ background: page }}>
      <div
        className="h-full rounded-t-md px-4 pt-3 shadow-sm"
        style={{
          backgroundColor: colors.background,
          fontFamily: FONT_STACKS[settings.font] ?? FONT_STACKS.ubuntu,
          borderTop: settings.topEdge === "airmail" ? "none" : `3px solid ${edge.first}`,
          backgroundImage:
            settings.topEdge === "airmail"
              ? `repeating-linear-gradient(-45deg, ${edge.first} 0 8px, transparent 8px 12px, ${edge.second} 12px 20px, transparent 20px 24px)`
              : undefined,
          backgroundSize: settings.topEdge === "airmail" ? "100% 3px" : undefined,
          backgroundRepeat: "no-repeat",
        }}
      >
        <span className="block h-2.5 w-3/5 rounded-full" style={{ background: colors.text }} />
        <div className="mt-1.5">{line("40%", colors.muted, 4)}</div>
        <p className="mt-2.5 text-[9px] font-bold uppercase tracking-wider" style={{ color: colors.accent }}>
          Movies
        </p>
        <div className="mt-1 flex gap-2 border-t pt-1.5" style={{ borderColor: mix(colors.muted, colors.background, 0.8) }}>
          {settings.show.poster && settings.layout !== "compact" ? (
            <span className="block h-9 w-6 shrink-0 rounded-sm" style={{ background: mix(colors.accent, colors.background, 0.55) }} />
          ) : null}
          <div className="flex min-w-0 flex-1 flex-col gap-1 pt-0.5">
            {line("70%", colors.text)}
            {line("50%", colors.muted, 4)}
            {line("85%", colors.muted, 4)}
          </div>
        </div>
      </div>
    </div>
  );
}
