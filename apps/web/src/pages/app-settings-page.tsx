import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import { Link } from "react-router-dom";
import { BellRing, DatabaseBackup } from "lucide-react";

import { SystemEmailCard } from "@/components/system-email-card";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PageHeader } from "@/components/ui/page-header";
import { SaveBar } from "@/components/ui/save-bar";
import { Select } from "@/components/ui/select";
import { SettingRow } from "@/components/ui/setting-row";
import { CardsSkeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { toast } from "@/components/ui/use-toast";
import {
  ApiError,
  getAppSettings,
  listSmtpProfiles,
  updateAppSettings,
  type AppSettings,
  type AppSettingsView,
  type SmtpProfile,
} from "@/lib/api";
import { saveShortcutRef, useSavedSnapshot, useUnsavedChanges } from "@/lib/unsaved-changes";

// Send history choices, in days. A value saved through the API that isn't
// one of these is offered too, so the form never changes it unasked.
const HISTORY_CHOICES: { days: number; label: string }[] = [
  { days: 30, label: "30 days" },
  { days: 90, label: "90 days" },
  { days: 180, label: "6 months" },
  { days: 365, label: "1 year" },
  { days: 730, label: "2 years" },
  { days: 1825, label: "5 years" },
];

function sessionDaysProblem(value: string): string | null {
  const days = Number(value);
  return value.trim() !== "" && Number.isInteger(days) && days >= 1 && days <= 365
    ? null
    : "Sign-ins last a whole number of days, 1 to 365.";
}

function SettingsForm({
  view,
  onSaved,
  onDiscard,
}: {
  view: AppSettingsView;
  onSaved: (view: AppSettingsView) => void;
  onDiscard: () => void;
}) {
  const { settings, locked } = view;
  const [updateCheck, setUpdateCheck] = useState(settings.updateCheck);
  const [sessionDays, setSessionDays] = useState(String(settings.sessionDays));
  const [sendHistory, setSendHistory] = useState(settings.sendHistoryDays === null ? "" : String(settings.sendHistoryDays));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function current(): Partial<AppSettings> {
    return {
      ...(!locked.updateCheck && { updateCheck }),
      sessionDays: Number(sessionDays),
      sendHistoryDays: sendHistory === "" ? null : Number(sendHistory),
    };
  }
  const { dirty, markSaved } = useSavedSnapshot(current());
  useUnsavedChanges(dirty);
  const sessionError = sessionDaysProblem(sessionDays);
  const historyChoices =
    settings.sendHistoryDays !== null && !HISTORY_CHOICES.some((choice) => choice.days === settings.sendHistoryDays)
      ? [...HISTORY_CHOICES, { days: settings.sendHistoryDays, label: `${settings.sendHistoryDays} days` }].sort(
          (a, b) => a.days - b.days,
        )
      : HISTORY_CHOICES;
  const shortening =
    sendHistory !== "" && (settings.sendHistoryDays === null || Number(sendHistory) < settings.sendHistoryDays);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (sessionError) return;
    setError(null);
    setSaving(true);
    try {
      const saved = await updateAppSettings(current());
      onSaved(saved);
      markSaved();
      toast({ variant: "success", title: "App settings saved" });
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Couldn't save the app settings.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>For everyone</CardTitle>
        <CardDescription>These apply to the whole of LatestArr, for every user.</CardDescription>
      </CardHeader>
      <CardContent>
        <form ref={saveShortcutRef} className="flex max-w-xl flex-col gap-5" onSubmit={handleSubmit} noValidate>
          <SettingRow
            label="Check for new releases"
            description={
              locked.updateCheck
                ? `Set by ${locked.updateCheck} in LatestArr's environment, so it's changed there.`
                : "Once a day, LatestArr asks GitHub whether a newer version is out and tells admins. Nothing about this install is sent."
            }
            htmlFor="app-update-check"
            className="py-0"
            disabled={Boolean(locked.updateCheck)}
            control={
              <Switch
                id="app-update-check"
                checked={updateCheck}
                onCheckedChange={setUpdateCheck}
                disabled={saving || Boolean(locked.updateCheck)}
              />
            }
          />

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="app-session-days">Stay signed in for</Label>
            <div className="flex items-center gap-2">
              <Input
                id="app-session-days"
                type="number"
                min={1}
                max={365}
                step={1}
                value={sessionDays}
                onChange={(e) => setSessionDays(e.target.value)}
                className="w-24"
                disabled={saving}
                aria-invalid={sessionError ? true : undefined}
                aria-describedby="app-session-days-hint"
              />
              <span className="text-sm text-muted-foreground">days</span>
            </div>
            <p id="app-session-days-hint" className={sessionError ? "text-xs text-destructive" : "text-xs text-muted-foreground"}>
              {sessionError ?? "How long before people have to sign in again. A change applies to new sign-ins."}
            </p>
          </div>

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="app-send-history">Keep send history</Label>
            <Select
              id="app-send-history"
              className="w-48"
              value={sendHistory}
              onChange={(e) => setSendHistory(e.target.value)}
              disabled={saving}
              aria-describedby="app-send-history-hint"
            >
              <option value="">Forever</option>
              {historyChoices.map((choice) => (
                <option key={choice.days} value={String(choice.days)}>
                  {choice.label}
                </option>
              ))}
            </Select>
            <p
              id="app-send-history-hint"
              className={shortening && dirty ? "text-xs text-amber-700 dark:text-amber-400" : "text-xs text-muted-foreground"}
            >
              {shortening && dirty
                ? "Older sends, with who got them, are deleted when you save, and every day after. Each newsletter's latest send is always kept."
                : "Who got each send, and what was in it. Each newsletter's latest send is always kept."}
            </p>
          </div>

          {error ? (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          ) : null}
          <SaveBar dirty={dirty} saving={saving} disabled={Boolean(sessionError)} onDiscard={onDiscard} />
        </form>
      </CardContent>
    </Card>
  );
}

// Admins' settings for the whole install (#496). Each person's own
// settings stay under Edit profile, in the account menu.
export function AppSettingsPage() {
  const [view, setView] = useState<AppSettingsView | null>(null);
  // Bumped by Discard, so the form starts again from what's saved.
  const [formVersion, setFormVersion] = useState(0);
  const [profiles, setProfiles] = useState<SmtpProfile[]>([]);
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    getAppSettings()
      .then(setView)
      .catch((err) => setLoadError(err instanceof ApiError ? err.message : "Couldn't load the app settings."));
    listSmtpProfiles()
      .then(({ smtpProfiles }) => setProfiles(smtpProfiles))
      .catch(() => {
        // System email then offers only Off, and says why it can't send.
      });
  }, []);

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="App settings"
        description="Settings for the whole of LatestArr. Your own name, password and sign-in are under Edit profile, in the menu with your name."
      />

      {loadError ? (
        <p role="alert" className="text-sm text-destructive">
          {loadError}
        </p>
      ) : null}
      {!view && !loadError ? <CardsSkeleton label="Loading app settings..." cards={[3]} /> : null}
      {view ? (
        <SettingsForm
          key={formVersion}
          view={view}
          onSaved={setView}
          onDiscard={() => setFormVersion((version) => version + 1)}
        />
      ) : null}

      <SystemEmailCard profiles={profiles} />

      <Card>
        <CardHeader>
          <CardTitle>Elsewhere</CardTitle>
          <CardDescription>More settings for the whole of LatestArr have their own pages.</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-2 text-sm">
          <Link to="/backups" className="inline-flex w-fit items-center gap-2 text-tertiary underline-offset-2 hover:underline">
            <DatabaseBackup className="size-4" aria-hidden="true" />
            Backups: schedule and how many to keep
          </Link>
          <Link to="/notifications" className="inline-flex w-fit items-center gap-2 text-tertiary underline-offset-2 hover:underline">
            <BellRing className="size-4" aria-hidden="true" />
            Notifications: alerts when a send or backup fails
          </Link>
        </CardContent>
      </Card>
    </div>
  );
}
