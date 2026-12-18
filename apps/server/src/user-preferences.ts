// Settings that are only one person's (#496), kept with their account so
// they follow them from browser to browser. Each has a strict shape: the
// stored JSON is never trusted as it is, and an old or broken value falls
// back to the default.

import { z } from "zod";

/** Whether `zone` is a time zone this server's Intl knows, like "America/Winnipeg". */
export function isTimeZone(zone: string): boolean {
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: zone });
    return true;
  } catch {
    return false;
  }
}

export const userPreferencesSchema = z
  .object({
    // null: not chosen yet, so each browser keeps its own.
    theme: z.enum(["dark", "light", "system"]).nullable(),
    // null: the browser's own time zone.
    timeZone: z
      .string()
      .max(64)
      .refine(isTimeZone, "Choose a time zone from the list")
      .nullable(),
    timeFormat: z.enum(["auto", "12h", "24h"]),
    // For admins: the update notice in the sidebar and on the dashboard.
    // A security release shows either way.
    updateNotices: z.boolean(),
    // The release whose notice this person hid, until a newer one is out.
    dismissedUpdate: z
      .string()
      .max(32)
      .regex(/^[0-9A-Za-z.+-]+$/, "Not a version number")
      .nullable(),
  })
  .strict();

export type UserPreferences = z.infer<typeof userPreferencesSchema>;

export const DEFAULT_USER_PREFERENCES: UserPreferences = {
  theme: null,
  timeZone: null,
  timeFormat: "auto",
  updateNotices: true,
  dismissedUpdate: null,
};

/** What PATCH /auth/me accepts: any of the preferences, each checked. */
export const userPreferencesPatchSchema = userPreferencesSchema.partial();

/**
 * The stored preferences over the defaults. Each one is checked on its
 * own, so one bad value (say a time zone a newer Node dropped) doesn't
 * reset the rest.
 */
export function readUserPreferences(stored: unknown): UserPreferences {
  const result: UserPreferences = { ...DEFAULT_USER_PREFERENCES };
  if (!stored || typeof stored !== "object" || Array.isArray(stored)) return result;
  const shape = userPreferencesSchema.shape;
  for (const key of Object.keys(shape) as (keyof UserPreferences)[]) {
    if (!(key in stored)) continue;
    const parsed = shape[key].safeParse((stored as Record<string, unknown>)[key]);
    if (parsed.success) (result as Record<string, unknown>)[key] = parsed.data;
  }
  return result;
}
