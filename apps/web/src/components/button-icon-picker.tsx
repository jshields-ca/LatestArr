import {
  BookOpen,
  Calendar,
  Download,
  Film,
  Gamepad2,
  Gift,
  Headphones,
  Heart,
  Info,
  Link,
  type LucideIcon,
  MessageCircle,
  Music,
  Play,
  Star,
  Tv,
} from "lucide-react";

import { SourceLogo } from "@/components/source-logo";
import { Select } from "@/components/ui/select";
import { BUTTON_APP_ICONS, BUTTON_SYMBOL_ICONS, isBuiltInButtonIcon } from "@/lib/design";
import { cn } from "@/lib/utils";

// The same drawings the email uses (apps/server/src/render/button-icon-art.ts
// copies them from Lucide), so the picker shows what the button will.
const SYMBOLS: Record<(typeof BUTTON_SYMBOL_ICONS)[number]["name"], LucideIcon> = {
  play: Play,
  film: Film,
  tv: Tv,
  book: BookOpen,
  headphones: Headphones,
  music: Music,
  gamepad: Gamepad2,
  calendar: Calendar,
  message: MessageCircle,
  heart: Heart,
  star: Star,
  gift: Gift,
  download: Download,
  link: Link,
  info: Info,
};

const NONE = "none";
const ADDRESS = "address";

/** Which choice an icon value is: none, a built-in icon, or an address. */
function choiceOf(icon: string | null | undefined): string {
  if (icon === null || icon === undefined) return NONE;
  return isBuiltInButtonIcon(icon) ? icon : ADDRESS;
}

/**
 * Picks a button's icon (#403): none, an app's icon, a symbol drawn in the
 * button's text colour, or an image address (typed in a field the caller
 * shows when `icon` isn't a built-in name).
 */
export function ButtonIconPicker({
  id,
  label,
  icon,
  onChange,
  className,
}: {
  id: string;
  /** The picker's accessible name, e.g. "Button 1 icon". */
  label: string;
  icon: string | null | undefined;
  onChange: (icon: string | null) => void;
  className?: string;
}) {
  const choice = choiceOf(icon);
  return (
    <Select
      id={id}
      aria-label={label}
      className={cn("w-full", className)}
      value={choice}
      onChange={(e) => {
        const next = e.target.value;
        if (next === NONE) onChange(null);
        // Keeps an address already typed when it's picked again.
        else if (next === ADDRESS) onChange(choice === ADDRESS ? (icon ?? "") : "");
        else onChange(next);
      }}
    >
      <option value={NONE}>No icon</option>
      {BUTTON_APP_ICONS.map(({ name, label: appName }) => (
        <option key={name} value={name}>
          <span className="flex items-center gap-2">
            <SourceLogo kind={name} className="size-4" />
            {appName}
          </span>
        </option>
      ))}
      {BUTTON_SYMBOL_ICONS.map(({ name, label: symbolName }) => {
        const Icon = SYMBOLS[name];
        return (
          <option key={name} value={name}>
            <span className="flex items-center gap-2">
              <Icon className="size-4 shrink-0" aria-hidden="true" />
              {symbolName}
            </span>
          </option>
        );
      })}
      <option value={ADDRESS}>Image address…</option>
    </Select>
  );
}
