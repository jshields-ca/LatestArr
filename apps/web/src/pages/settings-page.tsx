import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import { BellRing, Loader2 } from "lucide-react";

import { useOptionalAuth } from "@/components/auth-provider";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PageHeader } from "@/components/ui/page-header";
import { SaveBar } from "@/components/ui/save-bar";
import { Select } from "@/components/ui/select";
import { SettingRow } from "@/components/ui/setting-row";
import { SettingsGroup, SettingsGroups } from "@/components/ui/settings-group";
import { CardsSkeleton } from "@/components/ui/skeleton";
import { SubsectionHeading } from "@/components/ui/subsection-heading";
import { Switch } from "@/components/ui/switch";
import { toast } from "@/components/ui/use-toast";
import {
  ApiError,
  getAppSettings,
  getNotificationSettings,
  getSystemMail,
  listSmtpProfiles,
  saveNotificationSettings,
  saveSystemMail,
  sendTestAlert,
  updateAppSettings,
  type AlertDeliveryResult,
  type AppSettings,
  type AppSettingsView,
  type NotificationSettings,
  type NotificationSettingsInput,
  type SmtpProfile,
  type SystemMailSettings,
  type WebhookFormat,
} from "@/lib/api";
import { useScrollToHash } from "@/lib/scroll-to-hash";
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

const WEBHOOK_FORMATS: { value: WebhookFormat; label: string; placeholder: string }[] = [
  { value: "discord", label: "Discord", placeholder: "https://discord.com/api/webhooks/..." },
  { value: "slack", label: "Slack", placeholder: "https://hooks.slack.com/services/..." },
  { value: "ntfy", label: "ntfy", placeholder: "https://ntfy.sh/your-topic" },
  { value: "apprise", label: "Apprise", placeholder: "http://apprise:8000/notify/your-key" },
  { value: "json", label: "Generic JSON", placeholder: "https://example.com/hooks/latestarr" },
];

function sessionDaysProblem(value: string): string | null {
  const days = Number(value);
  return value.trim() !== "" && Number.isInteger(days) && days >= 1 && days <= 365
    ? null
    : "Sign-ins last a whole number of days, 1 to 365.";
}

function resetLinksStatus(settings: SystemMailSettings): string {
  if (settings.resetLinks.available) {
    return "People can reset a forgotten password with an emailed link, from the sign-in page.";
  }
  switch (settings.resetLinks.reason) {
    case "no_system_mail":
      return "Choose an email server to let people reset a forgotten password with an emailed link.";
    case "no_web_origin":
      return "Reset links are off: set WEB_ORIGIN to the address people use to reach LatestArr, then restart it.";
    case "origin_mismatch":
      return `Reset links are off: WEB_ORIGIN is ${settings.webOrigin ?? "not set"}, but you're using ${window.location.origin}, so the links would be broken. Set WEB_ORIGIN to the address people use, then restart LatestArr.`;
  }
}

interface Loaded {
  app: AppSettingsView;
  alerts: NotificationSettings;
  systemMail: SystemMailSettings;
  smtpProfiles: SmtpProfile[];
}

function SettingsForm({
  loaded,
  onSaved,
  onDiscard,
}: {
  loaded: Loaded;
  onSaved: (changes: Partial<Loaded>) => void;
  onDiscard: () => void;
}) {
  const myEmail = useOptionalAuth()?.user?.email;
  const { app, alerts, systemMail, smtpProfiles } = loaded;
  const { settings, locked } = app;

  const [onFailure, setOnFailure] = useState(alerts.onFailure);
  const [onPartialFailure, setOnPartialFailure] = useState(alerts.onPartialFailure);
  const [onBackupFailure, setOnBackupFailure] = useState(alerts.onBackupFailure ?? true);
  const [emailEnabled, setEmailEnabled] = useState(alerts.email.enabled);
  // Suggested when nothing's saved: the only email server, and your address.
  const [alertServerId, setAlertServerId] = useState(
    alerts.email.smtpProfileId ?? (smtpProfiles.length === 1 ? smtpProfiles[0]!.id : ""),
  );
  const [emailTo, setEmailTo] = useState(alerts.email.to || (myEmail ?? ""));
  const [webhookEnabled, setWebhookEnabled] = useState(alerts.webhook.enabled);
  const [webhookFormat, setWebhookFormat] = useState<WebhookFormat>(alerts.webhook.format);
  // Empty means "keep the saved URL", since the saved one is never sent back.
  const [webhookUrl, setWebhookUrl] = useState("");

  const [systemServerId, setSystemServerId] = useState(systemMail.smtpProfileId ?? "");

  const [updateCheck, setUpdateCheck] = useState(settings.updateCheck);
  const [sessionDays, setSessionDays] = useState(String(settings.sessionDays));
  const [sendHistory, setSendHistory] = useState(settings.sendHistoryDays === null ? "" : String(settings.sendHistoryDays));

  const [saving, setSaving] = useState(false);
  const [errors, setErrors] = useState<string[]>([]);
  const [testing, setTesting] = useState(false);
  const [testError, setTestError] = useState<string | null>(null);
  const [testResults, setTestResults] = useState<AlertDeliveryResult[] | null>(null);

  function currentAlerts(): NotificationSettingsInput {
    return {
      onFailure,
      onPartialFailure,
      onBackupFailure,
      email: { enabled: emailEnabled, smtpProfileId: alertServerId || null, to: emailTo },
      webhook: { enabled: webhookEnabled, format: webhookFormat, ...(webhookUrl && { url: webhookUrl }) },
    };
  }
  function currentApp(): Partial<AppSettings> {
    return {
      ...(!locked.updateCheck && { updateCheck }),
      sessionDays: Number(sessionDays),
      sendHistoryDays: sendHistory === "" ? null : Number(sendHistory),
    };
  }
  // One form to the reader, three settings to the server. Each has its own
  // snapshot, so a save sends only what changed, and if one is refused the
  // others stay saved and only that one stays unsaved.
  const alertsForm = useSavedSnapshot(currentAlerts());
  const systemMailForm = useSavedSnapshot(systemServerId);
  const appForm = useSavedSnapshot(currentApp());
  const dirty = alertsForm.dirty || systemMailForm.dirty || appForm.dirty;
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
  const formatInfo = WEBHOOK_FORMATS.find((format) => format.value === webhookFormat)!;

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (sessionError) return;
    setErrors([]);
    setSaving(true);
    const problems: string[] = [];
    const save = async (what: string, run: () => Promise<void>) => {
      try {
        await run();
      } catch (err) {
        problems.push(`${what} not saved: ${err instanceof ApiError ? err.message : "something went wrong. Please try again."}`);
      }
    };
    if (alertsForm.dirty) {
      await save("Alerts", async () => {
        const { settings: next } = await saveNotificationSettings(currentAlerts());
        onSaved({ alerts: next });
        setWebhookUrl("");
        alertsForm.markSaved();
      });
    }
    if (systemMailForm.dirty) {
      await save("System email", async () => {
        onSaved({ systemMail: await saveSystemMail(systemServerId || null) });
        systemMailForm.markSaved();
      });
    }
    if (appForm.dirty) {
      await save("Signing in, send history and new releases", async () => {
        onSaved({ app: await updateAppSettings(currentApp()) });
        appForm.markSaved();
      });
    }
    setErrors(problems);
    setSaving(false);
    if (problems.length === 0) toast({ variant: "success", title: "Settings saved" });
  }

  async function handleTest() {
    setTesting(true);
    setTestError(null);
    setTestResults(null);
    try {
      setTestResults((await sendTestAlert(currentAlerts())).results);
    } catch (err) {
      setTestError(err instanceof ApiError ? err.message : "Couldn't send a test alert.");
    } finally {
      setTesting(false);
    }
  }

  const serverOptions = smtpProfiles.map((profile) => (
    <option key={profile.id} value={profile.id}>
      {profile.name}
    </option>
  ));

  return (
    <form ref={saveShortcutRef} className="flex flex-col gap-4" onSubmit={handleSubmit} noValidate>
      <SettingsGroups>
        <SettingsGroup
          id="alerts"
          title="Alerts"
          description="Hear about a problem before someone asks where this week's email went. At most one an hour for each newsletter, and one for backups."
        >
          <div role="group" aria-labelledby="alerts-when" className="flex flex-col gap-4">
            <SubsectionHeading id="alerts-when">Tell me when</SubsectionHeading>
            <SettingRow
              label="A scheduled send fails"
              description="Including a newsletter that can't send at all, e.g. its email server was deleted. Send now shows you its result instead."
              htmlFor="alert-on-failure"
              className="py-0"
              control={<Switch id="alert-on-failure" checked={onFailure} onCheckedChange={setOnFailure} disabled={saving} />}
            />
            <SettingRow
              label="A scheduled send only reaches some recipients"
              htmlFor="alert-on-partial"
              className="py-0"
              control={
                <Switch id="alert-on-partial" checked={onPartialFailure} onCheckedChange={setOnPartialFailure} disabled={saving} />
              }
            />
            <SettingRow
              label="A backup fails"
              description="Scheduled or manual. Older backups are kept until a new one succeeds."
              htmlFor="alert-on-backup"
              className="py-0"
              control={
                <Switch id="alert-on-backup" checked={onBackupFailure} onCheckedChange={setOnBackupFailure} disabled={saving} />
              }
            />
          </div>

          <div role="group" aria-labelledby="alerts-where" className="flex flex-col gap-4 border-t border-border pt-5">
            <SubsectionHeading id="alerts-where">Where to send them</SubsectionHeading>
            <SettingRow
              label="Email me"
              description="If the email server is the problem, this can't get through either, so consider a webhook too."
              htmlFor="alert-email-enabled"
              className="py-0"
              control={
                <Switch id="alert-email-enabled" checked={emailEnabled} onCheckedChange={setEmailEnabled} disabled={saving} />
              }
            />
            {emailEnabled ? (
              <div className="grid gap-3 border-l-2 border-border pl-4 sm:grid-cols-2">
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="alert-email-smtp">Send using</Label>
                  <Select
                    id="alert-email-smtp"
                    value={alertServerId}
                    onChange={(e) => setAlertServerId(e.target.value)}
                    disabled={saving}
                  >
                    <option value="">Choose an email server</option>
                    {serverOptions}
                  </Select>
                </div>
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="alert-email-to">Send alerts to</Label>
                  <Input
                    id="alert-email-to"
                    type="email"
                    value={emailTo}
                    onChange={(e) => setEmailTo(e.target.value)}
                    disabled={saving}
                    placeholder="you@example.com"
                  />
                </div>
              </div>
            ) : null}
            <SettingRow
              label="Send to a webhook"
              description="Discord, Slack, ntfy, Apprise (which reaches most other services), or generic JSON to your own endpoint."
              htmlFor="alert-webhook-enabled"
              className="py-0"
              control={
                <Switch
                  id="alert-webhook-enabled"
                  checked={webhookEnabled}
                  onCheckedChange={setWebhookEnabled}
                  disabled={saving}
                />
              }
            />
            {webhookEnabled ? (
              <div className="grid gap-3 border-l-2 border-border pl-4 sm:grid-cols-[10rem_minmax(0,1fr)]">
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="alert-webhook-format">Service</Label>
                  <Select
                    id="alert-webhook-format"
                    value={webhookFormat}
                    onChange={(e) => setWebhookFormat(e.target.value as WebhookFormat)}
                    disabled={saving}
                  >
                    {WEBHOOK_FORMATS.map((format) => (
                      <option key={format.value} value={format.value}>
                        {format.label}
                      </option>
                    ))}
                  </Select>
                </div>
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="alert-webhook-url">Webhook URL</Label>
                  <Input
                    id="alert-webhook-url"
                    type="url"
                    value={webhookUrl}
                    onChange={(e) => setWebhookUrl(e.target.value)}
                    disabled={saving}
                    placeholder={alerts.webhook.hasUrl ? "Saved. Enter a new URL to replace it." : formatInfo.placeholder}
                    aria-describedby="alert-webhook-url-hint"
                  />
                  <p id="alert-webhook-url-hint" className="text-xs text-muted-foreground">
                    {alerts.webhook.hasUrl
                      ? `Currently posting to ${alerts.webhook.urlHost ?? "a saved URL"}. It's stored encrypted and never shown again.`
                      : "Stored encrypted. Treat it like a password: anyone with it can post to your channel."}
                  </p>
                </div>
              </div>
            ) : null}
            <div className="flex flex-col items-start gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => void handleTest()}
                disabled={testing || saving || (!emailEnabled && !webhookEnabled)}
              >
                {testing ? <Loader2 className="animate-spin" /> : <BellRing />}
                Send test alert
              </Button>
              {testError ? (
                <p role="alert" className="text-sm text-destructive">
                  {testError}
                </p>
              ) : null}
              {testResults ? (
                <ul className="flex flex-col gap-1 text-sm" aria-label="Test alert results">
                  {testResults.map((result) => (
                    <li
                      key={result.destination}
                      className={result.ok ? "text-emerald-700 dark:text-emerald-400" : "text-destructive"}
                    >
                      {result.destination === "email" ? "Email" : "Webhook"}:{" "}
                      {result.ok ? "sent" : `failed (${result.error ?? "unknown error"})`}
                    </li>
                  ))}
                </ul>
              ) : null}
            </div>
          </div>
        </SettingsGroup>

        <SettingsGroup id="system-email" title="System email" description="LatestArr's own email, like password reset links.">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="system-mail-profile">System email server</Label>
            <Select
              id="system-mail-profile"
              className="w-full sm:w-64"
              value={systemServerId}
              onChange={(e) => setSystemServerId(e.target.value)}
              disabled={saving}
              aria-describedby="system-mail-status"
            >
              <option value="">Off</option>
              {serverOptions}
            </Select>
            <p
              id="system-mail-status"
              className={
                systemMail.resetLinks.available || systemMailForm.dirty
                  ? "text-xs text-muted-foreground"
                  : "text-xs text-amber-800 dark:text-amber-400"
              }
            >
              {!systemMailForm.dirty
                ? resetLinksStatus(systemMail)
                : systemServerId
                  ? "Used for password reset links once you save."
                  : "Saving turns off password reset links."}
            </p>
          </div>
        </SettingsGroup>

        <SettingsGroup id="signing-in" title="Signing in" description="How long before people have to sign in again.">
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
              {sessionError ?? "A change applies to new sign-ins."}
            </p>
          </div>
        </SettingsGroup>

        <SettingsGroup id="send-history" title="Send history" description="How far back the record of past sends goes.">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="app-send-history">Keep send history</Label>
            <Select
              id="app-send-history"
              className="w-full sm:w-64"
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
              className={shortening && appForm.dirty ? "text-xs text-amber-800 dark:text-amber-400" : "text-xs text-muted-foreground"}
            >
              {shortening && appForm.dirty
                ? "Older sends, with who got them, are deleted when you save, and every day after. Each newsletter's latest send is always kept."
                : "Who got each send, and what was in it. Each newsletter's latest send is always kept."}
            </p>
          </div>
        </SettingsGroup>

        <SettingsGroup id="new-releases" title="New releases" description="Whether LatestArr looks for updates.">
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
        </SettingsGroup>
      </SettingsGroups>

      <SaveBar dirty={dirty} saving={saving} disabled={Boolean(sessionError)} errors={errors} onDiscard={onDiscard} />
    </form>
  );
}

// Admins' settings for the whole install (#496), with the failure alerts
// that had a page of their own (Notifications) until 0.14.0. Each person's
// own settings are on Your account.
export function SettingsPage() {
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  // Bumped by Discard, so the form starts again from what's saved.
  const [formVersion, setFormVersion] = useState(0);
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    Promise.all([getAppSettings(), getNotificationSettings(), getSystemMail(), listSmtpProfiles()])
      .then(([app, { settings: alerts }, systemMail, { smtpProfiles }]) => setLoaded({ app, alerts, systemMail, smtpProfiles }))
      .catch((err) => setLoadError(err instanceof ApiError ? err.message : "Couldn't load the settings."));
  }, []);
  useScrollToHash(loaded !== null);

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Settings" description="For the whole of LatestArr and everyone who uses it." />

      {loadError ? (
        <p role="alert" className="text-sm text-destructive">
          {loadError}
        </p>
      ) : null}
      {!loaded && !loadError ? <CardsSkeleton label="Loading settings..." cards={[5]} /> : null}
      {loaded ? (
        <SettingsForm
          key={formVersion}
          loaded={loaded}
          onSaved={(changes) => setLoaded((prev) => prev && { ...prev, ...changes })}
          onDiscard={() => setFormVersion((version) => version + 1)}
        />
      ) : null}
    </div>
  );
}
