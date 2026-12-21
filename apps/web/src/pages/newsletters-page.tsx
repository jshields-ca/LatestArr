import { useEffect, useState } from "react";
import type { FormEvent, ReactNode } from "react";
import { Link } from "react-router-dom";
import { Check, Eye, Loader2, Pencil, Plus, RefreshCw, Send, TriangleAlert, X } from "lucide-react";

import { useHasRole, useOptionalAuth } from "@/components/auth-provider";
import { EmailPreviewFrame, PreviewSchemeToggle, usePreviewScheme } from "@/components/email-preview-frame";
import { ScheduleField, type ScheduleMode } from "@/components/schedule-field";
import { ListRow, RowMoreMenu } from "@/components/list-row";
import { DateTime } from "@/components/date-time";
import { SendRunHistoryList, sendRunIconClass, sendRunStatusIcon } from "@/components/send-run-history";
import { SourceLibraryPicker } from "@/components/source-library-picker";
import { SourceLogo } from "@/components/source-logo";
import { SubjectField } from "@/components/subject-field";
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
import { SaveBar } from "@/components/ui/save-bar";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { Select } from "@/components/ui/select";
import { SubsectionHeading } from "@/components/ui/subsection-heading";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { toast } from "@/components/ui/use-toast";
import { cn } from "@/lib/utils";
import { isGroupIncluded, kindGroupsOf, toggledFilter, type KindGroup } from "@/lib/source-kinds";
import {
  ApiError,
  addNewsletterGroup,
  addNewsletterSource,
  createNewsletter,
  deleteNewsletter,
  getNewsletterDetail,
  listGroups,
  listNewsletters,
  listSendRuns,
  listSmtpProfiles,
  listSources,
  listTemplates,
  previewNewsletter,
  removeNewsletterGroup,
  removeNewsletterSource,
  setNewsletterSourceKinds,
  setNewsletterSourceLibraries,
  sendNewsletterNow,
  sendTestNewsletter,
  updateNewsletter,
  type Newsletter,
  type NewsletterDetail,
  type NewsletterPreview,
  type RecipientGroup,
  type SendRun,
  type SenderIdentity,
  type SmtpProfile,
  type SourceConnection,
  type Template,
} from "@/lib/api";
import type { DesignDateOrder } from "@/lib/design";
import {
  DEFAULT_SIMPLE_SCHEDULE,
  describeScheduleParts,
  detectBrowserTimezone,
  parseCronToSimpleSchedule,
  simpleScheduleToCron,
  type SimpleSchedule,
} from "@/lib/schedule";
import { listProblems, newsletterProblems, readinessWarning } from "@/lib/newsletter-readiness";
import { sendRunBadgeLabel, sendRunBadgeVariant } from "@/lib/send-run";
import { subjectProblem } from "@/lib/subject";
import { confirmDiscard, saveShortcutRef, useSavedSnapshot, useUnsavedChanges } from "@/lib/unsaved-changes";


// A newsletter's own From name, From address (#491) and Reply-to (#489),
// over its email server's defaults. An empty field is left out, so the
// email server's is used.
export function senderIdentityFor(fromName: string, fromEmail: string, replyTo: string): SenderIdentity {
  return {
    ...(fromName.trim() && { fromName: fromName.trim() }),
    ...(fromEmail.trim() && { fromEmail: fromEmail.trim() }),
    ...(replyTo.trim() && { replyTo: replyTo.trim() }),
  };
}

const domainOf = (email: string) => email.slice(email.lastIndexOf("@") + 1).toLowerCase();

// What to say under the From address (#491), or null when it's fine. The
// server refuses a new address outside the email server's domain unless
// that server allows any; one saved before that rule keeps sending, so it
// only gets the deliverability warning.
export function fromAddressNote(
  fromEmail: string,
  saved: string | undefined,
  profile: SmtpProfile | undefined,
): { tone: "error" | "warning"; text: string } | null {
  const value = fromEmail.trim();
  if (!value || !value.includes("@") || !profile) return null;
  const domain = domainOf(profile.defaultFromEmail);
  if (domainOf(value) === domain) return null;
  const changed = value.toLowerCase() !== saved?.toLowerCase();
  if (changed && !profile.allowAnyFrom) {
    return {
      tone: "error",
      text: `${profile.name} only sends from addresses at ${domain}. To use another domain, turn on Allow any From address for it under Email servers.`,
    };
  }
  return {
    tone: "warning",
    text: `Not at ${domain}, so unless ${profile.name} is set up to send for that domain, this mail fails SPF, DKIM and DMARC checks and may land in spam. Send a test to check.`,
  };
}

function SenderFields({
  idPrefix,
  fromName,
  onFromNameChange,
  fromEmail,
  onFromEmailChange,
  savedFromEmail,
  replyTo,
  onReplyToChange,
  profile,
  disabled,
}: {
  idPrefix: string;
  fromName: string;
  onFromNameChange: (value: string) => void;
  fromEmail: string;
  onFromEmailChange: (value: string) => void;
  /** The From address already saved, which keeps sending as it is. */
  savedFromEmail?: string;
  replyTo: string;
  onReplyToChange: (value: string) => void;
  /** The chosen email server, for its defaults as placeholders. */
  profile: SmtpProfile | undefined;
  disabled: boolean;
}) {
  // A From address puts a name on every recipient's screen, so only admins
  // set it (#491); the server checks this too.
  const isAdmin = useHasRole("admin");
  const fromNote = fromAddressNote(fromEmail, savedFromEmail, profile);
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <div className="flex flex-col gap-1.5">
        <Label htmlFor={`${idPrefix}-from-name`}>From name (optional)</Label>
        <Input
          id={`${idPrefix}-from-name`}
          value={fromName}
          onChange={(e) => onFromNameChange(e.target.value)}
          placeholder={profile?.defaultFromName || "The email server's"}
          maxLength={200}
          disabled={disabled}
          aria-describedby={`${idPrefix}-from-name-hint`}
        />
        <p id={`${idPrefix}-from-name-hint`} className="text-xs text-muted-foreground">
          Left blank, the email server's From name is used.
        </p>
      </div>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor={`${idPrefix}-from-email`}>From address (optional)</Label>
        <Input
          id={`${idPrefix}-from-email`}
          type="email"
          value={fromEmail}
          onChange={(e) => onFromEmailChange(e.target.value)}
          placeholder={profile?.defaultFromEmail || "The email server's"}
          disabled={disabled || !isAdmin}
          aria-invalid={fromNote?.tone === "error" ? true : undefined}
          aria-describedby={`${idPrefix}-from-email-hint`}
        />
        <p
          id={`${idPrefix}-from-email-hint`}
          className={cn(
            "text-xs",
            fromNote?.tone === "error"
              ? "text-destructive"
              : fromNote
                ? "text-amber-700 dark:text-amber-400"
                : "text-muted-foreground",
          )}
        >
          {fromNote
            ? fromNote.text
            : isAdmin
              ? "Left blank, the email server's From address is used."
              : "Left blank, the email server's From address is used. Only admins can change it."}
        </p>
      </div>
      <div className="flex flex-col gap-1.5 sm:col-span-2">
        <Label htmlFor={`${idPrefix}-reply-to`}>Reply-to (optional)</Label>
        <Input
          id={`${idPrefix}-reply-to`}
          type="email"
          value={replyTo}
          onChange={(e) => onReplyToChange(e.target.value)}
          placeholder={fromEmail.trim() || profile?.defaultFromEmail || "you@example.com"}
          disabled={disabled}
          aria-describedby={`${idPrefix}-reply-to-hint`}
        />
        <p id={`${idPrefix}-reply-to-hint`} className="text-xs text-muted-foreground">
          Where replies go. Left blank, they go to the From address. Unsubscribe requests by email arrive here too, so use
          an address someone reads.
        </p>
      </div>
    </div>
  );
}

// A ticked list of sources or groups for the Add dialog (#512).
function PickList<T extends { id: string; name: string }>({
  idPrefix,
  legend,
  items,
  ticked,
  onToggle,
  icon,
  empty,
  disabled,
}: {
  idPrefix: string;
  legend: string;
  items: T[];
  ticked: Set<string>;
  onToggle: (id: string) => void;
  icon?: (item: T) => ReactNode;
  empty: ReactNode;
  disabled?: boolean;
}) {
  return (
    <fieldset className="flex flex-col gap-1.5">
      <legend className="mb-1.5 text-sm font-medium">{legend}</legend>
      {items.length === 0 ? (
        <p className="text-sm text-muted-foreground">{empty}</p>
      ) : (
        <ul className="flex max-h-40 flex-col gap-0.5 overflow-y-auto rounded-md border border-border p-1.5">
          {items.map((item) => {
            const id = `${idPrefix}-${item.id}`;
            return (
              <li key={item.id} className="flex items-center gap-2 rounded px-1.5 py-1">
                <input
                  type="checkbox"
                  id={id}
                  checked={ticked.has(item.id)}
                  onChange={() => onToggle(item.id)}
                  disabled={disabled}
                  className="size-4 shrink-0 accent-primary disabled:opacity-50"
                />
                {icon ? icon(item) : null}
                <label htmlFor={id} className="min-w-0 flex-1 truncate text-sm">
                  {item.name}
                </label>
              </li>
            );
          })}
        </ul>
      )}
    </fieldset>
  );
}

function toggled(set: Set<string>, id: string): Set<string> {
  const next = new Set(set);
  if (next.has(id)) next.delete(id);
  else next.add(id);
  return next;
}

function AddNewsletterDialog({
  smtpProfiles,
  templates,
  sources,
  groups,
  onCreated,
}: {
  smtpProfiles: SmtpProfile[];
  templates: Template[];
  sources: SourceConnection[];
  groups: RecipientGroup[];
  /** linked: whether any source or group was connected after creating it. */
  onCreated: (newsletter: Newsletter, linked: boolean) => void;
}) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  // Every source and the first group start ticked (#512): most servers
  // have one or two sources and one "Everyone" group, so the common case
  // is a newsletter that is ready to send straight from this dialog.
  const [sourceIds, setSourceIds] = useState<Set<string>>(() => new Set(sources.map((s) => s.id)));
  const [groupIds, setGroupIds] = useState<Set<string>>(() => new Set(groups.slice(0, 1).map((g) => g.id)));
  const [scheduleMode, setScheduleMode] = useState<ScheduleMode>("simple");
  const [simpleSchedule, setSimpleSchedule] = useState<SimpleSchedule>(DEFAULT_SIMPLE_SCHEDULE);
  const [advancedCron, setAdvancedCron] = useState(simpleScheduleToCron(DEFAULT_SIMPLE_SCHEDULE));
  const [timezone, setTimezone] = useState(() => detectBrowserTimezone());
  const [lookbackDays, setLookbackDays] = useState("7");
  const [subjectTemplate, setSubjectTemplate] = useState("");
  const [smtpProfileId, setSmtpProfileId] = useState("");
  const [fromName, setFromName] = useState("");
  const [fromEmail, setFromEmail] = useState("");
  const [replyTo, setReplyTo] = useState("");
  const [templateId, setTemplateId] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Called on every open *and* close so the dialog always starts from a
  // clean slate: the browser's own timezone (not a hardcoded "UTC"), and
  // the sole email server pre-selected when there's exactly one — with 0 or
  // 2+ profiles it still starts unselected, since there's no unambiguous
  // choice to make for the user.
  function reset() {
    setName("");
    setSourceIds(new Set(sources.map((s) => s.id)));
    setGroupIds(new Set(groups.slice(0, 1).map((g) => g.id)));
    setScheduleMode("simple");
    setSimpleSchedule(DEFAULT_SIMPLE_SCHEDULE);
    setAdvancedCron(simpleScheduleToCron(DEFAULT_SIMPLE_SCHEDULE));
    setTimezone(detectBrowserTimezone());
    setLookbackDays("7");
    setSubjectTemplate("");
    setSmtpProfileId(smtpProfiles.length === 1 ? smtpProfiles[0]!.id : "");
    setFromName("");
    setFromEmail("");
    setReplyTo("");
    setTemplateId("");
    setError(null);
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    const lookbackError = lookbackProblem(lookbackDays);
    if (lookbackError) {
      setError(lookbackError);
      return;
    }
    const subjectError = subjectProblem(subjectTemplate);
    if (subjectError) {
      setError(subjectError);
      return;
    }
    setSubmitting(true);
    try {
      const scheduleCron = scheduleMode === "simple" ? simpleScheduleToCron(simpleSchedule) : advancedCron;
      const { newsletter } = await createNewsletter({
        name,
        scheduleCron,
        timezone,
        lookbackDays: Number(lookbackDays),
        subjectTemplate: subjectTemplate || undefined,
        smtpProfileId: smtpProfileId || undefined,
        templateId: templateId || undefined,
        ...((fromName.trim() || fromEmail.trim() || replyTo.trim()) && {
          senderIdentity: senderIdentityFor(fromName, fromEmail, replyTo),
        }),
      });
      // Connect what was ticked. The newsletter exists either way, so a
      // link that fails is reported, not treated as a failed add.
      const links = [
        ...sources
          .filter((s) => sourceIds.has(s.id))
          .map((s) => ({ name: s.name, link: () => addNewsletterSource(newsletter.id, s.id) })),
        ...groups
          .filter((g) => groupIds.has(g.id))
          .map((g) => ({ name: g.name, link: () => addNewsletterGroup(newsletter.id, g.id) })),
      ];
      const results = await Promise.allSettled(links.map(({ link }) => link()));
      const failed = links.filter((_, i) => results[i]!.status === "rejected").map(({ name }) => name);
      onCreated(newsletter, links.length > failed.length);
      setOpen(false);
      reset();
      if (failed.length > 0) {
        toast({
          variant: "destructive",
          title: "Newsletter added, but not everything was connected",
          description: `Couldn't connect ${failed.join(", ")}. Open ${newsletter.name} to try again.`,
        });
      } else {
        toast({ variant: "success", title: "Newsletter added", description: newsletter.name });
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Something went wrong. Please try again.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        reset();
      }}
    >
      <DialogTrigger asChild>
        <Button>
          <Plus />
          Add newsletter
        </Button>
      </DialogTrigger>
      {/* The middle scrolls and the button stays in view (#512), so a long
          form on a phone never hides "Add newsletter" below the fold. */}
      <DialogContent className="flex flex-col overflow-hidden">
        <DialogHeader>
          <DialogTitle>Add a newsletter</DialogTitle>
          <DialogDescription>You can change any of this after adding it.</DialogDescription>
        </DialogHeader>
        <form className="flex min-h-0 flex-1 flex-col gap-4" onSubmit={handleSubmit} noValidate>
          <div className="-mx-1 flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-1 pb-1">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="newsletter-name">Name</Label>
              <Input
                id="newsletter-name"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                disabled={submitting}
              />
            </div>
            <div className="flex flex-col gap-3 rounded-md border border-border p-3">
              <PickList
                idPrefix="newsletter-source"
                legend="Sources"
                items={sources}
                ticked={sourceIds}
                onToggle={(id) => setSourceIds((prev) => toggled(prev, id))}
                icon={(source) => <SourceLogo kind={source.kind} className="size-4 shrink-0" />}
                empty={
                  <>
                    No sources yet.{" "}
                    <Link to="/sources" className="underline underline-offset-2">
                      Add one
                    </Link>
                    , then connect it here or from the newsletter.
                  </>
                }
                disabled={submitting}
              />
              <LookbackField
                id="newsletter-lookback"
                value={lookbackDays}
                onChange={setLookbackDays}
                disabled={submitting}
              />
            </div>
            <div className="rounded-md border border-border p-3">
              <PickList
                idPrefix="newsletter-group"
                legend="Send to"
                items={groups}
                ticked={groupIds}
                onToggle={(id) => setGroupIds((prev) => toggled(prev, id))}
                empty={
                  <>
                    No recipient groups yet.{" "}
                    <Link to="/recipients" className="underline underline-offset-2">
                      Add one
                    </Link>
                    , then connect it here or from the newsletter.
                  </>
                }
                disabled={submitting}
              />
            </div>
            <div className="rounded-md border border-border p-3">
              <ScheduleField
                idPrefix="newsletter"
                mode={scheduleMode}
                onModeChange={setScheduleMode}
                simple={simpleSchedule}
                onSimpleChange={setSimpleSchedule}
                scheduleCron={advancedCron}
                onScheduleCronChange={setAdvancedCron}
                timezone={timezone}
                onTimezoneChange={setTimezone}
                disabled={submitting}
              />
            </div>
            <div className="flex flex-col gap-3 rounded-md border border-border p-3">
              <SubsectionHeading>Delivery</SubsectionHeading>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="newsletter-smtp">Email server</Label>
                <Select
                  id="newsletter-smtp"
                  value={smtpProfileId}
                  onChange={(e) => setSmtpProfileId(e.target.value)}
                  disabled={submitting}
                >
                  <option value="">None chosen</option>
                  {smtpProfiles.map((profile) => (
                    <option key={profile.id} value={profile.id}>
                      {profile.name}
                    </option>
                  ))}
                </Select>
              </div>
              <SenderFields
                idPrefix="newsletter"
                fromName={fromName}
                onFromNameChange={setFromName}
                fromEmail={fromEmail}
                onFromEmailChange={setFromEmail}
                replyTo={replyTo}
                onReplyToChange={setReplyTo}
                profile={smtpProfiles.find((profile) => profile.id === smtpProfileId)}
                disabled={submitting}
              />
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="newsletter-template">Design</Label>
                <Select
                  id="newsletter-template"
                  value={templateId}
                  onChange={(e) => setTemplateId(e.target.value)}
                  disabled={submitting}
                >
                  <option value="">Default</option>
                  {templates.map((template) => (
                    <option key={template.id} value={template.id}>
                      {template.name}
                    </option>
                  ))}
                </Select>
              </div>
            </div>
            <SubjectField
              id="newsletter-subject"
              value={subjectTemplate}
              onChange={setSubjectTemplate}
              disabled={submitting}
              newsletterName={name}
              timeZone={timezone}
              lookbackDays={Number(lookbackDays)}
              dateOrder={templates.find((t) => t.id === templateId)?.settings?.wording?.dateOrder}
            />

          </div>

          {error ? (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          ) : null}

          <DialogFooter>
            <Button type="submit" disabled={submitting}>
              {submitting ? <Loader2 className="animate-spin" /> : null}
              Add newsletter
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

type LinkedSource = NewsletterDetail["sources"][number];

function LinkedSources({
  newsletter,
  sources,
  allSources,
  onChange,
  onNewsletterChanged,
}: {
  newsletter: Newsletter;
  sources: LinkedSource[];
  allSources: SourceConnection[];
  onChange: (sources: LinkedSource[]) => void;
  onNewsletterChanged: (newsletter: Newsletter) => void;
}) {
  const newsletterId = newsletter.id;
  const [showOnceSave, setShowOnceSave] = useState<SaveState>({ status: "idle" });
  const [selectedId, setSelectedId] = useState("");
  const [adding, setAdding] = useState(false);
  const [removingId, setRemovingId] = useState<string | null>(null);
  const [changingId, setChangingId] = useState<string | null>(null);
  // Like the rest of the Content panel: "Saving..." then "Saved", no toast.
  const [kindsSave, setKindsSave] = useState<SaveState>({ status: "idle" });
  const [error, setError] = useState<string | null>(null);

  const availableToAdd = allSources.filter((s) => !sources.some((linked) => linked.id === s.id));

  // Turning a kind on or off saves straight away, like linking does.
  async function handleToggle(source: LinkedSource, group: KindGroup) {
    const mediaTypeFilter = toggledFilter(source, group);
    setChangingId(source.id);
    setKindsSave({ status: "saving" });
    try {
      await setNewsletterSourceKinds(newsletterId, source.id, mediaTypeFilter);
      onChange(sources.map((s) => (s.id === source.id ? { ...s, mediaTypeFilter } : s)));
      setKindsSave({ status: "saved" });
    } catch (err) {
      setKindsSave({
        status: "error",
        message: `Couldn't change what ${source.name} includes${err instanceof ApiError ? `: ${err.message}` : "."}`,
      });
    } finally {
      setChangingId(null);
    }
  }
  // Saves from the libraries panel, which shows its own error and stays
  // open when this throws. One save at a time, as for kinds.
  async function handleLibraries(source: LinkedSource, libraryFilter: string[] | null) {
    setChangingId(source.id);
    try {
      await setNewsletterSourceLibraries(newsletterId, source.id, libraryFilter);
      onChange(sources.map((s) => (s.id === source.id ? { ...s, libraryFilter } : s)));
      setKindsSave({ status: "saved" });
    } finally {
      setChangingId(null);
    }
  }
  // Plex and Tautulli sources here that may read the same server, whose
  // library choices then hold for each other (#483).
  const sharesServerWith = (source: LinkedSource) =>
    source.kind === "plex" || source.kind === "tautulli"
      ? sources.filter((s) => s.id !== source.id && (s.kind === "plex" || s.kind === "tautulli")).map((s) => s.name)
      : [];
  // A Plex server and the Tautulli watching it return the same new items.
  // The server lists each once (#391); say so, since people link both on
  // purpose (Tautulli adds Most watched) and might expect doubles.
  const plexAndTautulli = sources.some((s) => s.kind === "plex") && sources.some((s) => s.kind === "tautulli");

  async function handleAdd() {
    if (!selectedId) return;
    setAdding(true);
    setError(null);
    try {
      await addNewsletterSource(newsletterId, selectedId);
      const added = allSources.find((s) => s.id === selectedId);
      if (added) onChange([...sources, { ...added, mediaTypeFilter: null, libraryFilter: null }]);
      setSelectedId("");
      toast({ variant: "success", title: "Source linked", description: added?.name });
    } catch (err) {
      const message = err instanceof ApiError ? err.message : "Failed to add source.";
      setError(message);
      toast({ variant: "destructive", title: "Failed to link source", description: message });
    } finally {
      setAdding(false);
    }
  }

  async function handleRemove(sourceId: string) {
    setRemovingId(sourceId);
    try {
      await removeNewsletterSource(newsletterId, sourceId);
      onChange(sources.filter((s) => s.id !== sourceId));
      toast({ variant: "success", title: "Source unlinked" });
    } catch (err) {
      toast({
        variant: "destructive",
        title: "Failed to unlink source",
        description: err instanceof ApiError ? err.message : undefined,
      });
    } finally {
      setRemovingId(null);
    }
  }

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center justify-between gap-2">
        <SubsectionHeading>Sources</SubsectionHeading>
        <SaveStatus state={kindsSave} />
      </div>
      {sources.length === 0 ? (
        <p className="text-sm text-muted-foreground">No sources linked yet.</p>
      ) : (
        <ul className="divide-y rounded-md border">
          {sources.map((source) => {
            const groups = kindGroupsOf(source.mediaKinds ?? []);
            const includedCount = groups.filter((group) => isGroupIncluded(source, group)).length;
            return (
              <li key={source.id} className="flex items-start gap-3 px-3 py-2.5">
                <SourceLogo kind={source.kind} className="mt-0.5 size-4 shrink-0" />
                <div className="flex min-w-0 flex-1 flex-col gap-1.5">
                  <span className="truncate text-sm font-medium">{source.name}</span>
                  {groups.length > 1 ? (
                    <div
                      role="group"
                      aria-label={`What ${source.name} includes`}
                      className="flex flex-wrap items-center gap-1.5"
                    >
                      <span className="text-xs text-muted-foreground" aria-hidden="true">
                        Includes:
                      </span>
                      {groups.map((group) => {
                        const on = isGroupIncluded(source, group);
                        // One kind always stays on: none at all is unlinking.
                        const last = on && includedCount === 1;
                        return (
                          <button
                            key={group.label}
                            type="button"
                            aria-pressed={on}
                            title={last ? "Unlink the source to include nothing from it" : undefined}
                            // One save at a time: each builds on the list as it was.
                            disabled={changingId !== null || last}
                            onClick={() => void handleToggle(source, group)}
                            className={cn(
                              "inline-flex min-h-6 items-center gap-1 rounded-full border px-2.5 text-xs font-medium transition-colors",
                              "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed",
                              on
                                ? "border-primary bg-primary/10 text-foreground"
                                : "border-border text-muted-foreground hover:bg-muted",
                            )}
                          >
                            {on ? <Check className="size-3" aria-hidden="true" /> : null}
                            {group.label}
                          </button>
                        );
                      })}
                    </div>
                  ) : groups.length === 1 ? (
                    <span className="text-xs text-muted-foreground">{groups[0]!.label}</span>
                  ) : null}
                  {source.libraryChoice ? (
                    <SourceLibraryPicker
                      sourceId={source.id}
                      sourceName={source.name}
                      libraryFilter={source.libraryFilter}
                      sharesServerWith={sharesServerWith(source)}
                      disabled={changingId !== null}
                      onSave={(libraryFilter) => handleLibraries(source, libraryFilter)}
                    />
                  ) : null}
                </div>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-label={`Remove ${source.name} from newsletter`}
                  title={`Remove ${source.name} from newsletter`}
                  onClick={() => void handleRemove(source.id)}
                  disabled={removingId === source.id}
                  className="-my-1 -mr-1.5 size-8 shrink-0"
                >
                  <X className="size-4" />
                </Button>
              </li>
            );
          })}
        </ul>
      )}
      {plexAndTautulli ? (
        <p className="text-xs text-muted-foreground">
          If Plex and Tautulli here read the same server, each new item is listed once, with Plex's details and
          links. Tautulli still provides Most watched. Libraries left out on either one are left out of both.
        </p>
      ) : null}
      {sources.length > 1 || newsletter.showOnceAcrossServers ? (
        <div className="flex items-start gap-3">
          <Switch
            id={`show-once-${newsletterId}`}
            checked={newsletter.showOnceAcrossServers}
            onCheckedChange={(showOnceAcrossServers) =>
              void saveField(
                newsletterId,
                { showOnceAcrossServers },
                setShowOnceSave,
                onNewsletterChanged,
                "Couldn't change that setting.",
              )
            }
            disabled={showOnceSave.status === "saving"}
            aria-describedby={`show-once-${newsletterId}-hint`}
            className="mt-0.5"
          />
          <div className="flex min-w-0 flex-1 flex-col gap-0.5">
            <div className="flex items-center justify-between gap-2">
              <Label htmlFor={`show-once-${newsletterId}`}>Show each item once across servers</Label>
              <SaveStatus state={showOnceSave} />
            </div>
            <p id={`show-once-${newsletterId}-hint`} className="text-xs text-muted-foreground">
              For two servers over the same files, like Plex and Jellyfin. Items with the same IMDb, TMDB, TVDB or ISBN
              are listed once, from the source listed first. Items without those IDs are always listed.
            </p>
          </div>
        </div>
      ) : null}
      {availableToAdd.length > 0 ? (
        <div className="flex items-center gap-2">
          <Select
            aria-label="Add a source to this newsletter"
            value={selectedId}
            onChange={(e) => setSelectedId(e.target.value)}
            className="max-w-xs"
          >
            <option value="">Select a source...</option>
            {availableToAdd.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </Select>
          <Button size="sm" variant="outline" onClick={() => void handleAdd()} disabled={!selectedId || adding}>
            {adding ? <Loader2 className="animate-spin" /> : null}
            Add
          </Button>
        </div>
      ) : null}
      {error ? (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      ) : null}
    </div>
  );
}

function LinkedGroups({
  newsletterId,
  groups,
  allGroups,
  onChange,
}: {
  newsletterId: string;
  groups: RecipientGroup[];
  allGroups: RecipientGroup[];
  onChange: (groups: RecipientGroup[]) => void;
}) {
  const [selectedId, setSelectedId] = useState("");
  const [adding, setAdding] = useState(false);
  const [removingId, setRemovingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const availableToAdd = allGroups.filter((g) => !groups.some((linked) => linked.id === g.id));

  async function handleAdd() {
    if (!selectedId) return;
    setAdding(true);
    setError(null);
    try {
      await addNewsletterGroup(newsletterId, selectedId);
      const added = allGroups.find((g) => g.id === selectedId);
      if (added) onChange([...groups, added]);
      setSelectedId("");
      toast({ variant: "success", title: "Recipient group linked", description: added?.name });
    } catch (err) {
      const message = err instanceof ApiError ? err.message : "Failed to add group.";
      setError(message);
      toast({ variant: "destructive", title: "Failed to link recipient group", description: message });
    } finally {
      setAdding(false);
    }
  }

  async function handleRemove(groupId: string) {
    setRemovingId(groupId);
    try {
      await removeNewsletterGroup(newsletterId, groupId);
      onChange(groups.filter((g) => g.id !== groupId));
      toast({ variant: "success", title: "Recipient group unlinked" });
    } catch (err) {
      toast({
        variant: "destructive",
        title: "Failed to unlink recipient group",
        description: err instanceof ApiError ? err.message : undefined,
      });
    } finally {
      setRemovingId(null);
    }
  }

  return (
    <div className="flex flex-col gap-2">
      <SubsectionHeading>Recipient groups</SubsectionHeading>
      {groups.length === 0 ? (
        <p className="text-sm text-muted-foreground">No recipient groups linked yet.</p>
      ) : (
        <ul className="flex flex-wrap gap-2">
          {groups.map((group) => (
            <li key={group.id}>
              <Badge variant="neutral" className="gap-1.5 py-1 pl-2.5 pr-1">
                {group.name}
                <button
                  type="button"
                  aria-label={`Remove ${group.name} from newsletter`}
                  onClick={() => void handleRemove(group.id)}
                  disabled={removingId === group.id}
                  className="-my-1 rounded-full p-1.5 hover:bg-muted-foreground/20"
                >
                  <X className="size-3" />
                </button>
              </Badge>
            </li>
          ))}
        </ul>
      )}
      {availableToAdd.length > 0 ? (
        <div className="flex items-center gap-2">
          <Select
            aria-label="Add a recipient group to this newsletter"
            value={selectedId}
            onChange={(e) => setSelectedId(e.target.value)}
            className="max-w-xs"
          >
            <option value="">Select a group...</option>
            {availableToAdd.map((g) => (
              <option key={g.id} value={g.id}>
                {g.name}
              </option>
            ))}
          </Select>
          <Button size="sm" variant="outline" onClick={() => void handleAdd()} disabled={!selectedId || adding}>
            {adding ? <Loader2 className="animate-spin" /> : null}
            Add
          </Button>
        </div>
      ) : null}
      {error ? (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      ) : null}
    </div>
  );
}

// The lookback has to be a whole number of days, at least one.
function lookbackProblem(value: string): string | null {
  const days = Number(value);
  if (value.trim() === "" || !Number.isInteger(days) || days < 1) return "Enter a whole number of days, 1 or more.";
  return null;
}

// How far back a send looks, read as a sentence instead of "Lookback
// (days)" (#512): "Include items added in the last [7] days".
function LookbackField({
  id,
  value,
  onChange,
  disabled,
  error,
}: {
  id: string;
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
  error?: string | null;
}) {
  const describedBy = [`${id}-unit`, error ? `${id}-error` : null].filter(Boolean).join(" ");
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1.5">
        <Label htmlFor={id}>Include items added in the last</Label>
        <span className="flex items-center gap-2">
          <Input
            id={id}
            type="number"
            min={1}
            step={1}
            required
            value={value}
            onChange={(e) => onChange(e.target.value)}
            disabled={disabled}
            className="w-20"
            aria-invalid={error ? true : undefined}
            aria-describedby={describedBy}
          />
          <span id={`${id}-unit`} className="text-sm">
            days
          </span>
        </span>
      </div>
      {error ? (
        <p id={`${id}-error`} className="text-xs text-destructive">
          {error}
        </p>
      ) : null}
    </div>
  );
}

type SaveState = { status: "idle" | "saving" | "saved" } | { status: "error"; message: string };

// Every field in the Content panel saves on its own and reports it the same
// way, inline next to the field, instead of a toast per change.
function SaveStatus({ state }: { state: SaveState }) {
  if (state.status === "saving") {
    return (
      <span className="flex items-center gap-1 text-xs text-muted-foreground" role="status">
        <Loader2 className="size-3 animate-spin" aria-hidden="true" />
        Saving...
      </span>
    );
  }
  if (state.status === "saved") {
    return (
      <span className="flex items-center gap-1 text-xs text-muted-foreground" role="status">
        <Check className="size-3" aria-hidden="true" />
        Saved
      </span>
    );
  }
  if (state.status === "error") {
    return (
      <span role="alert" className="text-xs text-destructive">
        {state.message}
      </span>
    );
  }
  return null;
}

async function saveField(
  newsletterId: string,
  input: Parameters<typeof updateNewsletter>[1],
  setState: (state: SaveState) => void,
  onChanged: (newsletter: Newsletter) => void,
  fallbackMessage: string,
) {
  setState({ status: "saving" });
  try {
    const { newsletter } = await updateNewsletter(newsletterId, input);
    onChanged(newsletter);
    setState({ status: "saved" });
  } catch (err) {
    setState({ status: "error", message: err instanceof ApiError ? err.message : fallbackMessage });
  }
}

function DesignPicker({
  newsletter,
  templates,
  onChanged,
}: {
  newsletter: Newsletter;
  templates: Template[];
  onChanged: (newsletter: Newsletter) => void;
}) {
  const [state, setState] = useState<SaveState>({ status: "idle" });
  const current = templates.find((t) => t.id === newsletter.templateId);

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center justify-between gap-2">
        <SubsectionHeading>Design</SubsectionHeading>
        <SaveStatus state={state} />
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Select
          aria-label="Design"
          value={newsletter.templateId ?? ""}
          onChange={(e) =>
            void saveField(
              newsletter.id,
              { templateId: e.target.value || null },
              setState,
              onChanged,
              "Couldn't change the design.",
            )
          }
          disabled={state.status === "saving"}
          className="max-w-xs"
        >
          <option value="">Default</option>
          {templates.map((template) => (
            <option key={template.id} value={template.id}>
              {template.name}
            </option>
          ))}
        </Select>
        <Button variant="outline" size="sm" asChild>
          <Link to={current ? `/designs/${current.id}` : "/designs"}>
            <Pencil />
            {current ? "Edit design" : "Manage designs"}
          </Link>
        </Button>
      </div>
      <p className="text-xs text-muted-foreground">
        {current
          ? "The font, intro, footer note, and buttons are part of the design."
          : "Default has no intro or buttons. To add them, or change the font, duplicate it in Designs."}
      </p>
    </div>
  );
}

// The newsletter's own editable fields (name, schedule, delivery, subject) —
// what used to live in a separate "Edit newsletter" dialog, reached only via
// a pencil icon that didn't include the Template/Sources/Groups pickers
// below it. Moved inline into the Details tab so every configuration field
// for a newsletter lives in one place instead of being split between a
// modal and the expanded row (see Fix: newsletter edit consolidation).
// Local state is seeded from `newsletter` once, when the section mounts
// (i.e. whenever the row is expanded) — same "reset on open" behavior the
// dialog had, since this section is itself unmounted on collapse.
function NewsletterDetailsForm({
  newsletter,
  smtpProfiles,
  dateOrder,
  onSaved,
  onDiscard,
}: {
  newsletter: Newsletter;
  smtpProfiles: SmtpProfile[];
  /** Its design's date order, for the subject preview (#390). */
  dateOrder?: DesignDateOrder;
  onSaved: (newsletter: Newsletter) => void;
  /** Starts the form again from the saved newsletter. */
  onDiscard: () => void;
}) {
  const [name, setName] = useState(newsletter.name);
  const [scheduleMode, setScheduleMode] = useState<ScheduleMode>(
    () => (parseCronToSimpleSchedule(newsletter.scheduleCron) ? "simple" : "advanced"),
  );
  const [simpleSchedule, setSimpleSchedule] = useState<SimpleSchedule>(
    () => parseCronToSimpleSchedule(newsletter.scheduleCron) ?? DEFAULT_SIMPLE_SCHEDULE,
  );
  const [advancedCron, setAdvancedCron] = useState(newsletter.scheduleCron);
  const [timezone, setTimezone] = useState(newsletter.timezone);
  const [lookbackDays, setLookbackDays] = useState(String(newsletter.lookbackDays));
  const [subjectTemplate, setSubjectTemplate] = useState(newsletter.subjectTemplate ?? "");
  const [smtpProfileId, setSmtpProfileId] = useState(newsletter.smtpProfileId ?? "");
  const [fromName, setFromName] = useState(newsletter.senderIdentity?.fromName ?? "");
  const [fromEmail, setFromEmail] = useState(newsletter.senderIdentity?.fromEmail ?? "");
  const [replyTo, setReplyTo] = useState(newsletter.senderIdentity?.replyTo ?? "");
  const [skipWhenEmpty, setSkipWhenEmpty] = useState(newsletter.skipWhenEmpty);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const idPrefix = `newsletter-${newsletter.id}`;

  function currentInput() {
    return {
      name,
      scheduleCron: scheduleMode === "simple" ? simpleScheduleToCron(simpleSchedule) : advancedCron,
      timezone,
      lookbackDays: Number(lookbackDays),
      subjectTemplate,
      smtpProfileId: smtpProfileId || null,
      senderIdentity: senderIdentityFor(fromName, fromEmail, replyTo),
      skipWhenEmpty,
    };
  }
  const { dirty, markSaved } = useSavedSnapshot(currentInput());
  // Viewers can look but not save, so there's nothing to warn them about.
  const canEdit = useHasRole("editor");
  useUnsavedChanges(canEdit && dirty);
  const lookbackError = lookbackProblem(lookbackDays);
  const subjectError = subjectProblem(subjectTemplate);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    if (lookbackError || subjectError) return;
    setSubmitting(true);
    try {
      const { newsletter: updated } = await updateNewsletter(newsletter.id, currentInput());
      onSaved(updated);
      markSaved();
      toast({ variant: "success", title: "Newsletter updated" });
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Something went wrong. Please try again.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form ref={saveShortcutRef} className="flex flex-col gap-4" onSubmit={handleSubmit} noValidate>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor={`${idPrefix}-name`}>Name</Label>
        <Input
          id={`${idPrefix}-name`}
          required
          value={name}
          onChange={(e) => setName(e.target.value)}
          disabled={submitting}
        />
      </div>

      {/* Schedule, Delivery, and Subject line grouped under one "Schedule"
          panel — previously three separate boxes stacked the full width of
          the expanded row; narrowing them into one column (see the
          Content-panel sibling this sits next to in NewsletterCard) also
          fixes how sparse the schedule grid looked stretched that wide. */}
      {/* Each panel is a named group, so a screen reader says which
          section a field is in ("Schedule, group"). */}
      <div role="group" aria-labelledby={`${idPrefix}-schedule-heading`} className="flex flex-col gap-4 rounded-md border border-border p-3">
        <ScheduleField
          heading={<SubsectionHeading id={`${idPrefix}-schedule-heading`}>Schedule</SubsectionHeading>}
          idPrefix={idPrefix}
          mode={scheduleMode}
          onModeChange={setScheduleMode}
          simple={simpleSchedule}
          onSimpleChange={setSimpleSchedule}
          scheduleCron={advancedCron}
          onScheduleCronChange={setAdvancedCron}
          timezone={timezone}
          onTimezoneChange={setTimezone}
          disabled={submitting}
        />
        <div role="group" aria-labelledby={`${idPrefix}-delivery-heading`} className="flex flex-col gap-3 border-t border-border pt-3">
          <SubsectionHeading id={`${idPrefix}-delivery-heading`}>Delivery</SubsectionHeading>
          <LookbackField
            id={`${idPrefix}-lookback`}
            value={lookbackDays}
            onChange={setLookbackDays}
            disabled={submitting}
            error={lookbackError}
          />
          <div className="grid grid-cols-2 gap-3">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor={`${idPrefix}-smtp`}>Email server</Label>
              <Select
                id={`${idPrefix}-smtp`}
                value={smtpProfileId}
                onChange={(e) => setSmtpProfileId(e.target.value)}
                disabled={submitting}
              >
                <option value="">None chosen</option>
                {smtpProfiles.map((profile) => (
                  <option key={profile.id} value={profile.id}>
                    {profile.name}
                  </option>
                ))}
              </Select>
            </div>
          </div>
          <SenderFields
            idPrefix={idPrefix}
            fromName={fromName}
            onFromNameChange={setFromName}
            fromEmail={fromEmail}
            onFromEmailChange={setFromEmail}
            savedFromEmail={newsletter.senderIdentity?.fromEmail}
            replyTo={replyTo}
            onReplyToChange={setReplyTo}
            profile={smtpProfiles.find((profile) => profile.id === smtpProfileId)}
            disabled={submitting}
          />
          <SubjectField
            id={`${idPrefix}-subject`}
            value={subjectTemplate}
            onChange={setSubjectTemplate}
            disabled={submitting}
            newsletterName={name}
            timeZone={timezone}
            lookbackDays={Number(lookbackDays)}
            dateOrder={dateOrder}
          />
          <div className="flex items-start gap-3">
            <Switch
              id={`${idPrefix}-skip-empty`}
              checked={skipWhenEmpty}
              onCheckedChange={setSkipWhenEmpty}
              disabled={submitting}
              aria-describedby={`${idPrefix}-skip-empty-hint`}
              className="mt-0.5"
            />
            <div className="flex flex-col gap-0.5">
              <Label htmlFor={`${idPrefix}-skip-empty`}>Skip scheduled sends when there&apos;s nothing new</Label>
              <p id={`${idPrefix}-skip-empty-hint`} className="text-xs text-muted-foreground">
                Nothing is emailed if nothing new was added in that time; History shows it as skipped. Send now
                always sends.
              </p>
            </div>
          </div>
        </div>
      </div>

      {error ? (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      ) : null}

      <SaveBar
        dirty={dirty}
        saving={submitting}
        disabled={lookbackError !== null || subjectError !== null}
        onDiscard={onDiscard}
      />
    </form>
  );
}

// Renders the next issue exactly as a send would (real items, template,
// intro/footer/buttons) without emailing anyone, and can send that render
// to a single address as a test.
export function NewsletterPreviewDialog({ newsletter, className }: { newsletter: Newsletter; className?: string }) {
  const auth = useOptionalAuth();
  // Viewers can preview; sending a test is for editors and admins.
  const canSendTest = useHasRole("editor");
  const [open, setOpen] = useState(false);
  const [preview, setPreview] = useState<NewsletterPreview | null>(null);
  const [previewScheme, setPreviewScheme] = usePreviewScheme();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [testTo, setTestTo] = useState("");
  const [sendingTest, setSendingTest] = useState(false);
  const [testError, setTestError] = useState<string | null>(null);

  async function load() {
    setLoading(true);
    setError(null);
    try {
      setPreview(await previewNewsletter(newsletter.id));
    } catch (err) {
      setPreview(null);
      setError(err instanceof ApiError ? err.message : "Couldn't build the preview.");
    } finally {
      setLoading(false);
    }
  }

  async function handleSendTest(event: FormEvent) {
    event.preventDefault();
    setSendingTest(true);
    setTestError(null);
    try {
      await sendTestNewsletter(newsletter.id, testTo);
      toast({ variant: "sent", title: "Test sent", description: `A test of ${newsletter.name} was sent to ${testTo}.` });
    } catch (err) {
      setTestError(err instanceof ApiError ? err.message : "Couldn't send the test.");
    } finally {
      setSendingTest(false);
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (next) {
          setTestTo(auth?.user?.email ?? "");
          setTestError(null);
          void load();
        }
      }}
    >
      <DialogTrigger asChild>
        <Button variant="outline" size="sm" className={className}>
          <Eye />
          Preview
        </Button>
      </DialogTrigger>
      <DialogContent className="max-w-3xl">
        <DialogHeader>
          <DialogTitle>Preview: {newsletter.name}</DialogTitle>
          <DialogDescription>
            What the next send would contain right now.
            {canSendTest ? " Nothing is emailed until you send a test." : ""}
          </DialogDescription>
        </DialogHeader>

        {loading ? (
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <Loader2 className="size-4 animate-spin" />
            Building preview...
          </div>
        ) : null}
        {error ? (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        ) : null}

        {preview && !loading ? (
          <div className="flex min-w-0 flex-col gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <p className="text-sm">
                <span className="text-muted-foreground">Subject: </span>
                {preview.subject}
              </p>
              <div className="ml-auto">
                <PreviewSchemeToggle scheme={previewScheme} onChange={setPreviewScheme} />
              </div>
            </div>
            <p className="text-sm text-muted-foreground">
              {preview.items.length === 0
                ? "Nothing new in the lookback window."
                : `${preview.items.length} ${preview.items.length === 1 ? "item" : "items"} from the last ${newsletter.lookbackDays} days.`}
            </p>
            <EmailPreviewFrame
              title={`Email preview for ${newsletter.name}`}
              html={preview.html}
              scheme={previewScheme}
              className="h-[60dvh]"
            />
          </div>
        ) : null}

        {!canSendTest ? (
          <div className="flex justify-end border-t border-border pt-4">
            <Button type="button" variant="outline" onClick={() => void load()} disabled={loading}>
              <RefreshCw />
              Refresh
            </Button>
          </div>
        ) : (
          <form className="flex flex-col gap-2 border-t border-border pt-4" onSubmit={handleSendTest} noValidate>
            <Label htmlFor={`newsletter-test-to-${newsletter.id}`}>Send a test to</Label>
            <div className="flex flex-col gap-2 sm:flex-row">
              <Input
                id={`newsletter-test-to-${newsletter.id}`}
                type="email"
                value={testTo}
                onChange={(e) => setTestTo(e.target.value)}
                placeholder="you@example.com"
                disabled={sendingTest}
              />
              <div className="flex gap-2">
                <Button type="submit" disabled={sendingTest || !testTo}>
                  {sendingTest ? <Loader2 className="animate-spin" /> : <Send />}
                  Send test
                </Button>
                <Button type="button" variant="outline" onClick={() => void load()} disabled={loading}>
                  <RefreshCw />
                  Refresh
                </Button>
              </div>
            </div>
            <p className="text-xs text-muted-foreground">
              Sent only to this address, with &quot;[Test]&quot; in the subject. It isn&apos;t added to History.
            </p>
            {testError ? (
              <p role="alert" className="text-sm text-destructive">
                {testError}
              </p>
            ) : null}
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}

// Under a newsletter's schedule on its row (#512): what will stop it
// sending, else when it sends next, and how its last send went, which
// opens its History. Shown whether or not the row is open, so a newsletter
// that can't send, or whose last send failed, is seen without looking.
function NewsletterStatusLine({ newsletter, onShowHistory }: { newsletter: Newsletter; onShowHistory: () => void }) {
  const warning = readinessWarning(newsletter);
  const summary = newsletter.summary;
  const lastRun = summary?.lastRun;
  const lastVariant = lastRun ? sendRunBadgeVariant(lastRun) : null;
  const LastIcon = lastVariant ? sendRunStatusIcon(lastVariant) : null;
  const lastAt = lastRun?.startedAt ?? lastRun?.finishedAt;
  if (!warning && !summary?.nextSendAt && !lastRun) return null;

  return (
    <span className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
      {warning ? (
        <span className="inline-flex items-center gap-1 font-medium text-amber-700 dark:text-amber-400">
          <TriangleAlert className="size-3.5 shrink-0" aria-hidden="true" />
          {warning}
        </span>
      ) : summary?.nextSendAt ? (
        <span>
          Next send <DateTime value={summary.nextSendAt} className="text-foreground" />
        </span>
      ) : null}
      {lastRun && lastVariant && LastIcon ? (
        <button
          type="button"
          onClick={onShowHistory}
          className="inline-flex items-center gap-1 rounded-sm underline-offset-2 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          Last send:{" "}
          <LastIcon className={cn("size-3.5 shrink-0", sendRunIconClass(lastVariant))} aria-hidden="true" />
          <span className="text-foreground">{sendRunBadgeLabel(lastRun)}</span>
          {lastAt ? (
            <>
              {" "}
              <DateTime value={lastAt} />
            </>
          ) : null}
        </button>
      ) : null}
    </span>
  );
}

function NewsletterCard({
  newsletter,
  allSources,
  allGroups,
  allTemplates,
  smtpProfiles,
  onChanged,
  onDeleted,
  onSummaryStale,
}: {
  newsletter: Newsletter;
  allSources: SourceConnection[];
  allGroups: RecipientGroup[];
  allTemplates: Template[];
  smtpProfiles: SmtpProfile[];
  onChanged: (newsletter: Newsletter) => void;
  onDeleted: (id: string) => void;
  /** Its sources, groups or sends changed, so the row's status line needs reloading. */
  onSummaryStale: () => void;
}) {
  // Viewers see everything here read-only; editors and admins can change
  // and send.
  const canEdit = useHasRole("editor");
  const [expanded, setExpanded] = useState(false);
  const [activeTab, setActiveTab] = useState("details");
  // Bumped by Discard, so the details form starts again from what's saved.
  const [detailsFormVersion, setDetailsFormVersion] = useState(0);
  const [toggling, setToggling] = useState(false);
  const [detail, setDetail] = useState<NewsletterDetail | null>(null);
  const [detailError, setDetailError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [sendResult, setSendResult] = useState<string | null>(null);
  const [sendError, setSendError] = useState<string | null>(null);
  const [sendRuns, setSendRuns] = useState<SendRun[] | null>(null);
  const [sendRunsError, setSendRunsError] = useState<string | null>(null);

  useEffect(() => {
    if (!expanded || detail) return;
    getNewsletterDetail(newsletter.id)
      .then(setDetail)
      .catch((err) => setDetailError(err instanceof ApiError ? err.message : "Failed to load details."));
  }, [expanded, detail, newsletter.id]);

  function refreshSendRuns() {
    listSendRuns(newsletter.id)
      .then(({ sendRuns: loaded }) => {
        setSendRuns(loaded);
        setSendRunsError(null);
      })
      .catch((err) => setSendRunsError(err instanceof ApiError ? err.message : "Failed to load send history."));
  }

  useEffect(() => {
    if (!expanded || sendRuns || sendRunsError) return;
    refreshSendRuns();
  }, [expanded, sendRuns, sendRunsError, newsletter.id]);

  async function handleToggleEnabled(next: boolean) {
    setToggling(true);
    try {
      const { newsletter: updated } = await updateNewsletter(newsletter.id, { isEnabled: next });
      onChanged(updated);
      // Scheduling one that can't send is allowed (it may be set up next),
      // but it shouldn't look fine when it isn't (#512).
      const problems = newsletterProblems({ ...updated, summary: newsletter.summary });
      toast(
        next && problems.length > 0
          ? {
              variant: "destructive",
              title: "Scheduled, but it won't send yet",
              description: `It has ${listProblems(problems)}.`,
            }
          : { variant: "success", title: next ? "Newsletter enabled" : "Newsletter disabled" },
      );
    } catch (err) {
      toast({
        variant: "destructive",
        title: "Failed to update newsletter",
        description: err instanceof ApiError ? err.message : undefined,
      });
    } finally {
      setToggling(false);
    }
  }

  async function handleSendNow() {
    setSending(true);
    setSendResult(null);
    setSendError(null);
    try {
      await sendNewsletterNow(newsletter.id);
      setSendResult("Send started.");
      toast({ variant: "sent", title: "Send started", description: `${newsletter.name} is being sent.` });
    } catch (err) {
      const message = err instanceof ApiError ? err.message : "Failed to start send.";
      setSendError(message);
      toast({ variant: "destructive", title: "Failed to start send", description: message });
    } finally {
      setSending(false);
      // Whether the send succeeded or failed, a new (or updated) SendRun
      // row exists now — refresh so it shows up immediately instead of
      // only after a manual page reload (see Fix 6).
      refreshSendRuns();
      onSummaryStale();
    }
  }

  async function handleDelete() {
    try {
      await deleteNewsletter(newsletter.id);
      onDeleted(newsletter.id);
      toast({ variant: "success", title: "Newsletter deleted", description: newsletter.name });
    } catch (err) {
      const message = err instanceof ApiError ? err.message : "Failed to delete.";
      setSendResult(message);
      toast({ variant: "destructive", title: "Failed to delete newsletter", description: message });
    }
  }

  const scheduleParts = describeScheduleParts(newsletter.scheduleCron, newsletter.timezone);
  return (
    <ListRow
      primary={<span className="truncate font-medium">{newsletter.name}</span>}
      secondary={
        // Split into a frequency badge, a bolder "when", and muted
        // timezone/lookback detail instead of one flat muted-gray sentence
        // — the pieces someone scans for (how often, when) stand out from
        // the pieces that are just context.
        <span className="mt-1 flex flex-wrap items-center gap-x-1.5 gap-y-1">
          <Badge variant="neutral">{scheduleParts.frequency}</Badge>
          <span className="text-sm text-foreground">{scheduleParts.when}</span>
          <span className="text-xs text-muted-foreground" aria-hidden="true">
            &middot;
          </span>
          <span className="text-xs text-muted-foreground">{scheduleParts.timezone}</span>
          <span className="text-xs text-muted-foreground" aria-hidden="true">
            &middot;
          </span>
          <span className="text-xs text-muted-foreground">
            {newsletter.lookbackDays === 1 ? "Last day" : `Last ${newsletter.lookbackDays} days`}
          </span>
          <span className="basis-full" aria-hidden="true" />
          <NewsletterStatusLine
            newsletter={newsletter}
            onShowHistory={() => {
              setExpanded(true);
              setActiveTab("history");
            }}
          />
        </span>
      }
      expand={{
        expanded,
        onToggle: () => {
          if (!expanded) setExpanded(true);
          else void confirmDiscard().then((discard) => discard && setExpanded(false));
        },
      }}
      actions={
        <>
          {/* Folded into the header row instead of a standalone full-width
              SettingRow below — the switch itself is no wider than the
              other header actions, so giving it its own row wasted space
              for a control this small. */}
          {/* On a phone (#512): Scheduled on its own line, then Preview and
              Send now as an equal pair, with More beside them. */}
          <label
            htmlFor={`newsletter-enabled-${newsletter.id}`}
            className="flex basis-full items-center gap-1.5 text-sm text-muted-foreground sm:basis-auto"
          >
            <Switch
              id={`newsletter-enabled-${newsletter.id}`}
              checked={newsletter.isEnabled}
              onCheckedChange={(checked) => void handleToggleEnabled(checked)}
              disabled={toggling || !canEdit}
            />
            {/* Says the state, like Recipients' Active and Inactive (and not
                "On", which is also the schedule's day field). Paused
                stops scheduled sends only; Send now still works. */}
            {newsletter.isEnabled ? "Scheduled" : "Paused"}
          </label>
          <NewsletterPreviewDialog newsletter={newsletter} className="flex-1 sm:flex-none" />
          {!canEdit ? null : (
            <>
              {/* Reachable without expanding the row — previously only lived
                  inside the Details tab, right next to Save changes, which
                  read as two unrelated actions crowded together. */}
              <Button
                variant="outline"
                size="sm"
                onClick={() => void handleSendNow()}
                disabled={sending}
                className="flex-1 sm:flex-none"
              >
                {sending ? <Loader2 className="animate-spin" /> : <Send />}
                Send now
              </Button>
              {/* Delete sat beside Send now (#512); it's in More now. */}
              <RowMoreMenu
                name={newsletter.name}
                remove={{
                  label: `Delete ${newsletter.name}`,
                  noun: "newsletter",
                  consequence: "Its schedule and send history are deleted with it.",
                  onConfirm: handleDelete,
                }}
              />
            </>
          )}
        </>
      }
    >
      {/* Also outside the expand block, same reasoning as Enabled above —
          Send now (now in the header actions) should give feedback whether
          or not the row happens to be expanded. */}
      {sendResult || sendError ? (
        <div className="flex flex-col gap-1 pb-3">
          {sendResult ? <span className="text-sm text-muted-foreground">{sendResult}</span> : null}
          {sendError ? (
            <span role="alert" className="text-sm text-destructive">
              {sendError}
            </span>
          ) : null}
        </div>
      ) : null}

      {expanded ? (
        <div className="flex flex-col border-t border-border pt-3">
          {/* Everything else editable about the newsletter — including the
              Template/Sources/Groups pickers that used to live only here,
              separate from the "Edit" dialog's name/schedule/delivery
              fields — now lives together under Details. History is the
              only thing left in what used to be this expanded section's
              flat content (see Fix: newsletter edit consolidation). */}
          <Tabs value={activeTab} onValueChange={setActiveTab}>
            <TabsList>
              <TabsTrigger value="details">Details</TabsTrigger>
              <TabsTrigger value="history">History</TabsTrigger>
            </TabsList>

            <TabsContent value="details">
              {/* Two columns once there's room — Schedule (the form, left)
                  and Content (Template/Sources/Groups, right) grouped as
                  their own panels instead of one long flat stack of boxes.
                  Below sm they stack, same as every other two-column form
                  section in this app. A disabled fieldset makes every
                  control inside read-only for viewers. */}
              <fieldset disabled={!canEdit} className="min-w-0">
                {!canEdit ? (
                  <p className="pb-3 text-sm text-muted-foreground">
                    You have viewer access, so these settings are read-only.
                  </p>
                ) : null}
                <div className="grid gap-4 sm:grid-cols-2 sm:items-start">
                  <NewsletterDetailsForm
                    key={detailsFormVersion}
                    onDiscard={() => setDetailsFormVersion((version) => version + 1)}
                    newsletter={newsletter}
                    smtpProfiles={smtpProfiles}
                    dateOrder={allTemplates.find((t) => t.id === newsletter.templateId)?.settings?.wording?.dateOrder}
                    onSaved={onChanged}
                  />

                  <div
                    role="group"
                    aria-labelledby={`newsletter-${newsletter.id}-content-heading`}
                    className="flex flex-col gap-4 rounded-md border border-border p-3"
                  >
                    <div className="flex flex-col gap-1">
                      <SubsectionHeading id={`newsletter-${newsletter.id}-content-heading`}>Content</SubsectionHeading>
                      {/* The form beside this waits for Save changes; this
                          panel doesn't (see "Saving" in CONTRIBUTING.md),
                          so it says so. */}
                      {canEdit ? <p className="text-xs text-muted-foreground">Changes here save as you make them.</p> : null}
                    </div>

                    {detailError ? (
                      <p role="alert" className="text-sm text-destructive">
                        {detailError}
                      </p>
                    ) : null}

                    {!detail && !detailError ? (
                      <div className="flex items-center gap-2 text-sm text-muted-foreground">
                        <Loader2 className="size-4 animate-spin" />
                        Loading details...
                      </div>
                    ) : null}

                    {detail ? (
                      <>
                        <DesignPicker newsletter={newsletter} templates={allTemplates} onChanged={onChanged} />
                        <LinkedSources
                          newsletter={newsletter}
                          onNewsletterChanged={onChanged}
                          sources={detail.sources}
                          allSources={allSources}
                          onChange={(sources) => {
                            setDetail((d) => (d ? { ...d, sources } : d));
                            onSummaryStale();
                          }}
                        />
                        <LinkedGroups
                          newsletterId={newsletter.id}
                          groups={detail.recipientGroups}
                          allGroups={allGroups}
                          onChange={(recipientGroups) => {
                            setDetail((d) => (d ? { ...d, recipientGroups } : d));
                            onSummaryStale();
                          }}
                        />
                      </>
                    ) : null}
                  </div>
                </div>
              </fieldset>
            </TabsContent>

            <TabsContent value="history">
              <SendRunHistoryList runs={sendRuns} error={sendRunsError} onRunsChanged={refreshSendRuns} />
            </TabsContent>
          </Tabs>
        </div>
      ) : null}
    </ListRow>
  );
}

export function NewslettersPage() {
  const canEdit = useHasRole("editor");
  const [newsletters, setNewsletters] = useState<Newsletter[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [allSources, setAllSources] = useState<SourceConnection[]>([]);
  const [allGroups, setAllGroups] = useState<RecipientGroup[]>([]);
  const [smtpProfiles, setSmtpProfiles] = useState<SmtpProfile[]>([]);
  const [allTemplates, setAllTemplates] = useState<Template[]>([]);

  // Reloads each row's status line (#512) without touching the
  // newsletters themselves, which may have unsaved edits open.
  function refreshSummaries() {
    listNewsletters()
      .then(({ newsletters: loaded }) => {
        const summaries = new Map(loaded.map((n) => [n.id, n.summary]));
        setNewsletters((prev) => (prev ?? []).map((n) => ({ ...n, summary: summaries.get(n.id) ?? n.summary })));
      })
      .catch(() => {
        // The status lines keep what they last showed.
      });
  }

  useEffect(() => {
    listNewsletters()
      .then(({ newsletters: loaded }) => setNewsletters(loaded))
      .catch((err) => setLoadError(err instanceof ApiError ? err.message : "Failed to load newsletters."));
    listSources()
      .then(({ sources }) => setAllSources(sources))
      .catch(() => {
        // Surfaced via each newsletter's own "Sources" section if it matters there.
      });
    // Only editors and admins can pick groups and email servers.
    if (canEdit) {
      listGroups()
        .then(({ groups }) => setAllGroups(groups))
        .catch(() => {
          // Surfaced via each newsletter's own "Recipient groups" section.
        });
      listSmtpProfiles()
        .then(({ smtpProfiles: profiles }) => setSmtpProfiles(profiles))
        .catch(() => {
          // The add-newsletter dialog just shows no SMTP options if this fails.
        });
    }
    listTemplates()
      .then(({ templates: loaded }) => setAllTemplates(loaded))
      .catch(() => {
        // The template picker just shows the default-layout option if this fails.
      });
  }, [canEdit]);

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Newsletters"
        description={
          canEdit
            ? "Build, schedule, and send digests from your connected sources."
            : "The digests LatestArr sends, with previews and send history."
        }
        actions={
          newsletters && canEdit ? (
            <AddNewsletterDialog
              smtpProfiles={smtpProfiles}
              templates={allTemplates}
              sources={allSources}
              groups={allGroups}
              onCreated={(newsletter, linked) => {
                setNewsletters((prev) => [...(prev ?? []), newsletter]);
                // Its status line was worked out before anything was connected.
                if (linked) refreshSummaries();
              }}
            />
          ) : null
        }
      />

      {loadError ? (
        <p role="alert" className="text-sm text-destructive">
          {loadError}
        </p>
      ) : null}

      {newsletters === null && !loadError ? (
        <ListSkeleton label="Loading newsletters..." />
      ) : null}

      {newsletters && newsletters.length === 0 ? (
        <EmptyState
          title="No newsletters yet"
          description={canEdit ? "Add one to start sending digests on a schedule." : "None have been set up yet."}
        />
      ) : null}

      {newsletters && newsletters.length > 0 ? (
        <div className="flex flex-col gap-3">
          {newsletters.map((newsletter) => (
            <NewsletterCard
              key={newsletter.id}
              newsletter={newsletter}
              allSources={allSources}
              allGroups={allGroups}
              allTemplates={allTemplates}
              smtpProfiles={smtpProfiles}
              onChanged={(updated) => {
                // A save returns the newsletter without its summary; keep
                // the old one until the reload below brings the new one
                // (a schedule change moves the next send).
                setNewsletters((prev) =>
                  (prev ?? []).map((n) => (n.id === updated.id ? { ...updated, summary: n.summary } : n)),
                );
                refreshSummaries();
              }}
              onDeleted={(id) => setNewsletters((prev) => (prev ?? []).filter((n) => n.id !== id))}
              onSummaryStale={refreshSummaries}
            />
          ))}
        </div>
      ) : null}
    </div>
  );
}
