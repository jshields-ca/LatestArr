import { memo, useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";
import { KeyRound } from "lucide-react";

import { useAuth } from "@/components/auth-provider";
import { confirmAction } from "@/components/confirm-dialog";
import { type ThemePreference, useTheme } from "@/components/theme-provider";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PageHeader } from "@/components/ui/page-header";
import { SaveBar } from "@/components/ui/save-bar";
import { Select } from "@/components/ui/select";
import { SettingRow } from "@/components/ui/setting-row";
import { SettingsGroup, SettingsGroups } from "@/components/ui/settings-group";
import { Switch } from "@/components/ui/switch";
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
  type AuthUser,
  type SignedInSession,
  type UserPreferences,
} from "@/lib/api";
import { formatDateTime } from "@/lib/dates";
import { hasRole } from "@/lib/roles";
import { TIMEZONES } from "@/lib/schedule";
import { useScrollToHash } from "@/lib/scroll-to-hash";
import { saveShortcutRef, useUnsavedChanges } from "@/lib/unsaved-changes";
import { describeUserAgent } from "@/lib/user-agent";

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

// Its own memo: there are over 400 zones, and rendering them all again on
// every key typed elsewhere in the form made typing drag.
const TimeZoneSelect = memo(function TimeZoneSelect({
  value,
  onChange,
  disabled,
}: {
  value: string;
  onChange: (timeZone: string) => void;
  disabled: boolean;
}) {
  return (
    <Select id="profile-time-zone" value={value} onChange={(e) => onChange(e.target.value)} disabled={disabled}>
      <option value="">This browser's ({browserTimeZone})</option>
      {TIMEZONES.map((zone) => (
        <option key={zone} value={zone}>
          {zone}
        </option>
      ))}
    </Select>
  );
});

/** Links or unlinks SSO straight away: linking goes to the identity
 *  provider and back (#317), so it's never part of the form's Save. */
function SingleSignOn({ user }: { user: AuthUser }) {
  const { refresh } = useAuth();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleLink() {
    setBusy(true);
    setError(null);
    try {
      const { url } = await startSsoLink();
      window.location.assign(url);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Couldn't start linking SSO.");
      setBusy(false);
    }
  }

  async function handleUnlink() {
    const confirmed = await confirmAction({
      title: "Unlink SSO?",
      description: "You'll sign in with your password until you link it again.",
      confirmLabel: "Unlink",
    });
    if (!confirmed) return;
    setBusy(true);
    setError(null);
    try {
      await unlinkSso();
      await refresh();
      toast({ variant: "success", title: "SSO unlinked" });
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Couldn't unlink SSO.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col items-start gap-2 border-t border-border pt-5">
      <div className="flex flex-col gap-0.5">
        <span className="text-sm font-medium">Single sign-on</span>
        <p className="text-sm text-muted-foreground">
          {!user.ssoLinked
            ? "Link your SSO account to sign in with it. You'll sign in at your identity provider and come back here."
            : user.hasPassword
              ? "Linked: you can sign in with SSO."
              : "Linked. This account signs in only with SSO, so it can't be unlinked."}
        </p>
      </div>
      {user.ssoLinked ? (
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => void handleUnlink()}
          disabled={busy || !user.hasPassword}
        >
          Unlink SSO
        </Button>
      ) : (
        <Button type="button" variant="outline" size="sm" onClick={() => void handleLink()} disabled={busy}>
          Link SSO
        </Button>
      )}
      {error ? (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      ) : null}
    </div>
  );
}

function AccountForm({ user, onDiscard }: { user: AuthUser; onDiscard: () => void }) {
  const { refresh } = useAuth();
  const { preference: themeHere, setPreference: setThemeHere } = useTheme();
  const isAdmin = hasRole(user.role, "admin");
  const saved = user.preferences;
  // What's showing here: the account's theme, or this browser's while the
  // account has none.
  const savedTheme: ThemePreference = saved?.theme ?? themeHere;

  const [displayName, setDisplayName] = useState(user.displayName);
  // The password fields stay out of the page until asked for: a browser
  // that fills in saved passwords would otherwise leave unsaved changes
  // on a page nobody touched.
  const [changingPassword, setChangingPassword] = useState(false);
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [theme, setTheme] = useState<ThemePreference>(savedTheme);
  const [timeZone, setTimeZone] = useState(saved?.timeZone ?? "");
  const [timeFormat, setTimeFormat] = useState<UserPreferences["timeFormat"]>(saved?.timeFormat ?? "auto");
  const [updateNotices, setUpdateNotices] = useState(saved?.updateNotices ?? true);

  const [ssoAvailable, setSsoAvailable] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Bumped after a password change, which signs out everywhere else.
  const [signInsVersion, setSignInsVersion] = useState(0);
  const currentPasswordRef = useRef<HTMLInputElement>(null);
  const changePasswordRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    getAuthProviders()
      .then((providers) => setSsoAvailable(providers.oidc))
      .catch(() => setSsoAvailable(false));
  }, []);

  // The header's theme button saves a theme too. Follow it, unless a
  // different one is waiting to be saved here.
  const lastSavedTheme = useRef(savedTheme);
  useEffect(() => {
    const before = lastSavedTheme.current;
    lastSavedTheme.current = savedTheme;
    if (before !== savedTheme) setTheme((current) => (current === before ? savedTheme : current));
  }, [savedTheme]);

  const nameDirty = displayName !== user.displayName;
  const passwordDirty = currentPassword !== "" || newPassword !== "";
  const preferences: Partial<UserPreferences> = {
    ...(theme !== savedTheme && { theme }),
    ...(timeZone !== (saved?.timeZone ?? "") && { timeZone: timeZone || null }),
    ...(timeFormat !== (saved?.timeFormat ?? "auto") && { timeFormat }),
    ...(isAdmin && updateNotices !== (saved?.updateNotices ?? true) && { updateNotices }),
  };
  const preferencesDirty = Object.keys(preferences).length > 0;
  const dirty = nameDirty || passwordDirty || preferencesDirty;
  useUnsavedChanges(dirty);

  function openPassword() {
    setChangingPassword(true);
    setTimeout(() => currentPasswordRef.current?.focus(), 0);
  }

  function closePassword() {
    setChangingPassword(false);
    setCurrentPassword("");
    setNewPassword("");
    setError(null);
    setTimeout(() => changePasswordRef.current?.focus(), 0);
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    if (!displayName.trim()) {
      setError("Enter a display name.");
      return;
    }
    if (passwordDirty && !(currentPassword && newPassword)) {
      setError("Enter both your current password and a new password to change it.");
      return;
    }
    setSaving(true);
    try {
      // One request, so either all of it is saved or none of it is.
      await updateCurrentUser({
        ...(nameDirty && { displayName }),
        ...(passwordDirty && { currentPassword, newPassword }),
        ...(preferencesDirty && { preferences }),
      });
      if (preferences.theme) setThemeHere(preferences.theme);
      await refresh();
      if (passwordDirty) setSignInsVersion((version) => version + 1);
      setChangingPassword(false);
      setCurrentPassword("");
      setNewPassword("");
      toast({
        variant: "success",
        title: "Your account is saved",
        ...(passwordDirty && { description: "Your password is changed, and you're signed out everywhere else." }),
      });
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Something went wrong. Please try again.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <form ref={saveShortcutRef} className="flex flex-col gap-4" onSubmit={handleSubmit} noValidate>
      <SettingsGroups>
        <SettingsGroup id="profile" title="Profile" description="Who you are in LatestArr.">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="profile-display-name">Display name</Label>
            <Input
              id="profile-display-name"
              required
              autoComplete="name"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              disabled={saving}
            />
          </div>
          <div className="flex flex-col gap-1">
            <p className="text-sm font-medium">Email</p>
            <p className="break-words text-sm text-muted-foreground">{user.email}</p>
          </div>
        </SettingsGroup>

        <SettingsGroup id="password" title="Password" description="How you sign in.">
          {user.hasPassword === false ? (
            <p className="text-sm text-muted-foreground">This account has no password. It signs in with SSO.</p>
          ) : changingPassword ? (
            <div className="flex flex-col gap-4">
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="profile-current-password">Current password</Label>
                <Input
                  ref={currentPasswordRef}
                  id="profile-current-password"
                  type="password"
                  autoComplete="current-password"
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  disabled={saving}
                />
              </div>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="profile-new-password">New password</Label>
                <Input
                  id="profile-new-password"
                  type="password"
                  autoComplete="new-password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  disabled={saving}
                  aria-describedby="profile-new-password-hint"
                />
                <p id="profile-new-password-hint" className="text-xs text-muted-foreground">
                  A new password signs you out everywhere else.
                </p>
              </div>
              <Button type="button" variant="ghost" size="sm" className="self-start" onClick={closePassword} disabled={saving}>
                Keep my current password
              </Button>
            </div>
          ) : (
            <Button
              ref={changePasswordRef}
              type="button"
              variant="outline"
              size="sm"
              className="self-start"
              onClick={openPassword}
              disabled={saving}
            >
              <KeyRound />
              Change password
            </Button>
          )}
          {ssoAvailable ? <SingleSignOn user={user} /> : null}
        </SettingsGroup>

        <SettingsGroup id="display" title="Display" description="How LatestArr looks to you. Newsletters aren't affected.">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="profile-theme">Theme</Label>
            <Select
              id="profile-theme"
              className="w-full sm:w-64"
              value={theme}
              onChange={(e) => setTheme(e.target.value as ThemePreference)}
              disabled={saving}
            >
              {THEME_CHOICES.map((choice) => (
                <option key={choice.value} value={choice.value}>
                  {choice.label}
                </option>
              ))}
            </Select>
          </div>
          <div className="flex flex-col gap-3">
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="profile-time-zone">Time zone</Label>
                <TimeZoneSelect value={timeZone} onChange={setTimeZone} disabled={saving} />
              </div>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="profile-time-format">Clock</Label>
                <Select
                  id="profile-time-format"
                  value={timeFormat}
                  onChange={(e) => setTimeFormat(e.target.value as UserPreferences["timeFormat"])}
                  disabled={saving}
                  aria-describedby="profile-date-sample"
                >
                  <option value="auto">This browser's usual</option>
                  <option value="12h">12-hour</option>
                  <option value="24h">24-hour</option>
                </Select>
              </div>
            </div>
            <p id="profile-date-sample" className="text-xs text-muted-foreground">
              Dates and times will look like {sampleDate(timeZone, timeFormat)}. Newsletters keep their own time zone for sending.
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
                  disabled={saving}
                />
              }
            />
          ) : null}
        </SettingsGroup>

        <SettingsGroup id="sign-ins" title="Sign-ins" description="Every browser and device signed in as you.">
          <SignIns key={signInsVersion} />
        </SettingsGroup>
      </SettingsGroups>

      <SaveBar dirty={dirty} saving={saving} errors={error ? [error] : []} onDiscard={onDiscard} />
    </form>
  );
}

// Everything here is only yours (#496), whatever your role; settings for
// the whole install are on Settings. Opened from your name in the header,
// or from the foot of the phone menu.
export function AccountPage() {
  const { user } = useAuth();
  // Bumped by Discard, so the form starts again from what's saved.
  const [formVersion, setFormVersion] = useState(0);
  useScrollToHash(user !== null);

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Your account" description="Only yours. These follow you to any browser you sign in on." />
      {user ? (
        <AccountForm key={formVersion} user={user} onDiscard={() => setFormVersion((version) => version + 1)} />
      ) : null}
    </div>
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
        <ul className="flex max-h-96 flex-col divide-y divide-border overflow-y-auto rounded-md border" aria-label="Where you're signed in">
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
