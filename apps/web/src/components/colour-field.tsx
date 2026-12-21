import { useEffect, useRef, useState } from "react";
import type { KeyboardEvent, PointerEvent } from "react";
import { Check, Pipette, TriangleAlert } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { contrastRatio, hexToHsv, type Hsv, hsvToHex, MIN_CONTRAST, parseHexColour } from "@/lib/colour";
import { cn } from "@/lib/utils";

/** A colour in the design, offered as a swatch in every picker. */
export interface PaletteColour {
  label: string;
  colour: string;
}

/** What a colour is read against, for the contrast check beside it. */
export interface ContrastPair {
  against: string;
  /** "Background", "Button text", ... */
  againstLabel: string;
}

const RECENT_KEY = "latestarr.recentColours";
const MAX_RECENT = 8;

function readRecent(): string[] {
  try {
    const stored: unknown = JSON.parse(localStorage.getItem(RECENT_KEY) ?? "[]");
    if (!Array.isArray(stored)) return [];
    return stored
      .map((value) => (typeof value === "string" ? parseHexColour(value) : null))
      .filter((value): value is string => value !== null)
      .slice(0, MAX_RECENT);
  } catch {
    return [];
  }
}

function remember(colour: string) {
  try {
    localStorage.setItem(RECENT_KEY, JSON.stringify([colour, ...readRecent().filter((recent) => recent !== colour)].slice(0, MAX_RECENT)));
  } catch {
    // Private mode or storage full: recent colours are a nicety.
  }
}

// The browser's eyedropper (Chromium only, for now).
interface EyeDropperResult {
  sRGBHex: string;
}
type EyeDropperConstructor = new () => { open: () => Promise<EyeDropperResult> };
function eyeDropper(): EyeDropperConstructor | undefined {
  return (window as unknown as { EyeDropper?: EyeDropperConstructor }).EyeDropper;
}

// "#c31d4c" or "rgb(195, 29, 76)", as different browsers' eyedroppers give it.
function fromEyeDropper(value: string): string | null {
  const rgb = /^rgba?\((\d+),\s*(\d+),\s*(\d+)/i.exec(value);
  if (rgb) return `#${rgb.slice(1, 4).map((part) => Number(part).toString(16).padStart(2, "0")).join("")}`;
  return parseHexColour(value);
}

/** "Aa 5.9:1", marked when it's under WCAG AA. */
export function ContrastChip({ colour, pair }: { colour: string; pair: ContrastPair }) {
  const ratio = contrastRatio(colour, pair.against);
  const low = ratio < MIN_CONTRAST;
  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center gap-1 rounded border px-1.5 py-0.5 text-xs tabular-nums",
        low ? "border-amber-500/50 bg-amber-500/10 text-foreground" : "border-border text-muted-foreground",
      )}
      title={`${ratio.toFixed(1)}:1 on ${pair.againstLabel}. Text needs at least ${MIN_CONTRAST}:1.`}
    >
      <span aria-hidden="true" className="rounded-sm px-0.5 font-semibold" style={{ color: colour, background: pair.against }}>
        Aa
      </span>
      {ratio.toFixed(1)}:1
      {low ? <TriangleAlert className="size-3" aria-hidden="true" /> : <Check className="size-3" aria-hidden="true" />}
      <span className="sr-only">
        {` on ${pair.againstLabel}, ${low ? `below the ${MIN_CONTRAST}:1 text needs` : "easy to read"}`}
      </span>
    </span>
  );
}

// Saturation across, brightness up: dragged with a pointer, or moved with
// the arrow keys (Shift for bigger steps).
function SaturationArea({ hsv, label, onChange }: { hsv: Hsv; label: string; onChange: (hsv: Hsv) => void }) {
  const area = useRef<HTMLDivElement>(null);
  const clamp = (value: number) => Math.min(1, Math.max(0, value));

  function moveTo(event: PointerEvent<HTMLDivElement>) {
    const box = area.current?.getBoundingClientRect();
    if (!box || box.width === 0 || box.height === 0) return;
    onChange({ ...hsv, s: clamp((event.clientX - box.left) / box.width), v: clamp(1 - (event.clientY - box.top) / box.height) });
  }

  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    const step = event.shiftKey ? 0.1 : 0.02;
    const moves: Record<string, Partial<Hsv>> = {
      ArrowLeft: { s: clamp(hsv.s - step) },
      ArrowRight: { s: clamp(hsv.s + step) },
      ArrowUp: { v: clamp(hsv.v + step) },
      ArrowDown: { v: clamp(hsv.v - step) },
    };
    const move = moves[event.key];
    if (!move) return;
    event.preventDefault();
    onChange({ ...hsv, ...move });
  }

  return (
    <div
      ref={area}
      role="slider"
      tabIndex={0}
      aria-label={`${label}: saturation and brightness`}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(hsv.s * 100)}
      aria-valuetext={`Saturation ${Math.round(hsv.s * 100)}%, brightness ${Math.round(hsv.v * 100)}%`}
      onPointerDown={(event) => {
        event.currentTarget.setPointerCapture?.(event.pointerId);
        moveTo(event);
      }}
      onPointerMove={(event) => {
        if (event.buttons === 1) moveTo(event);
      }}
      onKeyDown={onKeyDown}
      className="relative h-36 w-full cursor-crosshair touch-none rounded-md outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
      style={{
        background: `linear-gradient(to top, #000, transparent), linear-gradient(to right, #fff, hsl(${hsv.h} 100% 50%))`,
      }}
    >
      <span
        aria-hidden="true"
        className="pointer-events-none absolute size-4 -translate-x-1/2 translate-y-1/2 rounded-full border-2 border-white shadow-[0_0_0_1px_rgba(0,0,0,0.5)]"
        style={{ left: `${hsv.s * 100}%`, bottom: `${hsv.v * 100}%`, background: hsvToHex(hsv) }}
      />
    </div>
  );
}

function Swatches({ title, colours, current, onPick }: { title: string; colours: PaletteColour[]; current: string; onPick: (colour: string) => void }) {
  if (colours.length === 0) return null;
  return (
    <div className="flex flex-col gap-1">
      <span className="text-xs font-medium text-muted-foreground">{title}</span>
      <div className="flex flex-wrap gap-1.5">
        {colours.map(({ label, colour }) => (
          <button
            key={`${label}-${colour}`}
            type="button"
            aria-label={`${label} (${colour})`}
            aria-pressed={colour === current}
            title={`${label} ${colour}`}
            onClick={() => onPick(colour)}
            className={cn(
              "size-6 rounded-md border border-black/15 outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1 dark:border-white/20",
              colour === current && "ring-2 ring-primary ring-offset-1 ring-offset-popover",
            )}
            style={{ background: colour }}
          />
        ))}
      </div>
    </div>
  );
}

/**
 * A design colour (#498): its name, a hex box (some system pickers have no
 * hex field, #395), a contrast check against what it's read on, and a
 * swatch that opens a picker with a saturation and brightness area, a hue
 * slider, the design's own colours, recent colours, and the eyedropper
 * where the browser has one. Six digits apply as they're typed; a short
 * form like #181 only on leaving the box, since it's also the start of a
 * longer one. Until then the last good colour stays.
 */
export function ColourField({
  id,
  label,
  value,
  note,
  contrast,
  palette = [],
  onChange,
}: {
  id: string;
  label: string;
  value: string;
  note?: string;
  contrast?: ContrastPair;
  palette?: PaletteColour[];
  onChange: (value: string) => void;
}) {
  const [draft, setDraft] = useState(value);
  // A change from the picker (or a reset) replaces what's typed, unless
  // it's the colour typed.
  useEffect(() => setDraft((typed) => (parseHexColour(typed) === value ? typed : value)), [value]);
  const invalid = parseHexColour(draft) === null;

  // Kept apart from `value` so the hue survives a trip through grey or black.
  const [hsv, setHsv] = useState(() => hexToHsv(value));
  useEffect(
    () =>
      setHsv((current) => {
        if (hsvToHex(current) === value) return current;
        const next = hexToHsv(value);
        return next.s === 0 || next.v === 0 ? { ...next, h: current.h } : next;
      }),
    [value],
  );

  const [open, setOpen] = useState(false);
  const openedWith = useRef(value);
  const [recent, setRecent] = useState<PaletteColour[]>([]);
  const Dropper = eyeDropper();

  function pickHsv(next: Hsv) {
    setHsv(next);
    const hex = hsvToHex(next);
    if (hex !== value) onChange(hex);
  }

  function pick(colour: string) {
    const parsed = parseHexColour(colour);
    if (parsed && parsed !== value) onChange(parsed);
  }

  return (
    <div className="flex min-w-0 items-start gap-2">
      <Popover
        open={open}
        onOpenChange={(next) => {
          if (next) {
            openedWith.current = value;
            setRecent(readRecent().map((colour) => ({ label: "Recent", colour })));
          } else if (value !== openedWith.current) {
            remember(value);
          }
          setOpen(next);
        }}
      >
        <PopoverTrigger asChild>
          <button
            type="button"
            aria-label={`Pick ${label}`}
            className="mt-0.5 size-9 shrink-0 cursor-pointer rounded-md border border-input p-1 outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60"
          >
            <span className="block size-full rounded-sm border border-black/10" style={{ background: value }} />
          </button>
        </PopoverTrigger>
        <PopoverContent align="start" className="flex w-64 flex-col gap-3" aria-label={`${label} picker`}>
          <SaturationArea hsv={hsv} label={label} onChange={pickHsv} />
          <input
            type="range"
            min={0}
            max={359}
            step={1}
            value={Math.round(hsv.h)}
            aria-label={`${label}: hue`}
            onChange={(e) => pickHsv({ ...hsv, h: Number(e.target.value) })}
            className="h-3 w-full cursor-pointer appearance-none rounded-full [&::-moz-range-thumb]:size-4 [&::-moz-range-thumb]:rounded-full [&::-moz-range-thumb]:border-2 [&::-moz-range-thumb]:border-white [&::-moz-range-thumb]:bg-transparent [&::-webkit-slider-thumb]:size-4 [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:border-2 [&::-webkit-slider-thumb]:border-white [&::-webkit-slider-thumb]:shadow-[0_0_0_1px_rgba(0,0,0,0.5)]"
            style={{ background: "linear-gradient(to right, #f00, #ff0, #0f0, #0ff, #00f, #f0f, #f00)" }}
          />
          <div className="flex items-center gap-2">
            <span className="size-7 shrink-0 rounded-md border border-black/15" style={{ background: value }} aria-hidden="true" />
            <span className="font-mono text-sm">{value}</span>
            {Dropper ? (
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="ml-auto"
                onClick={() => {
                  new Dropper()
                    .open()
                    .then((result) => {
                      const colour = fromEyeDropper(result.sRGBHex);
                      if (colour) pick(colour);
                    })
                    .catch(() => {
                      // Cancelled with Escape.
                    });
                }}
              >
                <Pipette />
                Pick from screen
              </Button>
            ) : null}
          </div>
          <Swatches title="This design" colours={palette} current={value} onPick={pick} />
          <Swatches title="Recent" colours={recent} current={value} onPick={pick} />
          {contrast ? (
            <p className="flex items-center gap-2 text-xs text-muted-foreground">
              <ContrastChip colour={value} pair={contrast} />
              on {contrast.againstLabel}
            </p>
          ) : null}
        </PopoverContent>
      </Popover>
      <div className="flex min-w-0 flex-col gap-1">
        <Label htmlFor={id}>{label}</Label>
        <div className="flex flex-wrap items-center gap-1.5">
          <Input
            id={id}
            aria-invalid={invalid || undefined}
            aria-describedby={note ? `${id}-note` : undefined}
            value={draft}
            spellCheck={false}
            autoComplete="off"
            maxLength={7}
            onChange={(e) => {
              setDraft(e.target.value);
              const colour = /^#?[0-9a-f]{6}$/i.test(e.target.value.trim()) ? parseHexColour(e.target.value) : null;
              if (colour && colour !== value) onChange(colour);
            }}
            onBlur={() => {
              const colour = parseHexColour(draft);
              if (colour && colour !== value) onChange(colour);
              setDraft(colour ?? value);
            }}
            className="h-7 w-24 font-mono text-xs"
          />
          {contrast ? <ContrastChip colour={value} pair={contrast} /> : null}
        </div>
        {note ? (
          <span id={`${id}-note`} className="text-xs text-muted-foreground">
            {note}
          </span>
        ) : null}
      </div>
    </div>
  );
}
