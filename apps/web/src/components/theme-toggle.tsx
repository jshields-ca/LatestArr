import { useEffect } from "react";
import { Moon, Sun } from "lucide-react";

import { useOptionalAuth } from "@/components/auth-provider";
import { Button } from "@/components/ui/button";
import { type ThemePreference, useTheme } from "@/components/theme-provider";
import { updateCurrentUser } from "@/lib/api";

/**
 * Saves a theme choice to the signed-in account (#496), so it follows the
 * person to other browsers. The theme changes at once either way; if the
 * save fails it still holds in this browser.
 */
export function useSaveTheme() {
  const { setPreference } = useTheme();
  const auth = useOptionalAuth();
  return (preference: ThemePreference) => {
    setPreference(preference);
    if (!auth?.user) return;
    void updateCurrentUser({ preferences: { theme: preference } })
      .then(() => auth.refresh())
      .catch(() => undefined);
  };
}

/**
 * Takes the account's theme when someone signs in, or a change made in
 * another browser when the account is read again. Until the account has
 * one, each browser keeps its own.
 */
export function ThemeSync() {
  const saved = useOptionalAuth()?.user?.preferences?.theme ?? null;
  const { setPreference } = useTheme();
  useEffect(() => {
    if (saved) setPreference(saved);
  }, [saved, setPreference]);
  return null;
}

export function ThemeToggle() {
  const { theme } = useTheme();
  const saveTheme = useSaveTheme();
  const isDark = theme === "dark";

  return (
    <Button
      variant="ghost"
      size="icon"
      onClick={() => saveTheme(isDark ? "light" : "dark")}
      aria-label={isDark ? "Switch to light theme" : "Switch to dark theme"}
      title={isDark ? "Switch to light theme" : "Switch to dark theme"}
      aria-pressed={isDark}
    >
      {isDark ? <Sun /> : <Moon />}
    </Button>
  );
}
