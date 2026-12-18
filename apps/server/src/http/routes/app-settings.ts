import type { Db } from "@latestarr/db";
import type { FastifyInstance } from "fastify";
import {
  appSettingLocks,
  appSettingsSchema,
  loadAppSettings,
  loadStoredAppSettings,
  pruneSendHistory,
  saveAppSettings,
  type AppSettings,
} from "../../app-settings.js";
import { recordAuditEvent } from "../../audit.js";
import type { UpdateChecker } from "../../update-check.js";
import { requireAuth } from "../require-auth.js";
import { parseBody } from "../validate.js";

// Only the settings named in appSettingsSchema, one strict schema each;
// never a general key/value write (#496).
const updateSchema = appSettingsSchema.partial();

const LABELS: Record<keyof AppSettings, string> = {
  updateCheck: "update check",
  sessionDays: "sign-in length",
  sendHistoryDays: "send history",
};

function describe(key: keyof AppSettings, value: AppSettings[keyof AppSettings]): string {
  if (key === "updateCheck") return value ? "on" : "off";
  if (key === "sendHistoryDays") return value === null ? "kept forever" : `${value} days`;
  return `${value} days`;
}

// App-wide settings, for admins only (#496).
export function registerAppSettingsRoutes(app: FastifyInstance, db: Db, updates: UpdateChecker): void {
  void app.register(async (scope) => {
    scope.addHook("preHandler", requireAuth(db, { read: "admin", write: "admin" }));

    function view() {
      return { settings: loadAppSettings(db), locked: appSettingLocks() };
    }

    scope.get("/settings/app", async (_request, reply) => reply.send(view()));

    scope.patch("/settings/app", async (request, reply) => {
      const body = parseBody(updateSchema, request.body, reply);
      if (!body) return reply;
      const locks = appSettingLocks();
      for (const key of Object.keys(body) as (keyof AppSettings)[]) {
        if (locks[key]) {
          return reply.code(400).send({ error: `This is set by ${locks[key]} in LatestArr's environment, so it can't be changed here.` });
        }
      }

      const before = loadStoredAppSettings(db);
      const after: AppSettings = { ...before, ...body };
      const changed = (Object.keys(body) as (keyof AppSettings)[]).filter((key) => before[key] !== after[key]);
      if (changed.length === 0) return reply.send(view());
      saveAppSettings(db, after);

      if (changed.includes("updateCheck")) updates.setEnabled(after.updateCheck);
      if (changed.includes("sendHistoryDays")) pruneSendHistory(db, new Date(), request.log);

      // Kept in the audit log as well as the server log, so it shows on the
      // Logs page with who made it, even after a restart.
      const summary = changed.map((key) => `${LABELS[key]} ${describe(key, after[key])}`).join(", ");
      const who = request.sessionUser?.email ?? "an admin";
      const detail = Object.fromEntries(changed.map((key) => [key, { from: before[key], to: after[key] }]));
      recordAuditEvent(db, `${who} changed app settings: ${summary}`, { user: who, changes: detail }, 30);
      request.log.info({ changes: detail }, `Changed app settings: ${summary}`);
      return reply.send(view());
    });
  });
}
