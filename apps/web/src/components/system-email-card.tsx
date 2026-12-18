import { useEffect, useState } from "react";
import { KeyRound, Loader2 } from "lucide-react";

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { toast } from "@/components/ui/use-toast";
import { ApiError, getSystemMail, saveSystemMail, type SmtpProfile, type SystemMailSettings } from "@/lib/api";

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

// The email server LatestArr sends its own email through: password reset
// links. On App settings since #496; it was on Email servers.
export function SystemEmailCard({ profiles }: { profiles: SmtpProfile[] }) {
  const [settings, setSettings] = useState<SystemMailSettings | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    getSystemMail()
      .then(setSettings)
      .catch((err) => setError(err instanceof ApiError ? err.message : "Couldn't load the system email setting."));
  }, [profiles]);

  async function choose(smtpProfileId: string) {
    setSaving(true);
    setError(null);
    try {
      const saved = await saveSystemMail(smtpProfileId || null);
      setSettings(saved);
      toast({ variant: "success", title: smtpProfileId ? "System email turned on" : "System email turned off" });
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Couldn't save the system email setting.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Card id="system-email">
      <CardHeader className="flex flex-row items-start gap-3 space-y-0">
        <KeyRound className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
        <div className="flex flex-col gap-1">
          <CardTitle className="text-base">System email</CardTitle>
          <CardDescription>The email server LatestArr uses for its own email, like password reset links.</CardDescription>
        </div>
      </CardHeader>
      <CardContent className="flex flex-col gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <Label htmlFor="system-mail-profile" className="sr-only">
            System email server
          </Label>
          <Select
            id="system-mail-profile"
            className="w-64"
            value={settings?.smtpProfileId ?? ""}
            disabled={!settings || saving}
            onChange={(e) => void choose(e.target.value)}
          >
            <option value="">Off</option>
            {profiles.map((profile) => (
              <option key={profile.id} value={profile.id}>
                {profile.name}
              </option>
            ))}
          </Select>
          {saving ? <Loader2 className="size-4 animate-spin text-muted-foreground" aria-label="Saving" /> : null}
        </div>
        {settings ? (
          <p className={settings.resetLinks.available ? "text-sm text-muted-foreground" : "text-sm text-amber-800 dark:text-amber-400"}>
            {resetLinksStatus(settings)}
          </p>
        ) : null}
        {error ? (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        ) : null}
      </CardContent>
    </Card>
  );
}

