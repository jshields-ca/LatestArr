import { useEffect, useRef } from "react";
import type { ReactNode } from "react";
import { ChevronLeft, ChevronRight, TriangleAlert } from "lucide-react";
import type { LucideIcon } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";

/** One part of the design, as a row in the list and as the panel it opens. */
export interface DesignPart {
  id: string;
  title: string;
  Icon: LucideIcon;
  /** What's set, so the list can be read without opening anything. */
  summary: ReactNode;
  /** Something here to look at, such as text that's hard to read. */
  warning?: string;
  content: ReactNode;
}

export interface DesignPartGroup {
  title: string;
  parts: DesignPart[];
}

/**
 * A design's options as a list of the email's parts, in the order the email
 * shows them, with one open at a time (0.14.0). To change something you
 * find it in the preview, and it's in the same place in the list.
 *
 * `disabled` is for viewers: they can open and read every part, so it holds
 * back only the fields inside.
 */
export function DesignParts({
  groups,
  openPart,
  onOpenPart,
  disabled,
}: {
  groups: DesignPartGroup[];
  openPart: string | null;
  onOpenPart: (id: string | null) => void;
  disabled: boolean;
}) {
  const part = groups.flatMap((group) => group.parts).find(({ id }) => id === openPart);
  const heading = useRef<HTMLHeadingElement>(null);
  const shownPart = useRef(openPart);

  // Opening or closing a part replaces what had focus, so focus goes to the
  // part's heading, and back to its row in the list.
  useEffect(() => {
    const before = shownPart.current;
    if (before === openPart) return;
    shownPart.current = openPart;
    if (openPart) heading.current?.focus();
    else if (before) document.getElementById(`design-part-${before}`)?.focus();
  }, [openPart]);

  if (part) {
    const { Icon } = part;
    return (
      <Card className="flex flex-col">
        <div className="border-b border-border px-2 py-1.5">
          <Button type="button" variant="ghost" size="sm" onClick={() => onOpenPart(null)}>
            <ChevronLeft />
            All parts
          </Button>
        </div>
        <section aria-labelledby="design-part-heading" className="flex flex-col gap-4 p-4">
          <h2
            ref={heading}
            id="design-part-heading"
            tabIndex={-1}
            className="flex scroll-mt-40 items-center gap-2 text-base font-semibold tracking-tight focus:outline-none"
          >
            <Icon className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
            {part.title}
          </h2>
          {/* Keyed, so a part always opens fresh rather than reusing the last one's fields. */}
          <fieldset key={part.id} disabled={disabled} className="flex min-w-0 flex-col gap-4">
            {part.content}
          </fieldset>
        </section>
      </Card>
    );
  }

  return (
    <Card className="flex flex-col gap-3 p-2">
      {groups.map((group) => (
        <section key={group.title} aria-label={group.title} className="flex flex-col">
          <h2 className="px-3 pb-1 pt-2 text-xs font-medium text-muted-foreground">{group.title}</h2>
          <ul className="flex flex-col">
            {group.parts.map(({ id, title, Icon, summary, warning }) => (
              <li key={id}>
                <button
                  type="button"
                  id={`design-part-${id}`}
                  onClick={() => onOpenPart(id)}
                  className="flex min-h-11 w-full scroll-mt-28 items-center gap-3 rounded-md px-3 py-2 text-left text-sm transition-colors hover:bg-accent/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <Icon className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                  {/* The spaces keep the row's name from running together. */}
                  <span className="shrink-0 font-medium">{title}</span>{" "}
                  {warning ? (
                    <span className="shrink-0 text-amber-700 dark:text-amber-400" title={warning}>
                      <TriangleAlert className="size-4" aria-hidden="true" />
                      <span className="sr-only">{warning}</span>
                    </span>
                  ) : null}{" "}
                  <span className="flex min-w-0 flex-1 justify-end text-xs text-muted-foreground">
                    {typeof summary === "string" ? <span className="truncate">{summary}</span> : summary}
                  </span>
                  <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                </button>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </Card>
  );
}
