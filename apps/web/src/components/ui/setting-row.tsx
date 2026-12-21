import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

interface SettingRowProps {
  label: string;
  description?: string;
  htmlFor?: string;
  control: ReactNode;
  disabled?: boolean;
  className?: string;
}

/**
 * Standard row for a labeled control (switch, select, input) plus its
 * description. Dims the label and control together when disabled so a
 * toggle and the settings it gates read as one related unit at a glance,
 * rather than the control looking independently interactive. The
 * description stays at full strength: it often says why the row is locked
 * (an environment variable, a missing setting), and dimming it took that
 * text under 4.5:1 contrast.
 */
export function SettingRow({
  label,
  description,
  htmlFor,
  control,
  disabled = false,
  className,
}: SettingRowProps) {
  return (
    <div
      className={cn(
        "flex items-start justify-between gap-4 py-3",
        className,
      )}
    >
      <div className="flex flex-col gap-0.5">
        <label htmlFor={htmlFor} className={cn("text-sm font-medium leading-none", disabled && "opacity-50")}>
          {label}
        </label>
        {description ? (
          <p className="text-sm text-muted-foreground">{description}</p>
        ) : null}
      </div>
      <div className={cn("flex shrink-0 items-center pt-0.5", disabled && "opacity-50")}>{control}</div>
    </div>
  );
}
