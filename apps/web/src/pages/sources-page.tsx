import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import {
  Activity,
  BookOpen,
  Check,
  Clapperboard,
  ExternalLink,
  Gamepad2,
  Headphones,
  Loader2,
  Pencil,
  Plus,
  Server,
  UserPlus,
  type LucideIcon,
} from "lucide-react";

import { useHasRole } from "@/components/auth-provider";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ListSkeleton } from "@/components/ui/skeleton";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { SaveActions } from "@/components/ui/save-actions";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { Select } from "@/components/ui/select";
import { toast } from "@/components/ui/use-toast";
import { ListRow, RowMoreMenu } from "@/components/list-row";
import { ImportSourceUsersDialog, KINDS_WITH_USER_IMPORT } from "@/components/import-source-users-dialog";
import { hasSourceLogo, SourceLogo } from "@/components/source-logo";
import {
  ApiError,
  createSource,
  deleteSource,
  getPleyOAuth,
  listSourceKinds,
  listSources,
  startPleySignIn,
  testSourceConnection,
  updateSource,
  type SourceConnection,
} from "@/lib/api";
import { pleyMessage, takePleyOutcome } from "@/lib/pley-sign-in";
import { isWatchGroupOn, kindGroupsOf, toggledWatchKinds, watchSummary } from "@/lib/source-kinds";
import { guardClose, saveShortcutRef, useUnsavedChanges } from "@/lib/unsaved-changes";
import { cn } from "@/lib/utils";

// Where testers of a source not yet confirmed on a real server report back:
// a bug report when something's wrong, Discussions when it works. Matches
// the README's note on the 🧪 sources.
const BUG_REPORT_URL = "https://github.com/jshields-ca/LatestArr/issues/new?template=bug_report.yml";
const DISCUSSIONS_URL = "https://github.com/jshields-ca/LatestArr/discussions/categories/general";

// Each source type's setup guide on the docs site. The BookLore family
// shares one page.
const DOCS_BASE_URL = "https://www.latestarr.app/docs/sources";
const DOCS_SLUG: Record<string, string> = {
  tautulli: "tautulli",
  plex: "plex",
  jellyfin: "jellyfin",
  emby: "emby",
  booklore: "booklore-family",
  bookorbit: "booklore-family",
  grimmory: "booklore-family",
  audiobookshelf: "audiobookshelf",
  romm: "romm",
  pley: "pley",
};

interface SourceKindField {
  key: string;
  label: string;
  type?: string;
  /** May be left blank (Pley's two-step code). */
  optional?: boolean;
  autoComplete?: string;
  inputMode?: "numeric";
}

interface SourceKindConfig {
  label: string;
  description: string;
  fields: SourceKindField[];
  /** BookLore, BookOrbit, and Grimmory are read over OPDS, with OPDS
   *  accounts kept separate from the app's own sign-in; this says so next
   *  to their username and password fields. */
  opdsHint?: boolean;
  /** Where to find the credential, shown under its field. */
  fieldHint?: string;
  /** The fields are a sign-in LatestArr makes once, keeping only what the
   *  server gives back (Pley, #526), so they're never shown filled in. */
  signsIn?: true;
  /** Not confirmed on a real server yet: the add dialog asks for reports.
   *  A string names the part still unconfirmed, when the rest is. */
  needsTesters?: true | string;
  /** Example values for the Name, Base URL, and Public URL fields. */
  examples: { name: string; baseUrl: string; publicUrl: string };
}

// The SourceAdapter contract takes an opaque Record<string, string> of
// credentials, so field metadata (labels, how many fields, which are
// secrets) isn't discoverable from the server — it's tracked here per kind.
// A kind the server registers but that's missing from this map still works,
// falling back to a single generic "API key" field.
const KIND_CONFIG: Record<string, SourceKindConfig> = {
  tautulli: {
    label: "Tautulli",
    examples: { name: "Home Tautulli", baseUrl: "http://localhost:8181", publicUrl: "https://plex.example.com" },
    description: "Connect a Tautulli server for Plex activity data.",
    fields: [{ key: "apiKey", label: "Tautulli API key", type: "password" }],
  },
  plex: {
    label: "Plex",
    examples: { name: "Home Plex", baseUrl: "http://localhost:32400", publicUrl: "https://plex.example.com" },
    description: "Connect directly to a Plex Media Server.",
    fields: [{ key: "token", label: "Plex token", type: "password" }],
  },
  jellyfin: {
    label: "Jellyfin",
    examples: { name: "Home Jellyfin", baseUrl: "http://localhost:8096", publicUrl: "https://jellyfin.example.com" },
    description: "Connect to a Jellyfin server for movies, TV, books, and audiobooks.",
    fields: [{ key: "apiKey", label: "Jellyfin API key", type: "password" }],
    fieldHint: "Create one in Jellyfin's Dashboard, under API Keys.",
    // Movies and TV confirmed by a user (Discussion #517).
    needsTesters: "books and audiobooks",
  },
  emby: {
    label: "Emby",
    examples: { name: "Home Emby", baseUrl: "http://localhost:8096", publicUrl: "https://emby.example.com" },
    description: "Connect to an Emby server for movies, TV, books, and audiobooks.",
    fields: [{ key: "apiKey", label: "Emby API key", type: "password" }],
    fieldHint: "Create one in Emby's server settings, under API Keys.",
    needsTesters: true,
  },
  booklore: {
    label: "BookLore",
    needsTesters: true,
    examples: { name: "Books", baseUrl: "http://localhost:6060", publicUrl: "https://books.example.com" },
    description: "Connect to a BookLore OPDS catalog.",
    fields: [
      { key: "username", label: "OPDS username" },
      { key: "password", label: "OPDS password", type: "password" },
    ],
    opdsHint: true,
  },
  bookorbit: {
    label: "BookOrbit",
    examples: { name: "Books", baseUrl: "http://bookorbit.local", publicUrl: "https://books.example.com" },
    description: "Connect to a BookOrbit OPDS catalog.",
    fields: [
      { key: "username", label: "OPDS username" },
      { key: "password", label: "OPDS password", type: "password" },
    ],
    opdsHint: true,
  },
  grimmory: {
    label: "Grimmory",
    examples: { name: "Books", baseUrl: "http://grimmory.local", publicUrl: "https://books.example.com" },
    description: "Connect to a Grimmory OPDS catalog.",
    fields: [
      { key: "username", label: "OPDS username" },
      { key: "password", label: "OPDS password", type: "password" },
    ],
    opdsHint: true,
  },
  audiobookshelf: {
    label: "Audiobookshelf",
    examples: { name: "Audiobooks", baseUrl: "http://localhost:13378", publicUrl: "https://audiobooks.example.com" },
    description: "Connect to an Audiobookshelf server.",
    fields: [{ key: "token", label: "Audiobookshelf API token", type: "password" }],
  },
  romm: {
    label: "RomM",
    examples: { name: "Games", baseUrl: "http://localhost:8080", publicUrl: "https://games.example.com" },
    description: "Connect to a RomM server.",
    fields: [{ key: "token", label: "RomM client API token", type: "password" }],
  },
  pley: {
    label: "Pley",
    examples: { name: "Home Pley", baseUrl: "http://localhost:7539", publicUrl: "https://pley.example.com" },
    description: "Connect to a Pley server for movies, TV, music, and audiobooks.",
    // Autofill would offer LatestArr's own sign-in here, which isn't Pley's.
    fields: [
      { key: "username", label: "Pley username", autoComplete: "off" },
      { key: "password", label: "Pley password", type: "password", autoComplete: "new-password" },
      { key: "code", label: "Two-step code (if the account uses it)", optional: true, autoComplete: "one-time-code", inputMode: "numeric" },
    ],
    fieldHint:
      "LatestArr signs in once and keeps only that sign-in, never the password. It lasts until it goes 90 days unused. Use an account that can see the libraries you want in newsletters; an administrator's can also import Pley's users as recipients.",
    signsIn: true,
    needsTesters: true,
  },
};

const FALLBACK_CONFIG: SourceKindConfig = {
  label: "Source",
  examples: { name: "My server", baseUrl: "http://localhost:8080", publicUrl: "https://media.example.com" },
  description: "Connect a media source.",
  fields: [{ key: "apiKey", label: "API key", type: "password" }],
};

// BookLore, BookOrbit, and Grimmory are three separate forks of the same
// OPDS-based catalog server, so they share both a field shape (above) and
// an icon here.
const KIND_ICON: Record<string, LucideIcon> = {
  tautulli: Activity,
  plex: Clapperboard,
  jellyfin: Clapperboard,
  emby: Clapperboard,
  booklore: BookOpen,
  bookorbit: BookOpen,
  grimmory: BookOpen,
  audiobookshelf: Headphones,
  romm: Gamepad2,
  pley: Clapperboard,
};

function kindLabel(kind: string): string {
  return KIND_CONFIG[kind]?.label ?? kind;
}

// Alphabetical by display name, so the Source type list is easy to scan.
function sortKinds(kinds: string[]): string[] {
  return [...kinds].sort((a, b) => kindLabel(a).localeCompare(kindLabel(b)));
}

// Used before the server's own list of registered kinds has loaded, so the
// dialog is usable immediately rather than waiting on a second request.
const FALLBACK_KINDS = sortKinds(Object.keys(KIND_CONFIG));

function OpdsHint({ id, label }: { id: string; label: string }) {
  return (
    <p id={id} className="text-xs text-muted-foreground">
      Use an OPDS account, not your {label} sign-in. Create one in {label}&apos;s settings, under OPDS.
    </p>
  );
}

// Pley signs in two ways (#526): with a username and password, which works
// for any Pley LatestArr can reach, or on Pley's own page, which needs
// LatestArr at a public https address. Whether the second is possible is
// asked only once a Pley source is in view.
type PleyOAuthState = { available: boolean; reason?: string };

function usePleyOAuth(active: boolean): PleyOAuthState | null {
  const [state, setState] = useState<PleyOAuthState | null>(null);
  useEffect(() => {
    if (!active || state) return;
    getPleyOAuth()
      .then(setState)
      .catch(() => setState({ available: false, reason: "LatestArr couldn't check whether Pley's page can be used." }));
  }, [active, state]);
  return state;
}

// The browser leaves LatestArr for Pley's page, and comes back to Sources.
// Only ever to a web address, whatever the server answered.
function goToPley(url: string) {
  if (!/^https?:\/\//i.test(url)) throw new Error("LatestArr was given an address for Pley's page that isn't a web address.");
  window.location.assign(url);
}

function PleyMethodField({
  method,
  onChange,
  oauth,
  disabled,
}: {
  method: "password" | "page";
  onChange: (method: "password" | "page") => void;
  oauth: PleyOAuthState | null;
  disabled: boolean;
}) {
  const pageOff = !oauth?.available;
  return (
    <fieldset className="flex flex-col gap-2" disabled={disabled}>
      <legend className="mb-1.5 text-sm font-medium leading-none">Sign in</legend>
      <label className="flex items-start gap-2 text-sm">
        <input type="radio" name="pley-method" checked={method === "password"} onChange={() => onChange("password")} className="mt-1" />
        <span>
          With a username and password
          <span className="block text-xs text-muted-foreground">Works with any Pley that LatestArr can reach.</span>
        </span>
      </label>
      <label className={cn("flex items-start gap-2 text-sm", pageOff && "text-muted-foreground")}>
        <input
          type="radio"
          name="pley-method"
          checked={method === "page"}
          onChange={() => onChange("page")}
          disabled={pageOff}
          aria-describedby="pley-page-hint"
          className="mt-1"
        />
        <span>
          On Pley&apos;s page
          <span id="pley-page-hint" className="block text-xs text-muted-foreground">
            {oauth === null
              ? "Checking whether it can be used here…"
              : oauth.available
                ? "You sign in on Pley's own page, and LatestArr gets access to the libraries only. Pley's administrator turns on apps by other publishers first, under Settings, Server, Apps. User import isn't possible this way."
                : oauth.reason}
          </span>
        </span>
      </label>
    </fieldset>
  );
}

// When a sign-in needs another field (Pley's two-step code), the cursor
// goes there, beside the error that asks for it.
function focusNeededField(err: unknown, idPrefix: string) {
  const needs = err instanceof ApiError ? (err.body as { needs?: unknown } | undefined)?.needs : undefined;
  if (typeof needs !== "string") return;
  requestAnimationFrame(() => document.getElementById(`${idPrefix}-${needs}`)?.focus());
}

function TestersNote({ label, part }: { label: string; part?: string }) {
  const link = "font-medium text-primary underline";
  return (
    <p className="rounded-md border border-border bg-muted/50 px-3 py-2 text-xs text-muted-foreground">
      {part
        ? `${label}'s ${part} still need testers: they haven't been confirmed on a real server yet.`
        : `${label} support still needs testers: it hasn't been confirmed on a real server yet.`}{" "}
      If something doesn&apos;t work,{" "}
      <a href={BUG_REPORT_URL} target="_blank" rel="noreferrer" className={link}>
        open an issue
      </a>{" "}
      with your server version and any errors from the Logs page. If it works,{" "}
      <a href={DISCUSSIONS_URL} target="_blank" rel="noreferrer" className={link}>
        say so in Discussions
      </a>
      .
    </p>
  );
}

function BaseUrlHint({ id }: { id: string }) {
  return (
    <p id={id} className="text-xs text-muted-foreground">
      Where LatestArr connects to fetch what&apos;s new. It only has to work from LatestArr&apos;s server, so a
      local address is fine.
    </p>
  );
}

// Tautulli's Base URL is its own API host, never a page for recipients, so
// its adapter makes no item links at all without a Public URL (see
// tautulli-adapter.ts); every other source falls back to the Base URL.
// For Plex and Tautulli, app.plex.tv works for everyone the server is
// shared with (#364), so it's suggested first (#397).
function PublicUrlHint({ id, kind }: { id: string; kind: string }) {
  const plexApp = "Use https://app.plex.tv, which works for anyone you share your server with, or your Plex server's own address.";
  return (
    <p id={id} className="text-xs text-muted-foreground">
      Where your recipients go when they click an item or a Where to watch button (like Watch on Plex).{" "}
      {kind === "tautulli"
        ? `${plexApp} Tautulli's address isn't one recipients can use, so left blank, items have no links and there's no Where to watch button.`
        : kind === "plex"
          ? `${plexApp} Left blank, item links use the Base URL, with no Where to watch button.`
          : "Leave it blank and item links use the Base URL, with no Where to watch button."}
    </p>
  );
}

// "Where to watch" (#540): which sections show this source's button, for
// every newsletter. Only for a source with more than one kind of content,
// and only does something once it has a Public URL.
function WatchKindsField({
  source,
  watchKinds,
  onChange,
  hasPublicUrl,
  disabled,
}: {
  source: SourceConnection;
  watchKinds: string[] | null;
  onChange: (next: string[] | null) => void;
  hasPublicUrl: boolean;
  disabled: boolean;
}) {
  const mediaKinds = source.mediaKinds ?? [];
  const groups = kindGroupsOf(mediaKinds);
  if (groups.length < 2) return null;
  const hintId = `edit-source-watch-hint-${source.id}`;
  return (
    <fieldset className="flex flex-col gap-1.5" aria-describedby={hintId}>
      <legend className="mb-1.5 text-sm font-medium leading-none">Where to watch</legend>
      <div className="flex flex-wrap items-center gap-1.5">
        {groups.map((group) => {
          const on = isWatchGroupOn(watchKinds, group);
          return (
            <button
              key={group.label}
              type="button"
              aria-pressed={on}
              disabled={disabled || !hasPublicUrl}
              onClick={() => onChange(toggledWatchKinds(mediaKinds, watchKinds, group))}
              className={cn(
                "inline-flex min-h-6 items-center gap-1 rounded-full border px-2.5 text-xs font-medium transition-colors",
                "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-60",
                on ? "border-primary bg-primary/10 text-foreground" : "border-border text-muted-foreground hover:bg-muted",
              )}
            >
              {on ? <Check className="size-3" aria-hidden="true" /> : null}
              {group.label}
            </button>
          );
        })}
      </div>
      <p id={hintId} className="text-xs text-muted-foreground">
        {hasPublicUrl
          ? "The sections that show this source's Where to watch button, in every newsletter. Turn one off when those items live on another server. It doesn't change what newsletters read from this source."
          : "Add a Public URL to show a Where to watch button for this source."}
      </p>
    </fieldset>
  );
}

function StatusBadge({ status }: { status: SourceConnection["status"] }) {
  if (status === "ok") return <Badge variant="success" dot>Connected</Badge>;
  if (status === "error") return <Badge variant="destructive">Error</Badge>;
  return <Badge variant="neutral">Not yet tested</Badge>;
}

function AddSourceDialog({
  kinds,
  onCreated,
}: {
  kinds: string[];
  onCreated: (source: SourceConnection) => void;
}) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [baseUrl, setBaseUrl] = useState("");
  const [publicUrl, setPublicUrl] = useState("");
  const [kind, setKind] = useState(kinds[0] ?? "tautulli");
  const [credentialValues, setCredentialValues] = useState<Record<string, string>>({});
  // Until the admin picks one, Pley's page is the default where it works.
  const [chosenPleyMethod, setPleyMethod] = useState<"password" | "page" | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const config = KIND_CONFIG[kind] ?? FALLBACK_CONFIG;
  const pleyOAuth = usePleyOAuth(open && kind === "pley");
  const pleyMethod = chosenPleyMethod ?? (pleyOAuth?.available ? "page" : "password");
  const onPleysPage = kind === "pley" && pleyMethod === "page";

  function reset() {
    setName("");
    setBaseUrl("");
    setPublicUrl("");
    setKind(kinds[0] ?? "tautulli");
    setCredentialValues({});
    setPleyMethod(null);
    setError(null);
  }

  function handleKindChange(nextKind: string) {
    setKind(nextKind);
    setCredentialValues({});
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    setSubmitting(true);
    if (onPleysPage) {
      try {
        const { url } = await startPleySignIn({ name, baseUrl, ...(publicUrl.trim() && { publicUrl: publicUrl.trim() }) });
        goToPley(url);
      } catch (err) {
        setError(err instanceof ApiError ? err.message : "Something went wrong. Please try again.");
        setSubmitting(false);
      }
      return;
    }
    try {
      const { source } = await createSource({
        name,
        kind,
        baseUrl,
        ...(publicUrl.trim() && { publicUrl: publicUrl.trim() }),
        credentials: credentialValues,
      });
      onCreated(source);
      setOpen(false);
      reset();
      toast({ variant: "success", title: "Source added", description: `${source.name} is ready to connect.` });
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Something went wrong. Please try again.");
      focusNeededField(err, "source-field");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) reset();
      }}
    >
      <DialogTrigger asChild>
        <Button>
          <Plus />
          Add source
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Add a source</DialogTitle>
          <DialogDescription>{config.description}</DialogDescription>
        </DialogHeader>
        <form className="flex flex-col gap-4" onSubmit={handleSubmit} noValidate>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="source-kind">Source type</Label>
            <Select
              id="source-kind"
              value={kind}
              onChange={(e) => handleKindChange(e.target.value)}
              disabled={submitting}
            >
              {kinds.map((k) => (
                <option key={k} value={k}>
                  <span className="flex items-center gap-2">
                    <SourceLogo kind={k} />
                    {kindLabel(k)}
                  </span>
                </option>
              ))}
            </Select>
            {DOCS_SLUG[kind] ? (
              <a
                href={`${DOCS_BASE_URL}/${DOCS_SLUG[kind]}`}
                target="_blank"
                rel="noreferrer"
                className="flex w-fit items-center gap-1 text-xs font-medium text-primary underline-offset-4 hover:underline"
              >
                Setup guide for {config.label}
                <ExternalLink className="size-3" aria-hidden="true" />
              </a>
            ) : null}
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="source-name">Name</Label>
            <Input
              id="source-name"
              placeholder={config.examples.name}
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              disabled={submitting}
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="source-base-url">Base URL</Label>
            <Input
              id="source-base-url"
              type="url"
              placeholder={config.examples.baseUrl}
              required
              value={baseUrl}
              onChange={(e) => setBaseUrl(e.target.value)}
              disabled={submitting}
              aria-describedby="source-base-url-hint"
            />
            <BaseUrlHint id="source-base-url-hint" />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="source-public-url">Public URL (optional)</Label>
            <Input
              id="source-public-url"
              type="url"
              placeholder={config.examples.publicUrl}
              value={publicUrl}
              onChange={(e) => setPublicUrl(e.target.value)}
              disabled={submitting}
              aria-describedby="source-public-url-hint"
            />
            <PublicUrlHint id="source-public-url-hint" kind={kind} />
          </div>
          {kind === "pley" ? (
            <PleyMethodField method={pleyMethod} onChange={setPleyMethod} oauth={pleyOAuth} disabled={submitting} />
          ) : null}
          {(onPleysPage ? [] : config.fields).map((field) => (
            <div className="flex flex-col gap-1.5" key={field.key}>
              <Label htmlFor={`source-field-${field.key}`}>{field.label}</Label>
              <Input
                id={`source-field-${field.key}`}
                type={field.type ?? "text"}
                required={!field.optional}
                autoComplete={field.autoComplete}
                inputMode={field.inputMode}
                value={credentialValues[field.key] ?? ""}
                onChange={(e) =>
                  setCredentialValues((prev) => ({ ...prev, [field.key]: e.target.value }))
                }
                disabled={submitting}
                aria-describedby={
                  config.opdsHint ? "source-opds-hint" : config.fieldHint ? "source-field-hint" : undefined
                }
              />
            </div>
          ))}
          {config.opdsHint ? <OpdsHint id="source-opds-hint" label={config.label} /> : null}
          {config.fieldHint && !onPleysPage ? (
            <p id="source-field-hint" className="text-xs text-muted-foreground">
              {config.fieldHint}
            </p>
          ) : null}
          {config.needsTesters ? (
            <TestersNote label={config.label} part={config.needsTesters === true ? undefined : config.needsTesters} />
          ) : null}

          {error ? (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          ) : null}

          <DialogFooter>
            <Button type="submit" disabled={submitting}>
              {submitting ? <Loader2 className="animate-spin" /> : null}
              {onPleysPage ? "Continue to Pley" : "Add source"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function EditSourceDialog({
  source,
  onSaved,
}: {
  source: SourceConnection;
  onSaved: (source: SourceConnection) => void;
}) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState(source.name);
  const [baseUrl, setBaseUrl] = useState(source.baseUrl);
  const [publicUrl, setPublicUrl] = useState(source.publicUrl ?? "");
  const [watchKinds, setWatchKinds] = useState<string[] | null>(source.watchKinds ?? null);
  const [credentialValues, setCredentialValues] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const config = KIND_CONFIG[source.kind] ?? FALLBACK_CONFIG;
  const pleyOAuth = usePleyOAuth(open && source.kind === "pley");
  const watchKindsChanged = JSON.stringify(watchKinds) !== JSON.stringify(source.watchKinds ?? null);

  function openWithCurrentValues(next: boolean) {
    setOpen(next);
    if (next) {
      setName(source.name);
      setBaseUrl(source.baseUrl);
      setPublicUrl(source.publicUrl ?? "");
      setWatchKinds(source.watchKinds ?? null);
      setCredentialValues({});
      setError(null);
    }
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);

    // Credentials are a full replace (they're never returned decrypted, so
    // there's nothing to merge partial edits into) — either leave every
    // field blank to keep what's already stored, or fill in all of them.
    const required = config.fields.filter((f) => !f.optional);
    const filledCount = config.fields.filter((f) => credentialValues[f.key]).length;
    const requiredFilled = required.filter((f) => credentialValues[f.key]).length;
    if (filledCount > 0 && requiredFilled < required.length) {
      setError(
        config.signsIn
          ? "Fill in the username and password to sign in again, or leave them blank to keep the current sign-in."
          : "Fill in every credential field, or leave them all blank to keep the current ones.",
      );
      return;
    }

    setSubmitting(true);
    try {
      const { source: updated } = await updateSource(source.id, {
        name,
        baseUrl,
        publicUrl: publicUrl.trim(),
        ...(watchKindsChanged && { watchKinds }),
        ...(filledCount > 0 && { credentials: credentialValues }),
      });
      onSaved(updated);
      setOpen(false);
      toast({ variant: "success", title: "Source updated" });
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Something went wrong. Please try again.");
      focusNeededField(err, "edit-source-field");
    } finally {
      setSubmitting(false);
    }
  }

  async function signInOnPleysPage() {
    setError(null);
    setSubmitting(true);
    try {
      const { url } = await startPleySignIn({ sourceId: source.id });
      goToPley(url);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Something went wrong. Please try again.");
      setSubmitting(false);
    }
  }

  const dirty = name !== source.name ||
    baseUrl !== source.baseUrl ||
    publicUrl !== (source.publicUrl ?? "") ||
    watchKindsChanged ||
    Object.values(credentialValues).some(Boolean);
  useUnsavedChanges(open && dirty);

  return (
    <Dialog open={open} onOpenChange={guardClose(dirty, openWithCurrentValues)}>
      <DialogTrigger asChild>
        <Button variant="ghost" size="icon" aria-label={`Edit ${source.name}`} title="Edit">
          <Pencil />
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Edit source</DialogTitle>
          <DialogDescription>{config.description}</DialogDescription>
        </DialogHeader>
        <form className="flex flex-col gap-4" onSubmit={handleSubmit} ref={saveShortcutRef} noValidate>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="edit-source-name">Name</Label>
            <Input
              id="edit-source-name"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              disabled={submitting}
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="edit-source-base-url">Base URL</Label>
            <Input
              id="edit-source-base-url"
              type="url"
              required
              value={baseUrl}
              onChange={(e) => setBaseUrl(e.target.value)}
              disabled={submitting}
              aria-describedby={`edit-source-base-url-hint-${source.id}`}
            />
            <BaseUrlHint id={`edit-source-base-url-hint-${source.id}`} />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor={`edit-source-public-url-${source.id}`}>Public URL (optional)</Label>
            <Input
              id={`edit-source-public-url-${source.id}`}
              type="url"
              placeholder={config.examples.publicUrl}
              value={publicUrl}
              onChange={(e) => setPublicUrl(e.target.value)}
              disabled={submitting}
              aria-describedby={`edit-source-public-url-hint-${source.id}`}
            />
            <PublicUrlHint id={`edit-source-public-url-hint-${source.id}`} kind={source.kind} />
          </div>
          <WatchKindsField
            source={source}
            watchKinds={watchKinds}
            onChange={setWatchKinds}
            hasPublicUrl={publicUrl.trim() !== ""}
            disabled={submitting}
          />
          {config.fields.map((field) => (
            <div className="flex flex-col gap-1.5" key={field.key}>
              <Label htmlFor={`edit-source-field-${field.key}`}>
                {field.label}
                {field.optional ? null : config.signsIn ? " (leave blank to keep the current sign-in)" : " (leave blank to keep current)"}
              </Label>
              <Input
                id={`edit-source-field-${field.key}`}
                type={field.type ?? "text"}
                autoComplete={field.autoComplete}
                inputMode={field.inputMode}
                value={credentialValues[field.key] ?? ""}
                onChange={(e) =>
                  setCredentialValues((prev) => ({ ...prev, [field.key]: e.target.value }))
                }
                disabled={submitting}
                aria-describedby={config.opdsHint ? `edit-source-opds-hint-${source.id}` : undefined}
              />
            </div>
          ))}
          {config.opdsHint ? (
            <OpdsHint id={`edit-source-opds-hint-${source.id}`} label={config.label} />
          ) : null}
          {config.signsIn && config.fieldHint ? (
            <p className="text-xs text-muted-foreground">{config.fieldHint}</p>
          ) : null}
          {source.kind === "pley" && pleyOAuth?.available ? (
            <div className="flex flex-col items-start gap-1.5">
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={submitting || dirty}
                aria-describedby={`edit-source-pley-page-hint-${source.id}`}
                onClick={() => void signInOnPleysPage()}
              >
                Sign in again on Pley&apos;s page
              </Button>
              <p id={`edit-source-pley-page-hint-${source.id}`} className="text-xs text-muted-foreground">
                {dirty
                  ? "Save or undo your changes first."
                  : "Instead of a username and password: LatestArr gets access to the libraries only. User import isn't possible this way."}
              </p>
            </div>
          ) : null}

          {error ? (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          ) : null}

          <DialogFooter>
            <SaveActions dirty={dirty} saving={submitting} />
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

interface RowState {
  testing: boolean;
  testResult: string | null;
}

function SourceRow({
  source,
  onChanged,
  onDeleted,
  onStatusChange,
  canManage,
}: {
  source: SourceConnection;
  onChanged: (source: SourceConnection) => void;
  onDeleted: (id: string) => void;
  onStatusChange: (id: string, status: SourceConnection["status"], lastError: string | null) => void;
  /** Admins only: test, import users, edit, and delete. */
  canManage: boolean;
}) {
  const [state, setState] = useState<RowState>({
    testing: false,
    testResult: null,
  });
  const [importing, setImporting] = useState(false);

  async function handleTest() {
    setState((s) => ({ ...s, testing: true, testResult: null }));
    try {
      const result = await testSourceConnection(source.id);
      onStatusChange(source.id, result.ok ? "ok" : "error", result.ok ? null : (result.message ?? "Unknown error"));
      const message = result.ok ? "Connection succeeded." : (result.message ?? "Connection failed.");
      setState((s) => ({ ...s, testing: false, testResult: message }));
      toast({
        variant: result.ok ? "success" : "destructive",
        title: result.ok ? "Connection succeeded" : "Connection failed",
        description: result.ok ? undefined : message,
      });
    } catch (err) {
      const message = err instanceof ApiError ? err.message : "Something went wrong.";
      setState((s) => ({ ...s, testing: false, testResult: message }));
      toast({ variant: "destructive", title: "Connection failed", description: message });
    }
  }

  async function handleDelete() {
    try {
      await deleteSource(source.id);
      onDeleted(source.id);
      toast({ variant: "success", title: "Source deleted", description: `${source.name} was removed.` });
    } catch (err) {
      const message = err instanceof ApiError ? err.message : "Failed to delete.";
      setState((s) => ({ ...s, testResult: message }));
      toast({ variant: "destructive", title: "Failed to delete source", description: message });
    }
  }

  const Icon = KIND_ICON[source.kind] ?? Server;

  return (
    <ListRow
      leading={
        // The service's own logo when one is bundled; a category icon otherwise.
        hasSourceLogo(source.kind) ? (
          <SourceLogo kind={source.kind} className="size-9" />
        ) : (
          <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-accent text-accent-foreground">
            <Icon className="size-4" aria-hidden="true" />
          </span>
        )
      }
      primary={
        <>
          <p className="truncate font-medium">{source.name}</p>
          <Badge variant="neutral">{kindLabel(source.kind)}</Badge>
          <StatusBadge status={source.status} />
        </>
      }
      secondary={
        <>
          <p className="truncate text-sm text-muted-foreground">{source.baseUrl}</p>
          {source.publicUrl && watchSummary(source.mediaKinds, source.watchKinds ?? null) ? (
            <p className="text-sm text-muted-foreground">
              Where to watch: {watchSummary(source.mediaKinds, source.watchKinds ?? null)}
            </p>
          ) : null}
          {state.testResult ? <p className="text-sm text-muted-foreground">{state.testResult}</p> : null}
        </>
      }
      actions={
        !canManage ? null : (
          <>
            <Button variant="outline" size="sm" onClick={() => void handleTest()} disabled={state.testing}>
              {state.testing ? <Loader2 className="animate-spin" /> : null}
              Test connection
            </Button>
            {/* Together, so More never wraps onto a line of its own (#473). */}
            <div className="flex items-center gap-1">
              <EditSourceDialog source={source} onSaved={onChanged} />
              <RowMoreMenu
                name={source.name}
                actions={
                  KINDS_WITH_USER_IMPORT.has(source.kind)
                    ? [{ label: "Import users", icon: UserPlus, onSelect: () => setImporting(true) }]
                    : []
                }
                remove={{
                  label: `Delete ${source.name}`,
                  noun: "source",
                  consequence: "Newsletters that use it will stop including its items.",
                  onConfirm: handleDelete,
                }}
              />
            </div>
            {KINDS_WITH_USER_IMPORT.has(source.kind) ? (
              <ImportSourceUsersDialog source={source} open={importing} onOpenChange={setImporting} />
            ) : null}
          </>
        )
      }
    />
  );
}

export function SourcesPage() {
  const isAdmin = useHasRole("admin");
  const [sources, setSources] = useState<SourceConnection[] | null>(null);
  const [kinds, setKinds] = useState<string[]>(FALLBACK_KINDS);
  const [loadError, setLoadError] = useState<string | null>(null);

  // Back from Pley's sign-in page (#526): say how it went, once.
  useEffect(() => {
    const outcome = takePleyOutcome();
    if (!outcome) return;
    const { ok, title, description } = pleyMessage(outcome);
    toast({ variant: ok ? "success" : "destructive", title, description });
  }, []);

  useEffect(() => {
    listSources()
      .then(({ sources: loaded }) => setSources(loaded))
      .catch((err) => setLoadError(err instanceof ApiError ? err.message : "Failed to load sources."));
    // A failure here just keeps the FALLBACK_KINDS default — it shouldn't
    // block the sources list (the more important half of this page) from
    // loading.
    listSourceKinds()
      .then(({ kinds: loaded }) => {
        if (loaded.length > 0) setKinds(sortKinds(loaded));
      })
      .catch(() => undefined);
  }, [isAdmin]);

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Sources"
        description={
          isAdmin
            ? "Connect and manage Tautulli, Plex, and other media source connections."
            : "The media servers LatestArr reads from. Only admins can change them."
        }
        actions={
          sources && isAdmin ? (
            <AddSourceDialog
              kinds={kinds}
              onCreated={(source) => setSources((prev) => [...(prev ?? []), source])}
            />
          ) : null
        }
      />

      {loadError ? (
        <p role="alert" className="text-sm text-destructive">
          {loadError}
        </p>
      ) : null}

      {sources === null && !loadError ? (
        <ListSkeleton label="Loading sources..." />
      ) : null}

      {sources && sources.length === 0 ? (
        <EmptyState
          title="No sources yet"
          description={isAdmin ? "Add a source to start pulling in recently-added content." : "An admin needs to add a source before newsletters have anything to send."}
        />
      ) : null}

      {sources && sources.length > 0 ? (
        <div className="flex flex-col gap-3">
          {sources.map((source) => (
            <SourceRow
              key={source.id}
              source={source}
              canManage={isAdmin}
              onChanged={(updated) =>
                setSources((prev) => (prev ?? []).map((s) => (s.id === updated.id ? updated : s)))
              }
              onDeleted={(id) => setSources((prev) => (prev ?? []).filter((s) => s.id !== id))}
              onStatusChange={(id, status, lastError) =>
                setSources((prev) =>
                  (prev ?? []).map((s) => (s.id === id ? { ...s, status, lastError } : s)),
                )
              }
            />
          ))}
        </div>
      ) : null}
    </div>
  );
}
