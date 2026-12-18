import { useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";

import { useAuth } from "@/components/auth-provider";
import { confirmAction } from "@/components/confirm-dialog";
import { type ThemePreference, useTheme } from "@/components/theme-provider";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { SaveActions } from "@/components/ui/save-actions";
import { Select } from "@/components/ui/select";
import { SettingRow } from "@/components/ui/setting-row";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { toast } from "@/components/ui/use-toast";
import {
  ApiError,
  getAuthProviders,
  getSessions,
  signOutOtherSessions,
  signOutSession,
  startSsoLink,
  unlinkSso,
  updateCurrentUser,
  type SignedInSession,
  type UserPreferences,
} from "@/lib/api";
import { formatDateTime } from "@/lib/dates";
import { hasRole } from "@/lib/roles";
import { TIMEZONES } from "@/lib/schedule";
import { guardClose, saveShortcutRef, useUnsavedChanges } from "@/lib/unsaved-changes";
import { describeUserAgent } from "@/lib/user-agent";

type Tab = "profile" | "display" | "sign-ins";

const THEME_CHOICES: { value: ThemePreference; label: string }[] = [
  { value: "dark", label: "Dark" },
  { value: "light", label: "Light" },
  { value: "system", label: "Match my device" },
];

const browserTimeZone = (() => {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone;
  } catch {
    return "UTC";
  }
})();

/** How a moment would be written with these choices, to show before saving. */
function sampleDate(timeZone: string, timeFormat: UserPreferences["timeFormat"]): string {
  try {
    return new Date().toLocaleString(undefined, {
      weekday: "short",
      month: "short",
      day: "numeric",
      hour: "numeric",
      minute: "2-digit",
      ...(timeZone ? { timeZone } : {}),
      ...(timeFormat === "12h" ? { hour12: true } : timeFormat === "24h" ? { hour12: false } : {}),
    });
  } catch {
    return "";
  }
}

// Opened from the account menu (header) or the phone menu, so they hold
// its open state: a dialog inside the menu's popover would close with it.
// Everything here is only yours (#496); settings for the whole install
// are on the App settings page.
export function EditProfileDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const { user, refresh } = useAuth();
  const { preference: themeHere, setPreference: setThemeHere } = useTheme();
  const [tab, setTab] = useState<Tab>("profile");
  const isAdmin = hasRole(user?.role, "admin");

  const [displayName, setDisplayName] = useState(user?.displayName ?? "");
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [ssoAvailable, setSsoAvailable] = useState(false);
  const [ssoBusy, setSsoBusy] = useState(false);

  // The Display tab starts from what's showing here: the account's theme,
  // or this browser's while the account has none.
  const saved = user?.preferences;
  const startTheme: ThemePreference = saved?.theme ?? themeHere;
  const [theme, setTheme] = useState<ThemePreference>(startTheme);
  const [timeZone, setTimeZone] = useState(saved?.timeZone ?? "");
  const [timeFormat, setTimeFormat] = useState<UserPreferences["timeFormat"]>(saved?.timeFormat ?? "auto");
  const [updateNotices, setUpdateNotices] = useState(saved?.updateNotices ?? true);
  const [savingDisplay, setSavingDisplay] = useState(false);
  const [displayError, setDisplayError] = useState<string | null>(null);

  // Each opening starts from the current values. Only the moment it opens
  // counts: a refreshed user while it's open mustn't wipe what's typed.
  const wasOpen = useRef(false);
  useEffect(() => {
    if (open && !wasOpen.current) {
      getAuthProviders()
        .then((providers) => setSsoAvailable(providers.oidc))
        .catch(() => setSsoAvailable(false));
      setTab("profile");
      setDisplayName(user?.displayName ?? "");
      setCurrentPassword("");
      setNewPassword("");
      setError(null);
      setTheme(startTheme);
      setTimeZone(saved?.timeZone ?? "");
      setTimeFormat(saved?.timeFormat ?? "auto");
      setUpdateNotices(saved?.updateNotices ?? true);
      setDisplayError(null);
    }
    wasOpen.current = open;
  });

  // Linking goes to the identity provider and back (#317).
  async function handleLinkSso() {
    setSsoBusy(true);
    setError(null);
    try {
      const { url } = await startSsoLink();
      window.location.assign(url);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Couldn't start linking SSO.");
      setSsoBusy(false);
    }
  }

  async function handleUnlinkSso() {
    const confirmed = await confirmAction({
      title: "Unlink SSO?",
      description: "You'll sign in with your password until you link it again.",
      confirmLabel: "Unlink",
    });
    if (!confirmed) return;
    setSsoBusy(true);
    setError(null);
    try {
      await unlinkSso();
      await refresh();
      toast({ variant: "success", title: "SSO unlinked" });
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Couldn't unlink SSO.");
    } finally {
      setSsoBusy(false);
    }
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    if ((currentPassword || newPassword) && !(currentPassword && newPassword)) {
      setError("Enter both your current password and a new password to change it.");
      return;
    }
    setSubmitting(true);
    try {
      await updateCurrentUser({
        displayName: displayName || undefined,
        currentPassword: currentPassword || undefined,
        newPassword: newPassword || undefined,
      });
      await refresh();
      onOpenChange(false);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Something went wrong. Please try again.");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleSaveDisplay(event: FormEvent) {
    event.preventDefault();
    setDisplayError(null);
    setSavingDisplay(true);
    try {
      await updateCurrentUser({
        preferences: {
          theme,
          timeZone: timeZone || null,
          timeFormat,
          ...(isAdmin ? { updateNotices } : {}),
        },
      });
      setThemeHere(theme);
      await refresh();
      toast({ variant: "success", title: "Display settings saved" });
      onOpenChange(false);
    } catch (err) {
      setDisplayError(err instanceof ApiError ? err.message : "Couldn't save your display settings.");
    } finally {
      setSavingDisplay(false);
    }
  }

  const profileDirty = displayName !== (user?.displayName ?? "") || currentPassword !== "" || newPassword !== "";
  const displayDirty =
    theme !== startTheme ||
    timeZone !== (saved?.timeZone ?? "") ||
    timeFormat !== (saved?.timeFormat ?? "auto") ||
    (isAdmin && updateNotices !== (saved?.updateNotices ?? true));
  const dirty = profileDirty || displayDirty;
  useUnsavedChanges(open && dirty);

  return (
    <Dialog open={open} onOpenChange={guardClose(dirty, onOpenChange)}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Edit profile</DialogTitle>
          <DialogDescription>Settings that are only yours. They follow you to any browser you sign in on.</DialogDescription>
        </DialogHeader>
        <Tabs value={tab} onValueChange={(value) => setTab(value as Tab)}>
          <TabsList>
            <TabsTrigger value="profile">Profile</TabsTrigger>
            <TabsTrigger value="display">Display</TabsTrigger>
            <TabsTrigger value="sign-ins">Sign-ins</TabsTrigger>
          </TabsList>

          <TabsContent value="profile">
            <form className="flex flex-col gap-4" onSubmit={handleSubmit} ref={saveShortcutRef} noValidate>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="profile-display-name">Display name</Label>
                <Input
                  id="profile-display-name"
                  required
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  disabled={submitting}
                />
              </div>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="profile-current-password">Current password (to change password)</Label>
                <Input
                  id="profile-current-password"
                  type="password"
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  disabled={submitting}
                />
              </div>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="profile-new-password">New password</Label>
                <Input
                  id="profile-new-password"
                  type="password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  disabled={submitting}
                />
                <p className="text-xs text-muted-foreground">A new password signs you out everywhere else.</p>
              </div>

              {error ? (
                <p role="alert" className="text-sm text-destructive">
                  {error}
                </p>
              ) : null}

              <DialogFooter>
                <SaveActions dirty={profileDirty} saving={submitting} />
              </DialogFooter>
            </form>

            {ssoAvailable ? (
              <div className="flex flex-col gap-2 border-t border-border pt-4">
                <div className="flex flex-col gap-0.5">
                  <span className="text-sm font-medium">Single sign-on</span>
                  <p className="text-xs text-muted-foreground">
                    {user?.ssoLinked
                      ? "Linked: you can sign in with SSO."
                      : "Link your SSO account to sign in with it. You'll sign in at your identity provider and come back here."}
                  </p>
                </div>
                <div>
                  {user?.ssoLinked ? (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => void handleUnlinkSso()}
                      disabled={ssoBusy || !user.hasPassword}
                      title={user.hasPassword ? undefined : "This account signs in only with SSO"}
                    >
                      Unlink SSO
                    </Button>
                  ) : (
                    <Button type="button" variant="outline" size="sm" onClick={() => void handleLinkSso()} disabled={ssoBusy}>
                      Link SSO
                    </Button>
                  )}
                </div>
              </div>
            ) : null}
          </TabsContent>

          <TabsContent value="display">
            <form className="flex flex-col gap-4" onSubmit={handleSaveDisplay} ref={saveShortcutRef} noValidate>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="profile-theme">Theme</Label>
                <Select
                  id="profile-theme"
                  value={theme}
                  onChange={(e) => setTheme(e.target.value as ThemePreference)}
                  disabled={savingDisplay}
                >
                  {THEME_CHOICES.map((choice) => (
                    <option key={choice.value} value={choice.value}>
                      {choice.label}
                    </option>
                  ))}
                </Select>
              </div>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="profile-time-zone">Time zone</Label>
                <Select
                  id="profile-time-zone"
                  value={timeZone}
                  onChange={(e) => setTimeZone(e.target.value)}
                  disabled={savingDisplay}
                >
                  <option value="">This browser's ({browserTimeZone})</option>
                  {TIMEZONES.map((zone) => (
                    <option key={zone} value={zone}>
                      {zone}
                    </option>
                  ))}
                </Select>
              </div>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="profile-time-format">Clock</Label>
                <Select
                  id="profile-time-format"
                  value={timeFormat}
                  onChange={(e) => setTimeFormat(e.target.value as UserPreferences["timeFormat"])}
                  disabled={savingDisplay}
                  aria-describedby="profile-date-sample"
                >
                  <option value="auto">This browser's usual</option>
                  <option value="12h">12-hour</option>
                  <option value="24h">24-hour</option>
                </Select>
                <p id="profile-date-sample" className="text-xs text-muted-foreground">
                  Dates and times will look like {sampleDate(timeZone, timeFormat)}. Newsletters keep their own time zone for
                  sending.
                </p>
              </div>
              {isAdmin ? (
                <SettingRow
                  label="Update notices"
                  description="Show when a new release of LatestArr is out. A security release shows either way."
                  htmlFor="profile-update-notices"
                  className="py-0"
                  control={
                    <Switch
                      id="profile-update-notices"
                      checked={updateNotices}
                      onCheckedChange={setUpdateNotices}
                      disabled={savingDisplay}
                    />
                  }
                />
              ) : null}

              {displayError ? (
                <p role="alert" className="text-sm text-destructive">
                  {displayError}
                </p>
              ) : null}

              <DialogFooter>
                <SaveActions dirty={displayDirty} saving={savingDisplay} />
              </DialogFooter>
            </form>
          </TabsContent>

          <TabsContent value="sign-ins">
            <SignIns />
          </TabsContent>
        </Tabs>
      </DialogContent>
    </Dialog>
  );
}

/** Where you're signed in, with a way to sign out the others (#496). */
function SignIns() {
  const [sessions, setSessions] = useState<SignedInSession[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function load() {
    try {
      setSessions((await getSessions()).sessions);
      setError(null);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Couldn't load where you're signed in.");
    }
  }

  useEffect(() => {
    void load();
  }, []);

  async function handleSignOut(session: SignedInSession) {
    setBusy(true);
    try {
      await signOutSession(session.id);
      toast({ variant: "success", title: `Signed out ${describeUserAgent(session.userAgent)}` });
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Couldn't sign that out.");
    } finally {
      await load();
      setBusy(false);
    }
  }

  async function handleSignOutOthers() {
    const confirmed = await confirmAction({
      title: "Sign out everywhere else?",
      description: "Every other browser and device signed in as you will need to sign in again. This one stays signed in.",
      confirmLabel: "Sign out everywhere else",
    });
    if (!confirmed) return;
    setBusy(true);
    try {
      const { signedOut } = await signOutOtherSessions();
      toast({
        variant: "success",
        title: signedOut === 1 ? "Signed out 1 other sign-in" : `Signed out ${signedOut} other sign-ins`,
      });
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Couldn't sign out the others.");
    } finally {
      await load();
      setBusy(false);
    }
  }

  const others = sessions?.filter((session) => !session.current).length ?? 0;

  return (
    <div className="flex flex-col gap-3">
      {error ? (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      ) : null}
      {sessions === null && !error ? <p className="text-sm text-muted-foreground">Loading…</p> : null}
      {sessions ? (
        <ul className="flex max-h-72 flex-col divide-y divide-border overflow-y-auto rounded-md border" aria-label="Where you're signed in">
          {sessions.map((session) => (
            <li key={session.id} className="flex items-start justify-between gap-3 px-3 py-2.5">
              <div className="flex min-w-0 flex-col gap-0.5">
                <p className="flex flex-wrap items-center gap-2 text-sm font-medium">
                  {describeUserAgent(session.userAgent)}
                  {session.current ? <Badge variant="accent">This browser</Badge> : null}
                </p>
                <p className="text-xs text-muted-foreground">
                  {session.lastSeenAt && !session.current ? `Last active ${formatDateTime(session.lastSeenAt)}. ` : ""}
                  Signed in on {formatDateTime(session.createdAt)}
                  {session.ip ? ` from ${session.ip}` : ""}.
                </p>
              </div>
              {session.current ? null : (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={busy}
                  onClick={() => void handleSignOut(session)}
                  aria-label={`Sign out ${describeUserAgent(session.userAgent)}, signed in ${formatDateTime(session.createdAt)}`}
                >
                  Sign out
                </Button>
              )}
            </li>
          ))}
        </ul>
      ) : null}
      {sessions ? (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs text-muted-foreground">
            {others === 0 ? "You're not signed in anywhere else." : "Don't recognize one? Sign it out and change your password."}
          </p>
          {others > 0 ? (
            <Button type="button" variant="outline" size="sm" disabled={busy} onClick={() => void handleSignOutOthers()}>
              Sign out everywhere else
            </Button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
