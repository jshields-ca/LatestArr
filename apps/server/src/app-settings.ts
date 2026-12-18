import { type Db, sendRuns, settings } from "@latestarr/db";
import { and, desc, eq, isNotNull, lt, notInArray } from "drizzle-orm";
import { z } from "zod";
import type { Logger } from "./logger.js";
import { updateCheckEnabled } from "./update-check.js";

// Settings that apply to the whole install, changed by admins on the App
// settings page (#496). Each has its own strict schema, and they're kept
// under one key of their own in the settings table: that table also holds
// the app's version, backup status and migration markers, which no request
// may write. None of these can turn off a protection (rate limits, the
// same-origin check, signing in).

const APP_SETTINGS_KEY = "appSettings";

export const SESSION_DAYS = { min: 1, max: 365 } as const;
export const SEND_HISTORY_DAYS = { min: 30, max: 3650 } as const;

export const appSettingsSchema = z
  .object({
    /** Ask GitHub once a day whether a newer release is out (#495). */
    updateCheck: z.boolean(),
    /** How long a sign-in lasts before signing in again. */
    sessionDays: z
      .number()
      .int(`Sign-ins last a whole number of days, ${SESSION_DAYS.min} to ${SESSION_DAYS.max}.`)
      .min(SESSION_DAYS.min, `Sign-ins last ${SESSION_DAYS.min} to ${SESSION_DAYS.max} days.`)
      .max(SESSION_DAYS.max, `Sign-ins last ${SESSION_DAYS.min} to ${SESSION_DAYS.max} days.`),
    /** How long send results are kept, or null to keep them all. */
    sendHistoryDays: z
      .number()
      .int(`Keep send history a whole number of days, ${SEND_HISTORY_DAYS.min} to ${SEND_HISTORY_DAYS.max}.`)
      .min(SEND_HISTORY_DAYS.min, `Keep send history ${SEND_HISTORY_DAYS.min} to ${SEND_HISTORY_DAYS.max} days, or forever.`)
      .max(SEND_HISTORY_DAYS.max, `Keep send history ${SEND_HISTORY_DAYS.min} to ${SEND_HISTORY_DAYS.max} days, or forever.`)
      .nullable(),
  })
  .strict();

export type AppSettings = z.infer<typeof appSettingsSchema>;

export const DEFAULT_APP_SETTINGS: AppSettings = {
  updateCheck: true,
  sessionDays: 30,
  sendHistoryDays: null,
};

/** The environment variable that decides a setting, when one is set. It wins. */
export type AppSettingLocks = Partial<Record<keyof AppSettings, string>>;

export function appSettingLocks(env: NodeJS.ProcessEnv = process.env): AppSettingLocks {
  return env.LATESTARR_UPDATE_CHECK?.trim() ? { updateCheck: "LATESTARR_UPDATE_CHECK" } : {};
}

/** What's saved, over the defaults. A value that no longer fits is ignored. */
export function loadStoredAppSettings(db: Db): AppSettings {
  const row = db.select().from(settings).where(eq(settings.key, APP_SETTINGS_KEY)).get();
  const stored = appSettingsSchema.partial().safeParse(row?.value ?? {});
  return { ...DEFAULT_APP_SETTINGS, ...(stored.success ? stored.data : {}) };
}

/** The settings in effect: saved ones, with any set by the environment on top. */
export function loadAppSettings(db: Db, env: NodeJS.ProcessEnv = process.env): AppSettings {
  const stored = loadStoredAppSettings(db);
  const locks = appSettingLocks(env);
  return { ...stored, ...(locks.updateCheck && { updateCheck: updateCheckEnabled(env) }) };
}

export function saveAppSettings(db: Db, value: AppSettings): void {
  db.insert(settings)
    .values({ key: APP_SETTINGS_KEY, value })
    .onConflictDoUpdate({ target: settings.key, set: { value } })
    .run();
}

/**
 * Deletes finished sends older than the send history setting, with their
 * per-person results and kept images (by cascade). Each newsletter's
 * latest send is always kept, since "Send to the rest" finishes it and the
 * newsletter's row shows how it went. Nothing is deleted when history is
 * kept forever. Returns how many were deleted.
 */
export function pruneSendHistory(db: Db, now: Date = new Date(), log?: Logger): number {
  const { sendHistoryDays } = loadStoredAppSettings(db);
  if (sendHistoryDays === null) return 0;
  const cutoff = new Date(now.getTime() - sendHistoryDays * 24 * 60 * 60 * 1000);
  // Each newsletter's latest send, by when it started.
  const latest = new Map<string, string>();
  for (const run of db
    .select({ id: sendRuns.id, newsletterId: sendRuns.newsletterId })
    .from(sendRuns)
    .orderBy(desc(sendRuns.startedAt))
    .all()) {
    if (!latest.has(run.newsletterId)) latest.set(run.newsletterId, run.id);
  }
  const keep = [...latest.values()];
  const deleted = db
    .delete(sendRuns)
    .where(
      and(
        isNotNull(sendRuns.finishedAt),
        lt(sendRuns.finishedAt, cutoff),
        keep.length > 0 ? notInArray(sendRuns.id, keep) : undefined,
      ),
    )
    .returning({ id: sendRuns.id })
    .all();
  if (deleted.length > 0) {
    log?.info(
      { deleted: deleted.length, sendHistoryDays },
      `Deleted ${deleted.length} send${deleted.length === 1 ? "" : "s"} older than ${sendHistoryDays} days from send history`,
    );
  }
  return deleted.length;
}
