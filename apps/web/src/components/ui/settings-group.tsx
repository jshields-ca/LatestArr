import type { ReactNode } from "react";

import { Card } from "@/components/ui/card";

/** A settings page's one card: its groups, separated by rules. */
export function SettingsGroups({ children }: { children: ReactNode }) {
  return <Card className="divide-y divide-border">{children}</Card>;
}

/**
 * One group on a settings page: its name and what it's for on the left, its
 * controls on the right, stacked on a phone. Settings and Your account are
 * both made of these, so they read the same way. `id` is for links straight
 * to the group (see useScrollToHash).
 */
export function SettingsGroup({
  id,
  title,
  description,
  children,
}: {
  id: string;
  title: string;
  description: ReactNode;
  children: ReactNode;
}) {
  return (
    <section
      id={id}
      aria-labelledby={`${id}-heading`}
      className="grid scroll-mt-20 gap-x-10 gap-y-4 p-6 md:grid-cols-[minmax(0,15rem)_minmax(0,36rem)]"
    >
      <div className="flex flex-col gap-1">
        <h2 id={`${id}-heading`} className="text-base font-semibold tracking-tight">
          {title}
        </h2>
        <p className="text-sm text-muted-foreground">{description}</p>
      </div>
      <div className="flex min-w-0 flex-col gap-5">{children}</div>
    </section>
  );
}
