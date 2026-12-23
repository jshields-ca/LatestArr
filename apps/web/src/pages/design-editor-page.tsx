import { lazy, Suspense, useEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
import { useNavigate, useParams } from "react-router-dom";
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  Bold,
  Braces,
  ChevronRight,
  Code,
  Eye,
  Heading,
  Image as ImageIcon,
  Italic,
  LayoutList,
  Link as LinkIcon,
  List,
  Loader2,
  Megaphone,
  Palette as PaletteIcon,
  PanelBottom,
  PanelTop,
  Pilcrow,
  Plus,
  Rows3,
  Save,
  SlidersHorizontal,
  SquareMousePointer,
  TrendingUp,
  Type,
  X,
} from "lucide-react";

import { ButtonIconPicker } from "@/components/button-icon-picker";
import { ColourField, type ContrastPair, type PaletteColour } from "@/components/colour-field";
import { DesignCodeReference } from "@/components/design-code-reference";
import {
  DateOrderField,
  DesignWordingFields,
  SectionNameInputs,
  UkEnglishButton,
  wordingSummary,
} from "@/components/design-wording-fields";
import { DesignLogoFields } from "@/components/design-logo-fields";
import { type DesignPart, type DesignPartGroup, DesignParts } from "@/components/design-parts";
import { EmailPreviewFrame, PreviewSchemeToggle, usePreviewScheme } from "@/components/email-preview-frame";
import { useHasRole } from "@/components/auth-provider";
import { Button } from "@/components/ui/button";
import { LoadingPlaceholder, Skeleton } from "@/components/ui/skeleton";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { SettingRow } from "@/components/ui/setting-row";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "@/components/ui/use-toast";
import {
  ApiError,
  type CodeCheck,
  codeCheckFrom,
  convertDesignToCode,
  convertDesignToOptions,
  getTemplate,
  listNewsletters,
  previewDesign,
  updateTemplate,
  type Newsletter,
  type Template,
} from "@/lib/api";
import {
  type AdvancedColour,
  type ContrastPart,
  contrastWarnings,
  effectiveColour,
  isBlue,
  isDarkBackground,
  MIN_CONTRAST,
  topEdgeColours,
} from "@/lib/colour";
import {
  type DesignButtons,
  type DesignContent,
  type DesignCta,
  type DesignCtaPlacement,
  type DesignTextAlign,
  type DesignEmptySection,
  type DesignNotice,
  type DesignNoticeType,
  MAX_NOTICE_BODY_LENGTH,
  MAX_NOTICE_TITLE_LENGTH,
  type DesignSummaryLength,
  type DesignTopEdge,
  type DesignLayout,
  type DesignSettings,
  type DesignSourceButtonPlacement,
  ctaIconProblem,
  isBuiltInButtonIcon,
  isCompleteCta,
  isHttpUrl,
  logoProblem,
  previewableCtas,
  moveSection,
  orderedSections,
  MAX_DESIGN_CTAS,
  withDesignDefaults,
} from "@/lib/design";
import { EMAIL_FONT_OPTIONS } from "@/lib/email-fonts";
import { usePageTitle } from "@/lib/page-title";
import { confirmDiscard, useSaveShortcut, useUnsavedChanges } from "@/lib/unsaved-changes";
import { confirmAction } from "@/components/confirm-dialog";
import { cn } from "@/lib/utils";

// CodeMirror is only needed for code designs, so it loads on demand.
const CodeEditor = lazy(() => import("@/components/code-editor"));

const PREVIEW_DELAY_MS = 400;
const SAMPLE = "sample";

const LAYOUTS: { value: DesignLayout; label: string; description: string }[] = [
  { value: "cards", label: "Cards", description: "Poster beside the details" },
  { value: "compact", label: "Compact list", description: "One line per item" },
  { value: "grid", label: "Grid", description: "Posters side by side" },
];

const COLORS: { key: "accent" | "background" | "text" | "muted"; label: string }[] = [
  { key: "accent", label: "Accent" },
  { key: "background", label: "Background" },
  { key: "text", label: "Text" },
  { key: "muted", label: "Secondary text" },
];

const DETAILS: { key: keyof DesignSettings["show"]; label: string }[] = [
  { key: "poster", label: "Poster or cover" },
  { key: "badge", label: "Type badge (Movie, Ebook, ...)" },
  { key: "subtitle", label: "Subtitle (episode, author, ...)" },
  { key: "details", label: "Runtime, pages, platform, rating" },
  { key: "overview", label: "Summary" },
  { key: "dates", label: "Added and release dates" },
];

// The card's top edge (#332). Airmail uses the accent and airmail blue
// unless the design chooses its own colours (#497).
const TOP_EDGES: { value: DesignTopEdge; label: string }[] = [
  { value: "solid", label: "Solid line" },
  { value: "airmail", label: "Airmail stripe" },
];

const SUMMARY_LENGTHS: { value: DesignSummaryLength; label: string }[] = [
  { value: "short", label: "About 2 lines (30 words)" },
  { value: "medium", label: "About 4 lines (60 words)" },
  { value: "long", label: "About 6 lines (100 words)" },
];

const EMPTY_OPTIONS: { value: DesignEmptySection; label: string }[] = [
  { value: "message", label: "Say there's nothing new" },
  { value: "hide", label: "Leave it out" },
  { value: "link", label: "Link to the library" },
  { value: "random", label: "Show a few from the library" },
];

const TEXT_ALIGNS: { value: DesignTextAlign; label: string }[] = [
  { value: "left", label: "Left" },
  { value: "center", label: "Centre" },
  { value: "right", label: "Right" },
];

// Said once wherever there are text boxes, rather than under each.
const FORMAT_HINT_ID = "design-format-hint";

type Format = "bold" | "italic" | "link" | "list";

// The Markdown a toolbar button adds around the selection, and what's
// selected after: the word to type over, or the link's address.
function applyFormat(text: string, start: number, end: number, format: Format): { text: string; start: number; end: number } {
  const selected = text.slice(start, end);
  if (format === "list") {
    const lineStart = text.lastIndexOf("\n", start - 1) + 1;
    const block = text.slice(lineStart, end);
    const listed = block
      .split("\n")
      .map((line) => (/^\s*(-|\d+\.)\s/.test(line) ? line : `- ${line}`))
      .join("\n");
    return { text: text.slice(0, lineStart) + listed + text.slice(end), start: lineStart + listed.length, end: lineStart + listed.length };
  }
  if (format === "link") {
    const label = selected || "link text";
    const inserted = `[${label}](https://)`;
    const url = start + label.length + 3;
    return { text: text.slice(0, start) + inserted + text.slice(end), start: url, end: url + "https://".length };
  }
  const mark = format === "bold" ? "**" : "*";
  const word = selected || (format === "bold" ? "bold text" : "italic text");
  return {
    text: text.slice(0, start) + mark + word + mark + text.slice(end),
    start: start + mark.length,
    end: start + mark.length + word.length,
  };
}

const FORMAT_BUTTONS: { format: Format; label: string; shortcut?: string; Icon: typeof Bold }[] = [
  { format: "bold", label: "Bold", shortcut: "b", Icon: Bold },
  { format: "italic", label: "Italic", shortcut: "i", Icon: Italic },
  { format: "link", label: "Link", shortcut: "k", Icon: LinkIcon },
  { format: "list", label: "List", Icon: List },
];

const ALIGN_ICONS: Record<DesignTextAlign, typeof AlignLeft> = { left: AlignLeft, center: AlignCenter, right: AlignRight };

// The Intro, Notice text or Footer note: Markdown text with a small
// toolbar (#498), and its alignment beside the formatting when the design's
// options build the layout (a code design places it itself).
function NoteField({
  id,
  label,
  placeholder,
  value,
  align,
  showAlign,
  maxLength,
  onChange,
  onAlignChange,
}: {
  id: string;
  label: string;
  placeholder: string;
  value: string;
  align: DesignTextAlign;
  showAlign: boolean;
  maxLength?: number;
  onChange: (value: string) => void;
  onAlignChange: (align: DesignTextAlign) => void;
}) {
  const area = useRef<HTMLTextAreaElement>(null);
  const name = label.replace(" (optional)", "");

  function format(kind: Format) {
    const box = area.current;
    if (!box) return;
    const next = applyFormat(value, box.selectionStart, box.selectionEnd, kind);
    if (maxLength && next.text.length > maxLength) return;
    onChange(next.text);
    requestAnimationFrame(() => {
      box.focus();
      box.setSelectionRange(next.start, next.end);
    });
  }

  return (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={id}>{label}</Label>
      <div className="rounded-md border border-input focus-within:ring-2 focus-within:ring-ring">
        <div className="flex flex-wrap items-center gap-0.5 border-b border-input px-1 py-0.5">
          <div role="group" aria-label={`${name} formatting`} className="flex items-center gap-0.5">
            {FORMAT_BUTTONS.map(({ format: kind, label: buttonLabel, shortcut, Icon }) => (
              <Button
                key={kind}
                type="button"
                variant="ghost"
                size="icon"
                className="size-7"
                aria-label={`${buttonLabel}${shortcut ? ` (Ctrl+${shortcut.toUpperCase()})` : ""}`}
                title={`${buttonLabel}${shortcut ? ` (Ctrl+${shortcut.toUpperCase()})` : ""}`}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => format(kind)}
              >
                <Icon />
              </Button>
            ))}
          </div>
          {showAlign ? (
            <div role="group" aria-label={`${name} alignment`} className="ml-auto flex items-center gap-0.5 border-l border-input pl-1">
              {TEXT_ALIGNS.map((option) => {
                const Icon = ALIGN_ICONS[option.value];
                return (
                  <Button
                    key={option.value}
                    type="button"
                    variant={align === option.value ? "secondary" : "ghost"}
                    size="icon"
                    className="size-7"
                    aria-label={`Align ${option.label.toLowerCase()}`}
                    aria-pressed={align === option.value}
                    title={`Align ${option.label.toLowerCase()}`}
                    onClick={() => onAlignChange(option.value)}
                  >
                    <Icon />
                  </Button>
                );
              })}
            </div>
          ) : null}
        </div>
        <Textarea
          ref={area}
          id={id}
          rows={3}
          placeholder={placeholder}
          value={value}
          maxLength={maxLength}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={(e) => {
            if (!(e.ctrlKey || e.metaKey) || e.altKey || e.shiftKey) return;
            const match = FORMAT_BUTTONS.find((button) => button.shortcut === e.key.toLowerCase());
            if (!match) return;
            e.preventDefault();
            format(match.format);
          }}
          aria-describedby={FORMAT_HINT_ID}
          className="rounded-t-none border-0 focus-visible:ring-0 focus-visible:ring-offset-0"
        />
      </div>
    </div>
  );
}

const NOTICE_TYPES: { value: DesignNoticeType; label: string }[] = [
  { value: "info", label: "Info" },
  { value: "warning", label: "Warning" },
  { value: "alert", label: "Alert" },
];

const NOTICE_PLACEMENTS: { value: DesignNotice["placement"]; label: string }[] = [
  { value: "afterIntro", label: "After the intro" },
  { value: "beforeFooter", label: "Before the footer note" },
];

const CTA_PLACEMENTS: { value: DesignCtaPlacement; label: string }[] = [
  { value: "afterIntro", label: "Below the intro" },
  { value: "beforeIntro", label: "Above the intro" },
  { value: "end", label: "At the end, after the footer note" },
];

// Under each section needs sections; the server puts them after the items otherwise.
const SOURCE_BUTTON_PLACEMENTS: { value: DesignSourceButtonPlacement; label: string }[] = [
  { value: "end", label: "After the items" },
  { value: "sections", label: "Under each section (Movies, TV, Music, ...)" },
  { value: "top", label: "Near the top" },
];

const LOGO_SUMMARY: Record<DesignSettings["logo"]["source"], string> = {
  none: "None",
  upload: "Uploaded image",
  url: "Image URL",
};

// "Intro, Footer note", or "None" when nothing's set.
function listOrNone(parts: (string | false | 0)[]): string {
  const set = parts.filter(Boolean);
  return set.length > 0 ? set.join(", ") : "None";
}

// The sample preview's date range: the 7 days up to today, in the
// design's date order, like formatPeriod in the server's render/dates.ts.
function periodExample(order: DesignSettings["wording"]["dateOrder"], today = new Date()): string {
  const start = new Date(today.getTime() - 7 * 24 * 60 * 60 * 1000);
  const month = (date: Date) => date.toLocaleString("en-US", { month: "short" });
  const [d1, d2, y1, y2] = [start.getDate(), today.getDate(), start.getFullYear(), today.getFullYear()];
  const sameMonth = month(start) === month(today);
  if (order === "dayFirst") {
    if (y1 !== y2) return `${d1} ${month(start)} ${y1} – ${d2} ${month(today)} ${y2}`;
    return sameMonth ? `${d1} – ${d2} ${month(today)} ${y2}` : `${d1} ${month(start)} – ${d2} ${month(today)} ${y2}`;
  }
  if (y1 !== y2) return `${month(start)} ${d1}, ${y1} – ${month(today)} ${d2}, ${y2}`;
  return sameMonth ? `${month(start)} ${d1} – ${d2}, ${y2}` : `${month(start)} ${d1} – ${month(today)} ${d2}, ${y2}`;
}

function fontLabel(font: string): string {
  return EMAIL_FONT_OPTIONS.find((option) => option.value === font)?.label ?? font;
}

function sectionsSummary(sections: DesignSettings["sections"]): string {
  return [
    sections.groupByType ? "Grouped by type" : "One list",
    sections.limit ? `up to ${sections.limit}` : "",
  ]
    .filter(Boolean)
    .join(", ");
}

function itemsSummary({ layout, show }: DesignSettings): string {
  const shown = DETAILS.filter(({ key }) => show[key]).length;
  const details = shown === DETAILS.length ? "all details" : `${shown} of ${DETAILS.length} details`;
  return `${LAYOUTS.find((option) => option.value === layout)?.label}, ${details}`;
}

/** The start of a Markdown note as plain text; the row cuts it to fit. */
function excerpt(markdown: string): string {
  return markdown
    .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/[*_`#]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 80);
}

function quoted(markdown: string): string {
  const text = excerpt(markdown);
  return text ? `“${text}”` : "None";
}

// A collapsible group of a code design's options. An options design lists
// its parts instead (DesignParts).
function Section({
  title,
  summary,
  defaultOpen = false,
  children,
}: {
  title: string;
  summary?: string;
  defaultOpen?: boolean;
  children: ReactNode;
}) {
  return (
    <details open={defaultOpen} className="group rounded-lg border border-border bg-card">
      <summary className="flex cursor-pointer list-none items-center gap-2 px-4 py-3 text-sm [&::-webkit-details-marker]:hidden">
        <span className="shrink-0 font-semibold">{title}</span>
        {/* The summary says what's inside a closed section. Open, the
            section shows that itself, so the summary steps aside. */}
        {summary ? (
          <span className="min-w-0 flex-1 truncate text-right text-xs text-muted-foreground group-open:invisible">{summary}</span>
        ) : (
          <span className="flex-1" />
        )}
        <ChevronRight className="size-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-90" aria-hidden="true" />
      </summary>
      <div className="flex flex-col gap-3 border-t border-border px-4 py-3">{children}</div>
    </details>
  );
}

type NarrowView = "options" | "preview";

// Shown only below the two-column width: the editor's options and its
// preview don't fit side by side on a phone, and stacked, the preview sat
// under some 2,500px of options. It sticks under the app's header, so the
// other view is always one tap away.
function NarrowViewSwitch({ view, onChange, optionsLabel }: { view: NarrowView; onChange: (view: NarrowView) => void; optionsLabel: string }) {
  const views: { value: NarrowView; label: string; Icon: typeof Eye }[] = [
    { value: "options", label: optionsLabel, Icon: SlidersHorizontal },
    { value: "preview", label: "Preview", Icon: Eye },
  ];
  return (
    <div className="sticky top-[calc(3.5rem+3px)] z-10 -mx-4 border-b border-border bg-background/95 px-4 py-2 backdrop-blur lg:hidden">
      <div role="group" aria-label="Show" className="grid grid-cols-2 gap-1 rounded-md border border-input p-0.5">
        {views.map(({ value, label, Icon }) => (
          <Button
            key={value}
            type="button"
            size="sm"
            variant={view === value ? "secondary" : "ghost"}
            aria-pressed={view === value}
            onClick={() => onChange(value)}
          >
            <Icon />
            {label}
          </Button>
        ))}
      </div>
    </div>
  );
}

// A labelled group inside a section, e.g. "Where to watch" under Buttons.
function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <fieldset className="flex flex-col gap-3 border-t border-border pt-3 first:border-t-0 first:pt-0">
      <legend className="float-left mb-1 w-full text-sm font-semibold">
        {title}
      </legend>
      {children}
    </fieldset>
  );
}

// `fallback` says what an unset colour follows; most follow the accent.
type AccentColour = { key: AdvancedColour; label: string; part: ContrastPart; fallback?: string };

// Colours worked out from the main four unless the design sets its own
// (#293, #518), all in Colours since #498.
const DERIVED_COLOURS: AccentColour[] = [
  { key: "buttonBackground", label: "Button colour", part: "buttons" },
  { key: "buttonText", label: "Button text", part: "buttons", fallback: "White" },
  { key: "labelText", label: "Label text", part: "items" },
  { key: "labelBackground", label: "Label background", part: "items" },
  { key: "link", label: "Links", part: "colours" },
  // The count bubbles under the date range (#518).
  { key: "countText", label: "Count text", part: "title", fallback: "Follows Secondary text" },
  { key: "countBackground", label: "Count background", part: "title", fallback: "Follows the page tint" },
];

/** The colours a part of the email offers beside its other options. */
const coloursIn = (part: ContrastPart) => DERIVED_COLOURS.filter((colour) => colour.part === part);

// The colours every picker offers as swatches: the main four, then any the
// design has set itself, each once.
function designPalette(settings: DesignSettings): PaletteColour[] {
  const { colors } = settings;
  const named: PaletteColour[] = [
    ...COLORS.map(({ key, label }) => ({ label, colour: colors[key].toLowerCase() })),
    ...DERIVED_COLOURS.flatMap(({ key, label }) => {
      const own = colors[key];
      return own ? [{ label, colour: own.toLowerCase() }] : [];
    }),
    ...(["first", "second"] as const).flatMap((key) => {
      const own = settings.topEdgeColors[key];
      return own ? [{ label: "Top edge", colour: own.toLowerCase() }] : [];
    }),
  ];
  return named.filter((entry, index) => named.findIndex((other) => other.colour === entry.colour) === index);
}

// What each colour is read against, for the contrast check beside it.
function contrastFor(settings: DesignSettings, key: (typeof COLORS)[number]["key"] | AdvancedColour): ContrastPair | undefined {
  const { colors } = settings;
  const background: ContrastPair = { against: colors.background, againstLabel: "Background" };
  switch (key) {
    case "background":
      return { against: colors.text, againstLabel: "Text" };
    case "accent":
    case "text":
    case "muted":
    case "link":
      return background;
    case "labelText":
      return { against: effectiveColour(colors, "labelBackground"), againstLabel: "Label background" };
    case "labelBackground":
      return { against: effectiveColour(colors, "labelText"), againstLabel: "Label text" };
    case "countText":
      return { against: effectiveColour(colors, "countBackground"), againstLabel: "Count background" };
    case "countBackground":
      return { against: effectiveColour(colors, "countText"), againstLabel: "Count text" };
    case "buttonText":
      return { against: effectiveColour(colors, "buttonBackground"), againstLabel: "Button colour" };
    case "buttonBackground":
      return background;
  }
}

// Colours that otherwise follow a main colour. Each shows what it is now,
// and Reset puts it back to following its default.
function AccentColours({
  colours,
  settings,
  unused = {},
  onChange,
}: {
  colours: AccentColour[];
  settings: DesignSettings;
  // Why a colour has no effect in this design, shown in place of its value.
  unused?: Partial<Record<AdvancedColour, string>>;
  onChange: (key: AdvancedColour, value: string | null) => void;
}) {
  const colors = settings.colors;
  const palette = designPalette(settings);
  return (
    <ul className="flex flex-col gap-3">
      {colours.map(({ key, label, fallback }) => {
        const own = colors[key];
        return (
          <li key={key} className="flex items-start gap-1">
            <ColourField
              id={`design-color-${key}`}
              label={label}
              value={effectiveColour(colors, key)}
              note={unused[key] ?? (own ? undefined : (fallback ?? "Follows the accent"))}
              contrast={unused[key] ? undefined : contrastFor(settings, key)}
              palette={palette}
              onChange={(value) => onChange(key, value)}
            />
            {own ? (
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="ml-auto size-7"
                onClick={() => onChange(key, null)}
                aria-label={`${label}: use the ${key === "buttonText" || fallback ? "default" : "accent"}`}
                title="Reset"
              >
                <X />
              </Button>
            ) : null}
          </li>
        );
      })}
    </ul>
  );
}

// The top edge's colours (#497): one for the solid line, two for airmail's
// dashes. Each shows what it is now; Reset goes back to the default. Both
// are kept when the style changes.
function TopEdgeColours({
  settings,
  only,
  onChange,
}: {
  settings: DesignSettings;
  /** Just these, for the Colours part, which groups them by whether they're changed. */
  only?: readonly ("first" | "second")[];
  onChange: (key: "first" | "second", value: string | null) => void;
}) {
  const shown = topEdgeColours(settings);
  const palette = designPalette(settings);
  const fields: { key: "first" | "second"; label: string; fallback: string }[] =
    settings.topEdge === "airmail"
      ? [
          { key: "first", label: "First dash", fallback: "Follows the accent" },
          {
            key: "second",
            label: "Second dash",
            fallback: isBlue(shown.first) ? "Rose, as the first dash is blue" : "Airmail blue",
          },
        ]
      : [{ key: "first", label: "Line colour", fallback: "Follows the accent" }];
  return (
    <ul className="flex flex-col gap-3">
      {fields.filter(({ key }) => !only || only.includes(key)).map(({ key, label, fallback }) => {
        const own = settings.topEdgeColors[key];
        return (
          <li key={key} className="flex items-start gap-1">
            <ColourField
              id={`design-top-edge-${key}`}
              label={label}
              value={shown[key]}
              note={own ? undefined : fallback}
              palette={palette}
              onChange={(value) => onChange(key, value)}
            />
            {own ? (
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="ml-auto size-7"
                onClick={() => onChange(key, null)}
                aria-label={`${label}: use the default`}
                title="Use default"
              >
                <X />
              </Button>
            ) : null}
          </li>
        );
      })}
    </ul>
  );
}

const BUTTON_SHAPES: { value: DesignButtons["shape"]; label: string }[] = [
  { value: "rounded", label: "Rounded" },
  { value: "square", label: "Square" },
  { value: "pill", label: "Pill" },
];
const BUTTON_FILLS: { value: DesignButtons["style"]; label: string }[] = [
  { value: "filled", label: "Filled" },
  { value: "outline", label: "Outlined" },
];
const BUTTON_SIZES: { value: DesignButtons["size"]; label: string }[] = [
  { value: "regular", label: "Regular" },
  { value: "small", label: "Small" },
];

function ChoiceField<T extends string>({
  id,
  label,
  name,
  value,
  options,
  onChange,
}: {
  id: string;
  label: string;
  // The full name, when the label only makes sense next to its heading.
  name?: string;
  value: T;
  options: readonly { value: T; label: string }[];
  onChange: (value: T) => void;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={id}>{label}</Label>
      <Select id={id} aria-label={name} value={value} onChange={(e) => onChange(e.target.value as T)}>
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </Select>
    </div>
  );
}

// Warns about colour pairs whose text would be hard to read (below WCAG
// AA), without blocking anything: it's the designer's call.
function ContrastNotes({ settings, part }: { settings: DesignSettings; part?: ContrastPart }) {
  const warnings = contrastWarnings(settings).filter((warning) => !part || warning.part === part);
  if (warnings.length === 0) return null;
  return (
    <div role="status" className="rounded-md border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-xs">
      <p className="font-medium">Some text may be hard to read:</p>
      <ul className="mt-1 list-disc pl-4">
        {warnings.map((warning) => (
          <li key={warning.label}>
            {warning.label} ({warning.ratio.toFixed(1)}:1; aim for at least {MIN_CONTRAST}:1)
          </li>
        ))}
      </ul>
    </div>
  );
}

function Swatches({ colours }: { colours: string[] }) {
  return (
    <span className="flex gap-1" aria-hidden="true">
      {colours.map((colour, index) => (
        <span key={index} className="size-4 rounded border border-foreground/25" style={{ background: colour }} />
      ))}
    </span>
  );
}

// Every colour in the design (#498): the main four, then the ones someone
// has changed, with the rest folded away, since most designs never touch
// them. Which is which is settled when the part opens: a colour that moved
// up the moment it changed would take its open picker with it.
function ColoursPart({
  settings,
  unused,
  onMainChange,
  onAccentChange,
  onTopEdgeChange,
}: {
  settings: DesignSettings;
  unused: Partial<Record<AdvancedColour, string>>;
  onMainChange: (key: (typeof COLORS)[number]["key"], value: string) => void;
  onAccentChange: (key: AdvancedColour, value: string | null) => void;
  onTopEdgeChange: (key: "first" | "second", value: string | null) => void;
}) {
  const [changed] = useState(() => ({
    derived: DERIVED_COLOURS.filter(({ key }) => settings.colors[key]),
    edges: (["first", "second"] as const).filter((key) => settings.topEdgeColors[key]),
  }));
  const palette = designPalette(settings);
  const edgeColours = topEdgeColours(settings);
  const edges = settings.topEdge === "airmail" ? (["first", "second"] as const) : (["first"] as const);
  const changedEdges = edges.filter((key) => changed.edges.includes(key));
  const followingEdges = edges.filter((key) => !changed.edges.includes(key));
  const following = DERIVED_COLOURS.filter((colour) => !changed.derived.includes(colour));
  const followingCount = followingEdges.length + following.length;
  const followingSwatches = [
    ...new Set([
      ...followingEdges.map((key) => edgeColours[key]),
      ...following.map(({ key }) => effectiveColour(settings.colors, key)),
    ]),
  ].slice(0, 5);

  return (
    <>
      <ContrastNotes settings={settings} />
      <Group title="Main colours">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
          {COLORS.map(({ key, label }) => (
            <ColourField
              key={key}
              id={`design-color-${key}`}
              label={label}
              value={settings.colors[key]}
              contrast={contrastFor(settings, key)}
              palette={palette}
              onChange={(value) => onMainChange(key, value)}
            />
          ))}
        </div>
        <p className="text-xs text-muted-foreground">
          {isDarkBackground(settings.colors.background)
            ? "This design is already dark, so email apps in dark mode show it as it is. Light and Dark previews look the same. Gmail's iPhone app may still turn it light, with dark text in place of light, so send yourself a test there before relying on it."
            : "Email apps in dark mode show a dark version worked out from these colours, with Text as the background and Background as the text. Switch the preview to Dark to check it."}
        </p>
      </Group>
      {changed.derived.length + changedEdges.length > 0 ? (
        <Group title="You changed these">
          {changedEdges.length > 0 ? <TopEdgeColours settings={settings} only={changedEdges} onChange={onTopEdgeChange} /> : null}
          {changed.derived.length > 0 ? (
            <AccentColours colours={changed.derived} settings={settings} unused={unused} onChange={onAccentChange} />
          ) : null}
        </Group>
      ) : null}
      {followingCount > 0 ? (
        <details className="group border-t border-border pt-3">
          <summary className="flex min-h-9 cursor-pointer list-none items-center gap-2 rounded-md text-sm font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring [&::-webkit-details-marker]:hidden">
            <ChevronRight className="size-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-90" aria-hidden="true" />
            <span className="flex-1">
              {followingCount}
              {changed.derived.length + changedEdges.length > 0 ? " more" : " others"} follow the main colours
            </span>
            <Swatches colours={followingSwatches} />
          </summary>
          <div className="flex flex-col gap-3 pt-3">
            <p className="text-xs text-muted-foreground">
              Each follows a main colour until you change it. Filled buttons use Button colour and Button text; outlined
              buttons use Button colour for their text and border.
            </p>
            {followingEdges.length > 0 ? (
              <TopEdgeColours settings={settings} only={followingEdges} onChange={onTopEdgeChange} />
            ) : null}
            <AccentColours colours={following} settings={settings} unused={unused} onChange={onAccentChange} />
          </div>
        </details>
      ) : null}
    </>
  );
}

// Each section's name and, when the design has a heading for each type,
// its place: one list, where names were once in a panel of their own.
function SectionList({
  order,
  grouped,
  wording,
  onWordingChange,
  onMove,
}: {
  order: DesignSettings["sections"]["order"];
  grouped: boolean;
  wording: DesignSettings["wording"];
  onWordingChange: (wording: DesignSettings["wording"]) => void;
  onMove: (index: number, direction: -1 | 1) => void;
}) {
  return (
    <div role="group" aria-labelledby="design-section-names" aria-describedby="design-section-names-hint" className="flex flex-col gap-2 border-t border-border pt-3">
      <p id="design-section-names" className="text-sm font-medium">
        {grouped ? "Order and names" : "Names"}
      </p>
      <p id="design-section-names-hint" className="text-xs text-muted-foreground">
        A name goes on its section&apos;s heading, its Browse button, the counts under the title, and its items&apos;
        badges. The second box is for one of them. Leave a box blank to keep the usual name.
      </p>
      <ol className="flex flex-col divide-y divide-border rounded-md border border-border" aria-label="Section order">
        {orderedSections(order).map((section, index, sections) => (
          <li key={section.label} className="flex flex-wrap items-center gap-x-2 gap-y-1.5 px-2 py-2 text-sm sm:flex-nowrap">
            <span className="min-w-0 flex-1 font-medium sm:w-20 sm:flex-none">{section.label}</span>
            {grouped ? (
              <span className="flex sm:order-last">
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="size-7"
                  aria-label={`Move ${section.label} up`}
                  title="Move up"
                  disabled={index === 0}
                  onClick={() => onMove(index, -1)}
                >
                  <ArrowUp />
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="size-7"
                  aria-label={`Move ${section.label} down`}
                  title="Move down"
                  disabled={index === sections.length - 1}
                  onClick={() => onMove(index, 1)}
                >
                  <ArrowDown />
                </Button>
              </span>
            ) : null}
            <span className="grid min-w-0 basis-full grid-cols-2 gap-2 sm:flex-1 sm:basis-0">
              <SectionNameInputs sectionKey={section.nameKey} wording={wording} onChange={onWordingChange} />
            </span>
          </li>
        ))}
      </ol>
    </div>
  );
}

// Up to 4 {label, url} buttons. An incomplete row says what it's missing
// and holds back Save (and is left out of the preview) until it's done.
function CtaRows({ ctas, onChange }: { ctas: DesignCta[]; onChange: (ctas: DesignCta[]) => void }) {
  // Moves a button (#401), and keeps focus on its arrow at the new place, or
  // on the other arrow once it reaches the top or bottom.
  function move(index: number, direction: -1 | 1) {
    const to = index + direction;
    const next = [...ctas];
    [next[index], next[to]] = [next[to]!, next[index]!];
    onChange(next);
    const atEnd = to === 0 || to === ctas.length - 1;
    const arrow = atEnd ? (direction === -1 ? "down" : "up") : direction === -1 ? "up" : "down";
    requestAnimationFrame(() => document.getElementById(`design-cta-${arrow}-${to}`)?.focus());
  }

  return (
    <div className="flex flex-col gap-2">
      {ctas.length === 0 ? (
        <p className="text-sm text-muted-foreground">Up to {MAX_DESIGN_CTAS} links of your own, e.g. to your Plex app or a request page.</p>
      ) : (
        <ul className="flex flex-col gap-2">
          {ctas.map((cta, index) => {
            const incomplete = !(cta.label.trim() && isHttpUrl(cta.url));
            const hintId = `design-cta-hint-${index}`;
            const iconProblem = ctaIconProblem(cta.icon);
            const iconAddress = cta.icon !== null && cta.icon !== undefined && !isBuiltInButtonIcon(cta.icon);
            const iconHintId = `design-cta-icon-hint-${index}`;
            const setIcon = (icon: string | null) => onChange(ctas.map((c, i) => (i === index ? { ...c, icon } : c)));
            // Named by the label when it has one, so "Move Request a film up".
            const name = cta.label.trim() || `button ${index + 1}`;
            return (
              <li key={index} className="flex flex-col gap-1">
                <div className="flex flex-wrap items-center gap-2">
                  <ButtonIconPicker
                    id={`design-cta-icon-${index}`}
                    label={`Button ${index + 1} icon`}
                    icon={cta.icon}
                    onChange={setIcon}
                    // Its own line on a phone, so the label keeps its room.
                    className="shrink-0 basis-full sm:w-40 sm:basis-auto"
                  />
                  <Input
                    aria-label={`Button ${index + 1} label`}
                    placeholder="Label"
                    value={cta.label}
                    onChange={(e) => onChange(ctas.map((c, i) => (i === index ? { ...c, label: e.target.value } : c)))}
                    aria-describedby={incomplete ? hintId : undefined}
                    className="min-w-0 flex-1"
                  />
                  {ctas.length > 1 ? (
                    <span className="flex">
                      <Button
                        id={`design-cta-up-${index}`}
                        type="button"
                        variant="ghost"
                        size="icon"
                        aria-label={`Move ${name} up`}
                        title="Move up"
                        disabled={index === 0}
                        onClick={() => move(index, -1)}
                      >
                        <ArrowUp />
                      </Button>
                      <Button
                        id={`design-cta-down-${index}`}
                        type="button"
                        variant="ghost"
                        size="icon"
                        aria-label={`Move ${name} down`}
                        title="Move down"
                        disabled={index === ctas.length - 1}
                        onClick={() => move(index, 1)}
                      >
                        <ArrowDown />
                      </Button>
                    </span>
                  ) : null}
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    aria-label={`Remove button ${index + 1}`}
                    title="Remove"
                    onClick={() => onChange(ctas.filter((_, i) => i !== index))}
                  >
                    <X />
                  </Button>
                  <Input
                    aria-label={`Button ${index + 1} URL`}
                    placeholder="https://..."
                    value={cta.url}
                    onChange={(e) => onChange(ctas.map((c, i) => (i === index ? { ...c, url: e.target.value } : c)))}
                    aria-describedby={incomplete ? hintId : undefined}
                    className="basis-full"
                  />
                  {iconAddress ? (
                    <Input
                      aria-label={`Button ${index + 1} icon address`}
                      placeholder="https://.../icon.png"
                      value={cta.icon ?? ""}
                      onChange={(e) => setIcon(e.target.value)}
                      aria-describedby={iconHintId}
                      aria-invalid={Boolean(cta.icon) && iconProblem !== null}
                      className="basis-full"
                    />
                  ) : null}
                </div>
                {incomplete ? (
                  <p id={hintId} className="text-xs text-muted-foreground">
                    Add a label and a full link starting with https:// to use this button.
                  </p>
                ) : null}
                {iconAddress ? (
                  <p id={iconHintId} className="text-xs text-muted-foreground">
                    {iconProblem ??
                      "A small square PNG, JPEG or GIF works best. A copy goes in each email, so it shows even if the address changes."}
                  </p>
                ) : null}
              </li>
            );
          })}
        </ul>
      )}
      {ctas.length < MAX_DESIGN_CTAS ? (
        <div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => onChange([...ctas, { label: "", url: "", icon: null }])}
          >
            <Plus />
            Add button
          </Button>
        </div>
      ) : null}
    </div>
  );
}

// What Save compares against: an options design's code is irrelevant, and a
// code design's options (other than its text and buttons) are unused.
function snapshotOf(name: string, settings: DesignSettings, mode: Template["mode"], code: string): string {
  return JSON.stringify(mode === "code" ? { name, mode, content: settings.content, code } : { name, mode, settings });
}

export function DesignEditorPage() {
  // Viewers can open a design and preview it, but not change it.
  const canEdit = useHasRole("editor");
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [name, setName] = useState("");
  usePageTitle(name ? `${name} · Designs` : "Designs");
  const [settings, setSettings] = useState<DesignSettings | null>(null);
  // A code design renders from `code`; `settings` then only supplies its
  // intro, footer note, and buttons.
  const [mode, setMode] = useState<Template["mode"]>("design");
  const [code, setCode] = useState("");
  const [codeVersion, setCodeVersion] = useState(0);
  const [codeCheck, setCodeCheck] = useState<CodeCheck>({ errors: [], warnings: [] });
  const [converting, setConverting] = useState(false);
  const [savedSnapshot, setSavedSnapshot] = useState("");
  const [loadError, setLoadError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  const [newsletters, setNewsletters] = useState<Newsletter[]>([]);
  const [previewSource, setPreviewSource] = useState(SAMPLE);
  const [previewHtml, setPreviewHtml] = useState<string | null>(null);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const [previewing, setPreviewing] = useState(false);
  const previewRequest = useRef(0);
  const [previewScheme, setPreviewScheme] = usePreviewScheme();
  // Below the two-column width there's room for one column at a time, so a
  // switch at the top chooses it (#332). Each view keeps its own scroll
  // position: checking the preview and coming back lands on the option
  // being edited, not at the top of a long list.
  const [narrowView, setNarrowView] = useState<NarrowView>("options");
  // The part of an options design that's open; null shows the list.
  const [openPart, setOpenPart] = useState<string | null>(null);
  const scrollByView = useRef<Record<NarrowView, number>>({ options: 0, preview: 0 });
  const narrowViewShown = useRef(narrowView);
  function showNarrowView(next: NarrowView) {
    if (next === narrowView) return;
    scrollByView.current[narrowView] = window.scrollY;
    setNarrowView(next);
  }
  useEffect(() => {
    if (narrowViewShown.current === narrowView) return;
    narrowViewShown.current = narrowView;
    window.scrollTo({ top: scrollByView.current[narrowView] });
  }, [narrowView]);

  const dirty = settings !== null && snapshotOf(name, settings, mode, code) !== savedSnapshot;
  const ctasComplete = settings?.content.ctas.every(isCompleteCta) ?? true;
  const logoReady = settings ? logoProblem(settings.logo) === null : true;

  function load(template: Template) {
    const loaded = withDesignDefaults(template.settings);
    const loadedCode = template.compiledMjml ?? "";
    setName(template.name);
    setSettings(loaded);
    setMode(template.mode);
    setCode(loadedCode);
    setCodeVersion((version) => version + 1);
    setSavedSnapshot(snapshotOf(template.name, loaded, template.mode, loadedCode));
  }

  useEffect(() => {
    if (!id) return;
    getTemplate(id)
      .then(({ template }) => load(template))
      .catch((err) => setLoadError(err instanceof ApiError ? err.message : "Couldn't load this design."));
    listNewsletters()
      .then(({ newsletters: loaded }) => setNewsletters(loaded))
      .catch(() => setNewsletters([]));
  }, [id]);

  // Re-render the preview shortly after the last change, ignoring any
  // response that arrives after a newer request was made.
  useEffect(() => {
    if (!settings) return;
    const request = ++previewRequest.current;
    const timer = setTimeout(() => {
      setPreviewing(true);
      // A half-typed button or logo URL would fail validation; preview the rest.
      const previewable = {
        ...settings,
        content: { ...settings.content, ctas: previewableCtas(settings.content.ctas) },
        logo: logoProblem(settings.logo) ? { ...settings.logo, source: "none" as const } : settings.logo,
      };
      const source = previewSource === SAMPLE ? undefined : previewSource;
      previewDesign(previewable, source, mode === "code" ? code : undefined)
        .then(({ html, warnings }) => {
          if (request !== previewRequest.current) return;
          setPreviewHtml(html);
          setPreviewError(null);
          setCodeCheck({ errors: [], warnings: warnings ?? [] });
        })
        .catch((err) => {
          if (request !== previewRequest.current) return;
          const check = codeCheckFrom(err);
          if (check) setCodeCheck(check);
          setPreviewError(err instanceof ApiError ? err.message : "Couldn't update the preview.");
        })
        .finally(() => {
          if (request === previewRequest.current) setPreviewing(false);
        });
    }, PREVIEW_DELAY_MS);
    return () => clearTimeout(timer);
  }, [settings, previewSource, mode, code]);

  useUnsavedChanges(canEdit && dirty);
  const canSave = canEdit && dirty && !saving && Boolean(name.trim()) && ctasComplete && logoReady;
  useSaveShortcut(() => void handleSave(), canSave);

  function update(change: (current: DesignSettings) => DesignSettings) {
    setSettings((current) => (current ? change(current) : current));
  }

  async function handleSave() {
    if (!id || !settings) return;
    setSaving(true);
    setSaveError(null);
    try {
      const { template } = await updateTemplate(
        id,
        mode === "code" ? { name, mode, settings, compiledMjml: code } : { name, mode, settings },
      );
      const saved = withDesignDefaults(template.settings);
      setSettings(saved);
      setSavedSnapshot(snapshotOf(template.name, saved, template.mode, template.compiledMjml ?? ""));
      toast({ variant: "success", title: "Design saved", description: template.name });
    } catch (err) {
      const check = codeCheckFrom(err);
      if (check) setCodeCheck(check);
      setSaveError(err instanceof ApiError ? err.message : "Couldn't save this design.");
    } finally {
      setSaving(false);
    }
  }

  async function handleConvertToOptions() {
    if (!id) return;
    if (dirty) {
      toast({ variant: "destructive", title: "Save your changes first", description: "Then switch this design back to options." });
      return;
    }
    const confirmed = await confirmAction({
      title: "Go back to options?",
      description:
        "The design goes back to the options it had when you switched to code, keeping its intro, footer note and buttons. Changes you made to the code will be lost. A design that started as code (from the old template builder) gets the default options.",
      confirmLabel: "Back to options",
      destructive: true,
    });
    if (!confirmed) return;
    setConverting(true);
    try {
      const { template } = await convertDesignToOptions(id);
      load(template);
      toast({ variant: "success", title: "Now editing with options", description: template.name });
    } catch (err) {
      setSaveError(err instanceof ApiError ? err.message : "Couldn't switch this design back to options.");
    } finally {
      setConverting(false);
    }
  }

  async function handleConvertToCode() {
    if (!id) return;
    if (dirty) {
      toast({ variant: "destructive", title: "Save your changes first", description: "Then switch this design to code." });
      return;
    }
    const confirmed = await confirmAction({
      title: "Edit this design as code?",
      description:
        "You'll start from the markup its current options produce, and the options won't apply any more. To keep an options version, duplicate the design first.",
      confirmLabel: "Edit as code",
    });
    if (!confirmed) return;
    setConverting(true);
    try {
      const { template } = await convertDesignToCode(id);
      load(template);
      toast({ variant: "success", title: "Now editing as code", description: template.name });
    } catch (err) {
      setSaveError(err instanceof ApiError ? err.message : "Couldn't switch this design to code.");
    } finally {
      setConverting(false);
    }
  }

  async function handleBack() {
    if (!(await confirmDiscard(canEdit && dirty))) return;
    navigate("/designs");
  }

  function moveSectionAt(index: number, direction: -1 | 1) {
    update((current) => ({
      ...current,
      sections: { ...current.sections, order: moveSection(current.sections.order, index, direction) },
    }));
  }

  if (loadError) {
    return (
      <p role="alert" className="text-sm text-destructive">
        {loadError}
      </p>
    );
  }

  if (!settings) {
    return (
      <LoadingPlaceholder label="Loading design..." className="flex flex-col gap-4">
        <div className="flex items-center justify-between gap-4">
          <Skeleton className="h-8 w-56 max-w-full" />
          <Skeleton className="h-9 w-28 shrink-0" />
        </div>
        <div className="grid gap-4 lg:grid-cols-[minmax(0,26rem)_minmax(0,1fr)]">
          <div className="flex flex-col gap-3">
            {Array.from({ length: 6 }, (_, i) => (
              <Skeleton key={i} className="h-14 rounded-xl" />
            ))}
          </div>
          <Skeleton className="hidden h-[75dvh] rounded-xl lg:block" />
        </div>
      </LoadingPlaceholder>
    );
  }

  const isDesign = mode === "design";
  const setAccentColour = (key: AdvancedColour, value: string | null) =>
    update((c) => ({ ...c, colors: { ...c.colors, [key]: value } }));
  const setTopEdgeColour = (key: "first" | "second", value: string | null) =>
    update((c) => ({ ...c, topEdgeColors: { ...c.topEdgeColors, [key]: value } }));
  const setWording = (wording: DesignSettings["wording"]) => update((c) => ({ ...c, wording }));
  const content = settings.content;
  const setContent = (change: Partial<DesignContent>) => update((c) => ({ ...c, content: { ...c.content, ...change } }));
  const ownButtons = content.ctas.filter(isCompleteCta).length;
  // Outlined buttons ignore Button text (#394). The Where to watch style
  // also covers the Browse link, so it counts even with those buttons off.
  const anyFilledButton =
    (ownButtons > 0 && settings.buttons.style === "filled") || settings.buttons.sourceStyle === "filled";
  const unusedColours = anyFilledButton ? {} : { buttonText: "Not used: every button is outlined" };
  const sourceButtonPlacement =
    content.sourceButtons.placement === "sections" && !settings.sections.groupByType ? "end" : content.sourceButtons.placement;

  const logoFields = (
    <DesignLogoFields logo={settings.logo} showLayout={isDesign} onChange={(logo) => update((c) => ({ ...c, logo }))} />
  );

  const formatHint = (
    <p id={FORMAT_HINT_ID} className="text-xs text-muted-foreground">
      Format with the toolbar, or type **bold**, *italic*, [link text](https://example.com), and lists starting
      with - or 1.
    </p>
  );
  const introField = (
    <NoteField
      id="design-intro"
      label="Intro (optional)"
      placeholder="A note above the items, e.g. a quick update."
      value={content.intro}
      align={content.introAlign}
      showAlign={isDesign}
      onChange={(intro) => setContent({ intro })}
      onAlignChange={(introAlign) => setContent({ introAlign })}
    />
  );
  const noticeFields = (
    <>
      <p className="text-xs text-muted-foreground">
        A highlighted box for something people shouldn&apos;t miss. Shown when it has a title or text.
      </p>
      <div className="grid grid-cols-2 gap-3">
        <ChoiceField
          id="design-notice-type"
          label="Type"
          name="Notice type"
          value={content.notice.type}
          options={NOTICE_TYPES}
          onChange={(type) => setContent({ notice: { ...content.notice, type } })}
        />
        {isDesign ? (
          <ChoiceField
            id="design-notice-placement"
            label="Where it goes"
            name="Where the notice goes"
            value={content.notice.placement}
            options={NOTICE_PLACEMENTS}
            onChange={(placement) => setContent({ notice: { ...content.notice, placement } })}
          />
        ) : null}
      </div>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="design-notice-title">Notice title</Label>
        <Input
          id="design-notice-title"
          placeholder="e.g. Maintenance on Saturday"
          maxLength={MAX_NOTICE_TITLE_LENGTH}
          value={content.notice.title}
          onChange={(e) => setContent({ notice: { ...content.notice, title: e.target.value } })}
        />
      </div>
      <NoteField
        id="design-notice-body"
        label="Notice text"
        placeholder="e.g. Plex will be down from 9 to 11 AM."
        value={content.notice.body}
        align="left"
        showAlign={false}
        maxLength={MAX_NOTICE_BODY_LENGTH}
        onChange={(body) => setContent({ notice: { ...content.notice, body } })}
        onAlignChange={() => {}}
      />
    </>
  );
  const footerField = (
    <NoteField
      id="design-footer"
      label="Footer note (optional)"
      placeholder="A note near the bottom, above the LatestArr credit line."
      value={content.footerNote}
      align={content.footerAlign}
      showAlign={isDesign}
      onChange={(footerNote) => setContent({ footerNote })}
      onAlignChange={(footerAlign) => setContent({ footerAlign })}
    />
  );
  const buttonsSummary = listOrNone([
    ownButtons > 0 && `${ownButtons} of your own`,
    isDesign && content.sourceButtons.enabled && "Where to watch",
  ]);
  const buttonsFields = (
    <>
      <Group title="Your buttons">
        <CtaRows ctas={content.ctas} onChange={(ctas) => setContent({ ctas })} />
        {isDesign && content.ctas.length > 0 ? (
          <div className="grid grid-cols-2 gap-3">
            <ChoiceField
              id="design-cta-placement"
              label="Where they go"
              name="Where your buttons go"
              value={content.ctaPlacement}
              options={CTA_PLACEMENTS}
              onChange={(ctaPlacement) => setContent({ ctaPlacement })}
            />
            <ChoiceField
              id="design-button-style"
              label="Style"
              name="Your buttons style"
              value={settings.buttons.style}
              options={BUTTON_FILLS}
              onChange={(style) => update((c) => ({ ...c, buttons: { ...c.buttons, style } }))}
            />
          </div>
        ) : null}
      </Group>
      {isDesign ? (
        <>
          <Group title="Where to watch">
            <SettingRow
              label="Where to watch buttons"
              description="A button for each linked source with a public URL, like Watch on Plex or Play on RomM. They have their own style, outlined at first, which the Browse link for a section with nothing new also follows."
              htmlFor="design-source-buttons"
              className="py-1"
              control={
                <Switch
                  id="design-source-buttons"
                  checked={content.sourceButtons.enabled}
                  onCheckedChange={(enabled) => setContent({ sourceButtons: { ...content.sourceButtons, enabled } })}
                />
              }
            />
            {content.sourceButtons.enabled ? (
              <div className="grid grid-cols-2 gap-3">
                <ChoiceField
                  id="design-source-button-placement"
                  label="Where they go"
                  name="Where the Where to watch buttons go"
                  value={sourceButtonPlacement}
                  options={SOURCE_BUTTON_PLACEMENTS.filter((option) => settings.sections.groupByType || option.value !== "sections")}
                  onChange={(placement) => setContent({ sourceButtons: { ...content.sourceButtons, placement } })}
                />
                <ChoiceField
                  id="design-button-sourceStyle"
                  label="Style"
                  name="Where to watch buttons style"
                  value={settings.buttons.sourceStyle}
                  options={BUTTON_FILLS}
                  onChange={(sourceStyle) => update((c) => ({ ...c, buttons: { ...c.buttons, sourceStyle } }))}
                />
              </div>
            ) : null}
            {content.sourceButtons.enabled ? (
              <SettingRow
                label="Show each app's icon"
                description="The Plex, Jellyfin or RomM icon before the words, for apps LatestArr has one for."
                htmlFor="design-source-button-icons"
                className="py-1"
                control={
                  <Switch
                    id="design-source-button-icons"
                    checked={content.sourceButtons.icons}
                    onCheckedChange={(icons) => setContent({ sourceButtons: { ...content.sourceButtons, icons } })}
                  />
                }
              />
            ) : null}
          </Group>
          <Group title="Look of all buttons">
            <div className="grid grid-cols-2 gap-3">
              <ChoiceField
                id="design-button-shape"
                label="Shape"
                value={settings.buttons.shape}
                options={BUTTON_SHAPES}
                onChange={(shape) => update((c) => ({ ...c, buttons: { ...c.buttons, shape } }))}
              />
              <ChoiceField
                id="design-button-size"
                label="Size"
                value={settings.buttons.size}
                options={BUTTON_SIZES}
                onChange={(size) => update((c) => ({ ...c, buttons: { ...c.buttons, size } }))}
              />
            </div>
            <AccentColours
              colours={coloursIn("buttons")}
              settings={settings}
              unused={unusedColours}
              onChange={setAccentColour}
            />
            <ContrastNotes settings={settings} part="buttons" />
          </Group>
        </>
      ) : null}
    </>
  );

  const warnings = contrastWarnings(settings);
  const contrastWarning = (part: ContrastPart) =>
    warnings.some((warning) => warning.part === part) ? "Some text may be hard to read" : undefined;
  const renamed = Object.values(settings.wording.sectionNames).filter((name) => name.plural.trim()).length;

  const noticePart: DesignPart = {
    id: "notice",
    title: "Notice",
    Icon: Megaphone,
    summary: excerpt(content.notice.title) || excerpt(content.notice.body) || "None",
    content: (
      <>
        {noticeFields}
        {formatHint}
      </>
    ),
  };

  // Every option of an options design, by the part of the email it changes.
  // Each colour is in Colours, and its part offers the same one again.
  const partGroups: DesignPartGroup[] = [
    {
      title: "The whole email",
      parts: [
        {
          id: "colours",
          title: "Colours",
          Icon: PaletteIcon,
          summary: <Swatches colours={COLORS.map(({ key }) => settings.colors[key])} />,
          warning: contrastWarning("colours"),
          content: (
            <ColoursPart
              settings={settings}
              unused={unusedColours}
              onMainChange={(key, value) => update((c) => ({ ...c, colors: { ...c.colors, [key]: value } }))}
              onAccentChange={setAccentColour}
              onTopEdgeChange={setTopEdgeColour}
            />
          ),
        },
        {
          id: "font",
          title: "Font",
          Icon: Type,
          summary: fontLabel(settings.font),
          content: (
            <ChoiceField
              id="design-font"
              label="Font"
              value={settings.font}
              options={EMAIL_FONT_OPTIONS}
              onChange={(font) => update((c) => ({ ...c, font }))}
            />
          ),
        },
        {
          id: "items",
          title: "Items",
          Icon: LayoutList,
          summary: itemsSummary(settings),
          warning: contrastWarning("items"),
          content: (
            <>
              <fieldset className="flex flex-col gap-2">
                <legend className="sr-only">Item layout</legend>
                {LAYOUTS.map((layout) => (
                  <label
                    key={layout.value}
                    className={cn(
                      "grid cursor-pointer grid-cols-[auto_1fr] items-center gap-x-3 rounded-md border border-border px-3 py-2 text-sm has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring",
                      settings.layout === layout.value && "border-primary bg-primary/5",
                    )}
                  >
                    <input
                      type="radio"
                      name="design-layout"
                      value={layout.value}
                      checked={settings.layout === layout.value}
                      onChange={() => update((c) => ({ ...c, layout: layout.value }))}
                      className="row-span-2 accent-primary"
                    />
                    <span className="font-medium">{layout.label}</span>
                    <span className="text-xs text-muted-foreground">{layout.description}</span>
                  </label>
                ))}
              </fieldset>
              {DETAILS.map(({ key, label }) => (
                <SettingRow
                  key={key}
                  label={label}
                  htmlFor={`design-show-${key}`}
                  className="py-1"
                  control={
                    <Switch
                      id={`design-show-${key}`}
                      checked={settings.show[key]}
                      onCheckedChange={(checked) => update((c) => ({ ...c, show: { ...c.show, [key]: checked } }))}
                    />
                  }
                />
              ))}
              {settings.show.overview ? (
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="design-summary-length">Summary length</Label>
                  <Select
                    id="design-summary-length"
                    value={settings.summaryLength}
                    onChange={(e) => update((c) => ({ ...c, summaryLength: e.target.value as DesignSummaryLength }))}
                  >
                    {SUMMARY_LENGTHS.map((option) => (
                      <option key={option.value} value={option.value}>
                        {option.label}
                      </option>
                    ))}
                  </Select>
                </div>
              ) : null}
              <SettingRow
                label="Group a show's new episodes"
                description="Several new episodes of one show or podcast share a row, listed under its title."
                htmlFor="design-group-episodes"
                className="py-1"
                control={
                  <Switch
                    id="design-group-episodes"
                    checked={settings.sections.groupEpisodes}
                    onCheckedChange={(checked) =>
                      update((c) => ({ ...c, sections: { ...c.sections, groupEpisodes: checked } }))
                    }
                  />
                }
              />
              <Group title="Colours">
                <AccentColours colours={coloursIn("items")} settings={settings} onChange={setAccentColour} />
                <ContrastNotes settings={settings} part="items" />
              </Group>
            </>
          ),
        },
      ],
    },
    {
      title: "From top to bottom",
      parts: [
        {
          id: "top-edge",
          title: "Top edge",
          Icon: PanelTop,
          summary: TOP_EDGES.find((edge) => edge.value === settings.topEdge)?.label,
          content: (
            <>
              <ChoiceField
                id="design-top-edge"
                label="Top edge"
                value={settings.topEdge}
                options={TOP_EDGES}
                onChange={(topEdge) => update((c) => ({ ...c, topEdge }))}
              />
              <TopEdgeColours settings={settings} onChange={setTopEdgeColour} />
            </>
          ),
        },
        {
          id: "logo",
          title: "Logo",
          Icon: ImageIcon,
          summary: LOGO_SUMMARY[settings.logo.source],
          warning: logoReady ? undefined : "Needs finishing before you can save",
          content: logoFields,
        },
        {
          id: "title",
          title: "Title, dates and counts",
          Icon: Heading,
          summary: settings.showLookbackLine ? "Shown" : "Title only",
          warning: settings.showLookbackLine ? contrastWarning("title") : undefined,
          content: (
            <>
              <p className="text-xs text-muted-foreground">The title is the newsletter&apos;s name.</p>
              <SettingRow
                label="Show the date range and counts"
                description={`"${periodExample(settings.wording.dateOrder)} · 10 new" and a count for each type, under the title, as in the sample preview.`}
                htmlFor="design-lookback"
                className="py-1"
                control={
                  <Switch
                    id="design-lookback"
                    checked={settings.showLookbackLine}
                    onCheckedChange={(checked) => update((c) => ({ ...c, showLookbackLine: checked }))}
                  />
                }
              />
              {settings.showLookbackLine ? (
                <Group title="Count colours">
                  <AccentColours colours={coloursIn("title")} settings={settings} onChange={setAccentColour} />
                  <ContrastNotes settings={settings} part="title" />
                </Group>
              ) : null}
              <DateOrderField wording={settings.wording} onChange={setWording} />
              <UkEnglishButton wording={settings.wording} onChange={setWording} />
            </>
          ),
        },
        {
          id: "intro",
          title: "Intro",
          Icon: Pilcrow,
          summary: quoted(content.intro),
          content: (
            <>
              {introField}
              {formatHint}
            </>
          ),
        },
        ...(content.notice.placement === "afterIntro" ? [noticePart] : []),
        {
          id: "sections",
          title: "Sections",
          Icon: Rows3,
          summary: [sectionsSummary(settings.sections), renamed ? `${renamed} renamed` : ""].filter(Boolean).join(", "),
          content: (
            <>
              <SettingRow
                label="Group by type"
                description="A heading for each type (Movies, TV, Books, ...), in the order below."
                htmlFor="design-group"
                className="py-1"
                control={
                  <Switch
                    id="design-group"
                    checked={settings.sections.groupByType}
                    onCheckedChange={(checked) =>
                      update((c) => ({ ...c, sections: { ...c.sections, groupByType: checked } }))
                    }
                  />
                }
              />
              <SectionList
                order={settings.sections.order}
                grouped={settings.sections.groupByType}
                wording={settings.wording}
                onWordingChange={setWording}
                onMove={moveSectionAt}
              />
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="design-limit">
                  {settings.sections.groupByType ? "Most items per section" : "Most items in total"}
                </Label>
                {/* 1–100, matching MAX_SHOWN_ITEMS in apps/server/src/render/design.ts. */}
                <Input
                  aria-describedby="design-limit-hint"
                  id="design-limit"
                  type="number"
                  min={1}
                  max={100}
                  placeholder="Up to 100"
                  value={settings.sections.limit ?? ""}
                  onChange={(e) => {
                    const value = e.target.value === "" ? null : Math.max(1, Math.min(100, Number(e.target.value)));
                    update((c) => ({ ...c, sections: { ...c.sections, limit: value } }));
                  }}
                  className="w-32"
                />
                <p id="design-limit-hint" className="text-xs text-muted-foreground">
                  From 1 to 100. Leave it blank for up to 100.
                </p>
              </div>
              <SettingRow
                label="Say how many more"
                description={
                  settings.sections.groupByType
                    ? "A section cut short ends with a line like “+ 12 more books”, linked to the source's Public URL when it has one."
                    : "A list cut short ends with a line like “+ 12 more”, linked to the source's Public URL when it has one."
                }
                htmlFor="design-show-more"
                className="py-1"
                control={
                  <Switch
                    id="design-show-more"
                    checked={settings.sections.showMore}
                    onCheckedChange={(checked) =>
                      update((c) => ({ ...c, sections: { ...c.sections, showMore: checked } }))
                    }
                  />
                }
              />
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="design-empty">
                  {settings.sections.groupByType ? "When a section has nothing new" : "When there's nothing new"}
                </Label>
                <Select
                  id="design-empty"
                  value={settings.sections.empty}
                  onChange={(e) =>
                    update((c) => ({ ...c, sections: { ...c.sections, empty: e.target.value as DesignEmptySection } }))
                  }
                >
                  {EMPTY_OPTIONS.filter((option) => settings.sections.groupByType || option.value !== "link").map(
                    (option) => (
                      <option key={option.value} value={option.value}>
                        {option.label}
                      </option>
                    ),
                  )}
                </Select>
              </div>
            </>
          ),
        },
        {
          id: "most-watched",
          title: "Most watched",
          Icon: TrendingUp,
          summary: settings.sections.mostWatched.enabled ? `Top ${settings.sections.mostWatched.count}` : "Off",
          content: (
            <>
              <SettingRow
                label="Most watched section"
                description="Top items from sources that track plays (Plex and Tautulli)."
                htmlFor="design-most-watched"
                className="py-1"
                control={
                  <Switch
                    id="design-most-watched"
                    checked={settings.sections.mostWatched.enabled}
                    onCheckedChange={(checked) =>
                      update((c) => ({
                        ...c,
                        sections: { ...c.sections, mostWatched: { ...c.sections.mostWatched, enabled: checked } },
                      }))
                    }
                  />
                }
              />
              {settings.sections.mostWatched.enabled ? (
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="design-most-watched-count">How many</Label>
                  <Input
                    id="design-most-watched-count"
                    type="number"
                    min={1}
                    max={20}
                    value={settings.sections.mostWatched.count}
                    onChange={(e) => {
                      const count = Math.max(1, Math.min(20, Number(e.target.value) || 1));
                      update((c) => ({
                        ...c,
                        sections: { ...c.sections, mostWatched: { ...c.sections.mostWatched, count } },
                      }));
                    }}
                    className="w-32"
                  />
                </div>
              ) : null}
            </>
          ),
        },
        {
          id: "buttons",
          title: "Buttons",
          Icon: SquareMousePointer,
          summary: buttonsSummary,
          warning: ctasComplete ? contrastWarning("buttons") : "A button needs finishing before you can save",
          content: buttonsFields,
        },
        ...(content.notice.placement === "beforeFooter" ? [noticePart] : []),
        {
          id: "footer",
          title: "Footer note",
          Icon: PanelBottom,
          summary: quoted(content.footerNote),
          content: (
            <>
              {footerField}
              {formatHint}
            </>
          ),
        },
      ],
    },
    {
      title: "For fine-tuning",
      parts: [
        {
          id: "css",
          title: "Custom CSS",
          Icon: Braces,
          summary: settings.customCss.trim() ? "Added" : "None",
          content: (
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="design-css">CSS applied to the email</Label>
              <Textarea
                id="design-css"
                value={settings.customCss}
                onChange={(e) => update((c) => ({ ...c, customCss: e.target.value }))}
                placeholder="table { letter-spacing: 0.2px; }"
                className="font-mono text-xs"
                aria-describedby="design-css-hint"
              />
              <p id="design-css-hint" className="text-xs text-muted-foreground">
                Styles are inlined into the email. Some email apps, Outlook especially, ignore parts of CSS, so
                check with a test send.
              </p>
            </div>
          ),
        },
      ],
    },
  ];

  const codeIssues = [...codeCheck.errors, ...codeCheck.warnings];

  return (
    <div className="flex flex-col gap-4">
      {/* The name field stands in for a visible title, so the heading is
          for screen readers. */}
      <h1 className="sr-only">Edit design</h1>
      <div className="flex flex-wrap items-center gap-3">
        <Button variant="ghost" size="icon" aria-label="Back to designs" title="Back to designs" onClick={() => void handleBack()}>
          <ArrowLeft />
        </Button>
        <div className="flex min-w-[12rem] flex-1 flex-col gap-1">
          <Label htmlFor="design-name" className="sr-only">
            Design name
          </Label>
          <Input
            id="design-name"
            value={name}
            readOnly={!canEdit}
            onChange={(e) => setName(e.target.value)}
            className="max-w-sm font-brand text-lg font-semibold"
          />
        </div>
        {!canEdit ? (
          <span className="text-sm text-muted-foreground">Read-only: you have viewer access</span>
        ) : (
          <div className="flex flex-wrap items-center gap-3">
            {dirty ? <span className="text-sm text-muted-foreground">Unsaved changes</span> : null}
            {mode === "design" ? (
              <Button variant="outline" onClick={() => void handleConvertToCode()} disabled={converting || saving}>
                {converting ? <Loader2 className="animate-spin" /> : <Code />}
                Edit as code
              </Button>
            ) : (
              <Button variant="outline" onClick={() => void handleConvertToOptions()} disabled={converting || saving}>
                {converting ? <Loader2 className="animate-spin" /> : <SlidersHorizontal />}
                Back to options
              </Button>
            )}
            <Button onClick={() => void handleSave()} disabled={!canSave}>
              {saving ? <Loader2 className="animate-spin" /> : <Save />}
              Save
            </Button>
          </div>
        )}
      </div>
      {saveError ? (
        <p role="alert" className="text-sm text-destructive">
          {saveError}
        </p>
      ) : null}

      <NarrowViewSwitch view={narrowView} onChange={showNarrowView} optionsLabel={mode === "code" ? "Code" : "Options"} />

      <div
        className={cn(
          "grid gap-4",
          mode === "code" ? "lg:grid-cols-2" : "lg:grid-cols-[minmax(0,26rem)_minmax(0,1fr)]",
        )}
      >
        {mode === "code" ? (
          <fieldset disabled={!canEdit} className={cn("min-w-0 flex-col gap-3", narrowView === "options" ? "flex" : "hidden lg:flex")}>
            <div className="flex flex-col gap-2">
              <span className="text-sm font-medium">Email markup (MJML)</span>
              <Suspense
                fallback={
                  <div className="flex h-96 items-center justify-center rounded-md border border-border text-sm text-muted-foreground">
                    <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                    <span className="sr-only">Loading the code editor</span>
                  </div>
                }
              >
                <div className="h-[60dvh]">
                  <CodeEditor
                    key={codeVersion}
                    readOnly={!canEdit}
                    value={code}
                    onChange={setCode}
                    label="Email markup (MJML)"
                    issues={[
                      ...codeCheck.errors.map((issue) => ({ ...issue, severity: "error" as const })),
                      ...codeCheck.warnings.map((issue) => ({ ...issue, severity: "warning" as const })),
                    ]}
                  />
                </div>
              </Suspense>
              {codeIssues.length > 0 ? (
                <ul aria-label="Problems in the markup" className="flex flex-col gap-1 text-xs">
                  {codeCheck.errors.map((issue, index) => (
                    <li key={`e${index}`} className="text-destructive">
                      Line {issue.line}: {issue.message}
                    </li>
                  ))}
                  {codeCheck.warnings.map((issue, index) => (
                    <li key={`w${index}`} className="text-muted-foreground">
                      Line {issue.line} (warning): {issue.message}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-xs text-muted-foreground">
                  MJML with Handlebars tags. See Variables and helpers below for what you can use.
                </p>
              )}
            </div>

            <Section title="Logo" summary={LOGO_SUMMARY[settings.logo.source]} defaultOpen={settings.logo.source !== "none"}>
              {logoFields}
            </Section>

            <Section
              title="Text"
              summary={listOrNone([
                content.intro.trim() && "Intro",
                (content.notice.title.trim() || content.notice.body.trim()) && "Notice",
                content.footerNote.trim() && "Footer note",
              ])}
              defaultOpen
            >
              {formatHint}
              {introField}
              <Group title="Notice">{noticeFields}</Group>
              {footerField}
            </Section>

            <Section title="Buttons" summary={buttonsSummary}>
              {buttonsFields}
            </Section>

            {/* A code design gets the names as {{sectionNames.movie.heading}},
                and the date order applies to its dates as it does to a design's. */}
            <Section title="Wording" summary={wordingSummary(settings.wording)}>
              <DesignWordingFields wording={settings.wording} onChange={setWording} />
            </Section>

            <Section title="Variables and helpers">
              <DesignCodeReference />
            </Section>
          </fieldset>
        ) : (
          <div role="group" aria-label="Design options" className={cn("min-w-0 flex-col", narrowView === "options" ? "flex" : "hidden lg:flex")}>
            <DesignParts groups={partGroups} openPart={openPart} onOpenPart={setOpenPart} disabled={!canEdit} />
          </div>
        )}

        {/* On a wide screen it sticks just below the app's header (3.5rem
            and its 3px stripe); `top-4` alone slid its controls under it. */}
        <div
          className={cn(
            "min-w-0 flex-col gap-2 lg:sticky lg:top-[calc(3.5rem+3px+1rem)] lg:self-start",
            narrowView === "preview" ? "flex" : "hidden lg:flex",
          )}
        >
          <div className="flex flex-wrap items-center gap-2">
            <Label htmlFor="design-preview-source">Preview with</Label>
            <Select
              id="design-preview-source"
              value={previewSource}
              onChange={(e) => setPreviewSource(e.target.value)}
              className="w-56"
            >
              <option value={SAMPLE}>Sample content</option>
              {newsletters.map((newsletter) => (
                <option key={newsletter.id} value={newsletter.id}>
                  {newsletter.name}
                </option>
              ))}
            </Select>
            {previewing ? <Loader2 className="size-4 animate-spin text-muted-foreground" aria-label="Updating preview" /> : null}
            <div className="ml-auto">
              <PreviewSchemeToggle scheme={previewScheme} onChange={setPreviewScheme} />
            </div>
          </div>
          {previewError ? (
            <p role="alert" className="text-sm text-destructive">
              {previewError}
            </p>
          ) : null}
          {previewHtml !== null ? (
            <EmailPreviewFrame title="Design preview" html={previewHtml} scheme={previewScheme} className="h-[70dvh] lg:h-[75dvh]" />
          ) : (
            <div className="flex h-40 items-center justify-center rounded-md border border-dashed border-border text-sm text-muted-foreground">
              Building preview...
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
