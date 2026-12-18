import { createContext, useContext, useEffect, useMemo, useState } from "react";
import type { ReactNode } from "react";

export type Theme = "dark" | "light";
/** What the person chose: a theme, or whatever their device uses (#496). */
export type ThemePreference = Theme | "system";

const STORAGE_KEY = "latestarr-theme";
const SYSTEM_DARK = "(prefers-color-scheme: dark)";

interface ThemeContextValue {
  /** The theme showing now. */
  theme: Theme;
  /** What was chosen, which may be "system". */
  preference: ThemePreference;
  setPreference: (preference: ThemePreference) => void;
  setTheme: (theme: Theme) => void;
  toggleTheme: () => void;
}

const ThemeContext = createContext<ThemeContextValue | undefined>(undefined);

function readStoredPreference(): ThemePreference {
  if (typeof window === "undefined") return "dark";
  const stored = window.localStorage.getItem(STORAGE_KEY);
  return stored === "light" || stored === "system" ? stored : "dark";
}

function systemIsDark(): boolean {
  // jsdom and very old browsers have no matchMedia: dark, as ever.
  return typeof window === "undefined" || typeof window.matchMedia !== "function"
    ? true
    : window.matchMedia(SYSTEM_DARK).matches;
}

/**
 * Dark-mode-first: the app defaults to dark regardless of OS preference
 * (matching Sonarr/Radarr/Tautulli/Overseerr conventions), and switches
 * only when the person picks light, or picks "Match my device" in Edit
 * profile. index.html sets class="dark" on <html> before React loads to
 * avoid a flash of the wrong theme; this provider keeps that in sync with
 * the stored choice. The choice is also saved to the account once signed
 * in (ThemeSync), so it follows the person to other browsers.
 */
export function ThemeProvider({ children }: { children: ReactNode }) {
  const [preference, setPreference] = useState<ThemePreference>(() => readStoredPreference());
  const [systemDark, setSystemDark] = useState(systemIsDark);

  useEffect(() => {
    if (preference !== "system" || typeof window.matchMedia !== "function") return;
    const query = window.matchMedia(SYSTEM_DARK);
    const sync = () => setSystemDark(query.matches);
    sync();
    query.addEventListener("change", sync);
    return () => query.removeEventListener("change", sync);
  }, [preference]);

  const theme: Theme = preference === "system" ? (systemDark ? "dark" : "light") : preference;

  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle("dark", theme === "dark");
    root.classList.toggle("light", theme === "light");
  }, [theme]);

  useEffect(() => {
    window.localStorage.setItem(STORAGE_KEY, preference);
  }, [preference]);

  const value = useMemo<ThemeContextValue>(
    () => ({
      theme,
      preference,
      setPreference,
      setTheme: setPreference,
      toggleTheme: () => setPreference(theme === "dark" ? "light" : "dark"),
    }),
    [theme, preference],
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme() {
  const context = useContext(ThemeContext);
  if (!context) {
    throw new Error("useTheme must be used within a ThemeProvider");
  }
  return context;
}
