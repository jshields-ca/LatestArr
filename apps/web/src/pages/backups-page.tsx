import { useEffect, useRef, useState } from "react";
import type { FormEvent, ReactNode } from "react";
import {
  CalendarClock,
  CheckCircle2,
  DatabaseBackup,
  Download,
  FolderOpen,
  History,
  KeyRound,
  Loader2,
  TriangleAlert,
  XCircle,
} from "lucide-react";

import { RowMoreMenu } from "@/components/list-row";
import { ScheduleField, type ScheduleMode } from "@/components/schedule-field";
import { CommandBox } from "@/components/command-box";
import { cn } from "@/lib/utils";
import { formatDateTime } from "@/lib/dates";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { CardsSkeleton } from "@/components/ui/skeleton";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { SaveBar } from "@/components/ui/save-bar";
import { PageHeader } from "@/components/ui/page-header";
import { Select } from "@/components/ui/select";
import { SettingRow } from "@/components/ui/setting-row";
import { Switch } from "@/components/ui/switch";
import { toast } from "@/components/ui/use-toast";
import {
  ApiError,
  type BackupFile,
  type BackupOverview,
  type BackupRetention,
  type BackupSettings,
  type BackupTrigger,
  backupDownloadUrl,
  createBackupNow,
  deleteBackup,
  getBackups,
  saveBackupSettings,
} from "@/lib/api";
import {
  DEFAULT_SIMPLE_SCHEDULE,
  formatScheduleForDisplay,
  parseCronToSimpleSchedule,
  type SimpleSchedule,
  simpleScheduleToCron,
} from "@/lib/schedule";
import { askToDiscard, saveShortcutRef, useSavedSnapshot, useUnsavedChanges } from "@/lib/unsaved-changes";

const RESTORE_DOCS_URL = "https://www.latestarr.app/docs/backups#restoring-a-backup";
const BACKUP_PATH_DOCS_URL = "https://www.latestarr.app/docs/backups#where-theyre-saved";

const TRIGGER_LABELS: Record<BackupTrigger, string> = {
  scheduled: "Scheduled",
  manual: "Manual",
  "pre-upgrade": "Before upgrade",
};

function formatSize(bytes: number): string {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

const formatWhen = (iso: string): string => formatDateTime(iso);

function errorMessage(err: unknown, fallback: string): string {
  return err instanceof ApiError ? err.message : fallback;
}

function retentionSummary(retention: BackupRetention): string {
  return retention.mode === "count"
    ? `keeps the latest ${retention.keep}`
    : `keeps ${retention.daily} daily, ${retention.weekly} weekly, and ${retention.monthly} monthly`;
}

// "Daily at 3:00 AM (UTC), keeps the latest 7", for the settings card's header.
function settingsSummary(settings: BackupSettings): string {
  const schedule = settings.enabled ? formatScheduleForDisplay(settings.scheduleCron, settings.timezone) : "Scheduled backups are off";
  return `${schedule}, ${retentionSummary(settings.retention)}.`;
}

// One fact in the status card: an icon, a label, and its value.
function Fact({ icon, label, children }: { icon: ReactNode; label: string; children: ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col gap-1">
      <dt className="flex items-center gap-2 text-sm text-muted-foreground [&_svg]:size-4 [&_svg]:shrink-0">
        {icon}
        {label}
      </dt>
      <dd className="min-w-0 pl-6 text-sm">{children}</dd>
    </div>
  );
}

// "Am I protected?" at a glance. The last backup comes from the files
// actually in the backup folder, so it always agrees with the list below,
// unless the most recent attempt failed, which is shown instead.
function StatusCard({ overview }: { overview: BackupOverview }) {
  const { lastRun, nextRun, settings, location, backups } = overview;
  const newest = backups[0];
  const failed = lastRun && !lastRun.ok && (!newest || lastRun.at > newest.createdAt) ? lastRun : null;
  const totalBytes = backups.reduce((sum, backup) => sum + backup.sizeBytes, 0);

  return (
    <Card>
      <CardContent className="flex flex-col gap-4 pt-6">
        <dl className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Fact
            icon={
              failed ? (
                <XCircle className="text-destructive" aria-hidden="true" />
              ) : newest ? (
                <CheckCircle2 className="text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
              ) : (
                <DatabaseBackup aria-hidden="true" />
              )
            }
            label="Last backup"
          >
            {failed ? (
              <span className="text-destructive">
                The last backup failed, {formatWhen(failed.at)}: {failed.error ?? "unknown error"}
              </span>
            ) : newest ? (
              <>
                {formatWhen(newest.createdAt)}{" "}
                <span className="text-muted-foreground">({TRIGGER_LABELS[newest.trigger].toLowerCase()})</span>
              </>
            ) : (
              "No backups yet."
            )}
          </Fact>
          <Fact icon={<CalendarClock aria-hidden="true" />} label="Next backup">
            {settings.enabled && nextRun ? formatWhen(nextRun) : <span className="text-muted-foreground">Scheduled backups are off.</span>}
          </Fact>
          <Fact icon={<FolderOpen aria-hidden="true" />} label="Saved to">
            <code className="break-all font-mono text-xs">{location.path}</code>
          </Fact>
          <Fact icon={<DatabaseBackup aria-hidden="true" />} label="Stored">
            {backups.length === 0
              ? "None"
              : `${backups.length} ${backups.length === 1 ? "backup" : "backups"}, ${formatSize(totalBytes)}`}
          </Fact>
        </dl>
        {location.sameDiskAsDatabase ? (
          <div role="note" className="flex gap-3 rounded-md border border-amber-500/40 bg-amber-500/10 px-3 py-2.5 text-sm">
            <TriangleAlert className="mt-0.5 size-4 shrink-0 text-amber-700 dark:text-amber-400" aria-hidden="true" />
            <p>
              <span className="font-medium">On the same disk as the database,</span> so a failed disk would take both.
              Set <code className="font-mono text-xs">BACKUP_PATH</code> to another disk, a NAS, or a folder your own
              backup tool copies off this machine.{" "}
              <a href={BACKUP_PATH_DOCS_URL} target="_blank" rel="noreferrer" className="underline underline-offset-4">
                How to set it
              </a>
              .
            </p>
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}

function BackupRow({
  backup,
  restoring,
  onRestoreToggle,
  onDeleted,
}: {
  backup: BackupFile;
  restoring: boolean;
  onRestoreToggle: () => void;
  onDeleted: (filename: string) => void;
}) {
  const when = formatWhen(backup.createdAt);
  return (
    <li className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 py-3 first:pt-0 last:pb-0">
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-2">
          <p className="font-medium">{when}</p>
          <Badge variant={backup.trigger === "pre-upgrade" ? "accent" : "neutral"}>{TRIGGER_LABELS[backup.trigger]}</Badge>
        </div>
        <p className="text-sm text-muted-foreground">
          {backup.version === "earlier" ? "From before 0.12" : `LatestArr ${backup.version}`} · {formatSize(backup.sizeBytes)}
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Button variant="outline" size="sm" asChild>
          <a href={backupDownloadUrl(backup.filename)} download aria-label={`Download the backup from ${when}`}>
            <Download />
            Download
          </a>
        </Button>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={onRestoreToggle}
          aria-expanded={restoring}
          aria-label={`Restore steps for the backup from ${when}`}
        >
          <History />
          Restore steps
        </Button>
        <RowMoreMenu
          name={`the backup from ${when}`}
          remove={{
            label: `Delete the backup from ${when}`,
            noun: "backup",
            onConfirm: () =>
            deleteBackup(backup.filename)
              .then(() => {
                onDeleted(backup.filename);
                toast({ variant: "success", title: "Backup deleted" });
              })
              .catch((err) => {
                toast({ variant: "destructive", title: "Couldn't delete the backup", description: errorMessage(err, "") || undefined });
                throw err;
              })
          }}
        />
      </div>
      {restoring ? <RestoreSteps backup={backup} /> : null}
    </li>
  );
}

function BackupsCard({ backups, onDeleted }: { backups: BackupFile[]; onDeleted: (filename: string) => void }) {
  // The backup whose restore steps are open, one at a time.
  const [restoring, setRestoring] = useState<string | null>(null);
  return (
    <Card>
      <CardHeader>
        <CardTitle id="backups-list-heading">Saved backups</CardTitle>
        <CardDescription>
          Newest first. To restore one from another server, see the{" "}
          <a href={RESTORE_DOCS_URL} target="_blank" rel="noreferrer" className="underline underline-offset-4">
            restore guide
          </a>
          .
        </CardDescription>
      </CardHeader>
      <CardContent>
        {backups.length === 0 ? (
          <div className="flex flex-col items-center gap-2 rounded-md border border-dashed border-border px-4 py-8 text-center">
            <DatabaseBackup className="size-6 text-muted-foreground" aria-hidden="true" />
            <p className="text-sm text-muted-foreground">None yet. Back up now, or wait for the schedule.</p>
          </div>
        ) : (
          <ul aria-labelledby="backups-list-heading" className="flex flex-col divide-y divide-border">
            {backups.map((backup) => (
              <BackupRow
                key={backup.filename}
                backup={backup}
                restoring={restoring === backup.filename}
                onRestoreToggle={() => setRestoring((open) => (open === backup.filename ? null : backup.filename))}
                onDeleted={onDeleted}
              />
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}

// The schedule reads as a sentence, with the form behind Change: it's set
// once and rarely touched, while the backups below are what people come for.
function ScheduleCard({ overview, onSaved }: { overview: BackupOverview; onSaved: (next: BackupOverview) => void }) {
  const [open, setOpen] = useState(false);
  const [dirty, setDirty] = useState(false);
  // Bumped by Discard, so the form starts again from what's saved.
  const [formVersion, setFormVersion] = useState(0);
  const toggleRef = useRef<HTMLButtonElement>(null);

  async function toggle() {
    if (open && dirty && !(await askToDiscard())) return;
    setOpen(!open);
  }

  return (
    <Card>
      <CardHeader className="flex-row flex-wrap items-start justify-between gap-x-4 gap-y-3 space-y-0">
        <div className="flex min-w-0 flex-1 flex-col gap-1.5">
          <CardTitle>Schedule and retention</CardTitle>
          <CardDescription>{settingsSummary(overview.settings)}</CardDescription>
        </div>
        <Button
          ref={toggleRef}
          type="button"
          variant="outline"
          size="sm"
          onClick={() => void toggle()}
          aria-label={open ? "Close the schedule settings" : "Change the schedule"}
        >
          {open ? "Close" : "Change"}
        </Button>
      </CardHeader>
      {open ? (
        <CardContent>
          <ScheduleForm
            key={formVersion}
            saved={overview.settings}
            onDirtyChange={setDirty}
            onSaved={(next) => {
              onSaved(next);
              setOpen(false);
              toggleRef.current?.focus();
            }}
            onDiscard={() => setFormVersion((version) => version + 1)}
          />
        </CardContent>
      ) : null}
    </Card>
  );
}

function ScheduleForm({
  saved,
  onDirtyChange,
  onSaved,
  onDiscard,
}: {
  saved: BackupSettings;
  onDirtyChange: (dirty: boolean) => void;
  onSaved: (next: BackupOverview) => void;
  onDiscard: () => void;
}) {
  const [enabled, setEnabled] = useState(saved.enabled);
  const [scheduleMode, setScheduleMode] = useState<ScheduleMode>(() =>
    parseCronToSimpleSchedule(saved.scheduleCron) ? "simple" : "advanced",
  );
  const [simpleSchedule, setSimpleSchedule] = useState<SimpleSchedule>(
    () => parseCronToSimpleSchedule(saved.scheduleCron) ?? { ...DEFAULT_SIMPLE_SCHEDULE, frequency: "daily", hour: 3 },
  );
  const [advancedCron, setAdvancedCron] = useState(saved.scheduleCron);
  const [timezone, setTimezone] = useState(saved.timezone);
  const [mode, setMode] = useState<BackupRetention["mode"]>(saved.retention.mode);
  const [keep, setKeep] = useState(String(saved.retention.mode === "count" ? saved.retention.keep : 7));
  const [daily, setDaily] = useState(String(saved.retention.mode === "calendar" ? saved.retention.daily : 7));
  const [weekly, setWeekly] = useState(String(saved.retention.mode === "calendar" ? saved.retention.weekly : 4));
  const [monthly, setMonthly] = useState(String(saved.retention.mode === "calendar" ? saved.retention.monthly : 6));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function currentSettings() {
    const retention: BackupRetention =
      mode === "count"
        ? { mode, keep: Number(keep) }
        : { mode, daily: Number(daily), weekly: Number(weekly), monthly: Number(monthly) };
    return {
      enabled,
      scheduleCron: scheduleMode === "simple" ? simpleScheduleToCron(simpleSchedule) : advancedCron,
      timezone,
      retention,
    };
  }
  const { dirty } = useSavedSnapshot(currentSettings());
  useUnsavedChanges(dirty);
  useEffect(() => {
    onDirtyChange(dirty);
    return () => onDirtyChange(false);
  }, [dirty, onDirtyChange]);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    setSaving(true);
    try {
      onSaved(await saveBackupSettings(currentSettings()));
      toast({ variant: "success", title: "Backup settings saved" });
    } catch (err) {
      setError(errorMessage(err, "Couldn't save the backup settings."));
      setSaving(false);
    }
  }

  const numberField = (id: string, label: string, value: string, onChange: (value: string) => void, max: number) => (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={id}>{label}</Label>
      <Input
        id={id}
        type="number"
        min={0}
        max={max}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="w-24"
        disabled={saving}
      />
    </div>
  );

  return (
    <form ref={saveShortcutRef} className="flex max-w-xl flex-col gap-5" onSubmit={handleSubmit} noValidate>
      <SettingRow
        label="Back up on a schedule"
        htmlFor="backups-enabled"
        className="py-0"
        control={<Switch id="backups-enabled" checked={enabled} onCheckedChange={setEnabled} disabled={saving} />}
      />
      {enabled ? (
        <ScheduleField
          idPrefix="backups"
          mode={scheduleMode}
          onModeChange={setScheduleMode}
          simple={simpleSchedule}
          onSimpleChange={setSimpleSchedule}
          scheduleCron={advancedCron}
          onScheduleCronChange={setAdvancedCron}
          timezone={timezone}
          onTimezoneChange={setTimezone}
          disabled={saving}
        />
      ) : null}
      <fieldset className="flex flex-col gap-3 border-t border-border pt-4">
        <legend className="sr-only">Retention</legend>
        <div className="flex flex-wrap items-end gap-4">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="backups-retention">Which backups to keep</Label>
            <Select
              id="backups-retention"
              className="w-64"
              value={mode}
              disabled={saving}
              onChange={(e) => setMode(e.target.value === "calendar" ? "calendar" : "count")}
            >
              <option value="count">The most recent ones</option>
              <option value="calendar">Daily, weekly, and monthly ones</option>
            </Select>
          </div>
          {mode === "count" ? numberField("backups-keep", "How many", keep, setKeep, 365) : null}
        </div>
        {mode === "calendar" ? (
          <div className="flex flex-wrap gap-4">
            {numberField("backups-daily", "Days", daily, setDaily, 90)}
            {numberField("backups-weekly", "Weeks", weekly, setWeekly, 52)}
            {numberField("backups-monthly", "Months", monthly, setMonthly, 120)}
          </div>
        ) : null}
        <p className="text-xs text-muted-foreground">
          Old backups are only removed after a new one succeeds, and the newest is always kept. The last three made
          before an upgrade are kept regardless.
        </p>
      </fieldset>
      <SaveBar dirty={dirty} saving={saving} errors={error ? [error] : []} onDiscard={onDiscard} />
    </form>
  );
}

// The container's name, for the restore commands (#485). LatestArr can't
// see it from inside the container, so it's typed here and remembered in
// this browser. Only Docker's own name characters are used, so a pasted
// name can't add anything else to a command someone copies and runs.
const CONTAINER_KEY = "latestarr-container-name";
const DEFAULT_CONTAINER = "latestarr";
const CONTAINER_NAME = /^[a-zA-Z0-9][a-zA-Z0-9_.-]{0,127}$/;

function savedContainer(): string {
  try {
    return window.localStorage.getItem(CONTAINER_KEY) ?? DEFAULT_CONTAINER;
  } catch {
    return DEFAULT_CONTAINER;
  }
}

/** How to restore one backup, opened from its row with its file name filled in. */
function RestoreSteps({ backup }: { backup: BackupFile }) {
  const [typed, setTyped] = useState(savedContainer);
  const trimmed = typed.trim();
  const nameOk = trimmed === "" || CONTAINER_NAME.test(trimmed);
  const container = trimmed && nameOk ? trimmed : DEFAULT_CONTAINER;

  function changeContainer(value: string) {
    setTyped(value);
    try {
      const name = value.trim();
      if (name && name !== DEFAULT_CONTAINER && CONTAINER_NAME.test(name)) window.localStorage.setItem(CONTAINER_KEY, name);
      else window.localStorage.removeItem(CONTAINER_KEY);
    } catch {
      // Not remembered, which is fine.
    }
  }

  const file = backup.filename;
  const steps = [
    { title: "Check it (optional)", command: `docker exec -it ${container} node dist/cli.js check-backup ${file}` },
    { title: "Stage the restore", command: `docker exec -it ${container} node dist/cli.js restore ${file}` },
    { title: "Restart to swap it in", command: `docker restart ${container}` },
  ];
  return (
    <div className="mt-1 flex w-full flex-col gap-4 rounded-md border border-border bg-muted/40 p-4">
      <p className="text-sm font-medium">
        Restore the backup from {formatWhen(backup.createdAt)}{" "}
        <span className="font-normal text-muted-foreground">by running these on the server.</span>
      </p>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="restore-container">Container name</Label>
        <Input
          id="restore-container"
          value={typed}
          onChange={(e) => changeContainer(e.target.value)}
          placeholder={DEFAULT_CONTAINER}
          autoComplete="off"
          spellCheck={false}
          aria-invalid={!nameOk}
          aria-describedby="restore-container-hint"
          className="max-w-xs font-mono"
        />
        <p
          id="restore-container-hint"
          role={nameOk ? undefined : "alert"}
          className={cn("text-xs", nameOk ? "text-muted-foreground" : "text-destructive")}
        >
          {nameOk
            ? "As docker ps shows it. This browser remembers it."
            : `A container name uses letters, digits, ".", "_" and "-", so these use ${DEFAULT_CONTAINER} until it's fixed.`}
        </p>
      </div>
      <ol className="flex flex-col gap-3">
        {steps.map((step, index) => (
          <li key={step.title} className="flex gap-3">
            <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-accent text-xs font-semibold text-accent-foreground">
              {index + 1}
            </span>
            <div className="flex min-w-0 flex-1 flex-col gap-1.5">
              <p className="text-sm font-medium">{step.title}</p>
              <CommandBox command={step.command} />
            </div>
          </li>
        ))}
      </ol>
      <p className="text-sm text-muted-foreground">
        Your current database is kept beside it, renamed <code className="font-mono text-xs">latestarr.db.before-restore-&lt;time&gt;</code>,
        in case you change your mind.{" "}
        <a href={RESTORE_DOCS_URL} target="_blank" rel="noreferrer" className="underline underline-offset-4">
          Full restore guide
        </a>
        .
      </p>
    </div>
  );
}

// Always in view, not only with the restore steps: by the time someone is
// restoring, it's too late to have kept the key.
function KeepTheKeyNote() {
  return (
    <div className="flex gap-3 px-1 text-sm">
      <KeyRound className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
      <p className="max-w-3xl text-muted-foreground">
        <span className="font-medium text-foreground">Keep ENCRYPTION_KEY safe, separately.</span> Backups don&apos;t include
        it, so without it a restored backup&apos;s source and email server passwords can&apos;t be read. Backups hold every
        recipient&apos;s email address and your send history, so keep them as private as the server.
      </p>
    </div>
  );
}

export function BackupsPage() {
  const [overview, setOverview] = useState<BackupOverview | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [backingUp, setBackingUp] = useState(false);

  function load() {
    getBackups()
      .then(setOverview)
      .catch((err) => setLoadError(errorMessage(err, "Couldn't load backups.")));
  }

  useEffect(load, []);

  async function backUpNow() {
    setBackingUp(true);
    try {
      const { backup } = await createBackupNow();
      toast({ variant: "success", title: "Backed up", description: formatSize(backup.sizeBytes) });
    } catch (err) {
      toast({ variant: "destructive", title: "The backup failed", description: errorMessage(err, "") || undefined });
    } finally {
      setBackingUp(false);
      load();
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Backups"
        description="Checked copies of everything LatestArr keeps, made while it runs."
        actions={
          overview ? (
            <Button onClick={() => void backUpNow()} disabled={backingUp}>
              {backingUp ? <Loader2 className="animate-spin" /> : <DatabaseBackup />}
              Back up now
            </Button>
          ) : null
        }
      />

      {loadError ? (
        <p role="alert" className="text-sm text-destructive">
          {loadError}
        </p>
      ) : null}

      {overview === null && !loadError ? (
        <CardsSkeleton label="Loading backups..." cards={[3, 4]} />
      ) : null}

      {overview ? (
        <>
          <StatusCard overview={overview} />
          <ScheduleCard overview={overview} onSaved={setOverview} />
          <BackupsCard
            backups={overview.backups}
            onDeleted={(filename) =>
              setOverview((prev) => prev && { ...prev, backups: prev.backups.filter((b) => b.filename !== filename) })
            }
          />
          <KeepTheKeyNote />
        </>
      ) : null}
    </div>
  );
}
