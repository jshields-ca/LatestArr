import { encrypt } from "@latestarr/crypto";
import { type Db, newsletters, smtpProfiles } from "@latestarr/db";
import { eq } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { loadSystemMail, saveSystemMail } from "../../auth/password-reset.js";
import { smtpCredentialsFor } from "../../mailer/credentials.js";
import { fromHeader, sendEmail, verifySmtpConnection } from "../../mailer/send.js";
import { getEncryptionKey } from "../../secrets.js";
import { changedFields } from "../log-fields.js";
import { requireAuth } from "../require-auth.js";
import { parseBody } from "../validate.js";

type SelectedSmtpProfile = typeof smtpProfiles.$inferSelect;

function sanitize(row: SelectedSmtpProfile) {
  const { authUserEncrypted: _u, authPassEncrypted: _p, ...safe } = row;
  return { ...safe, hasAuth: Boolean(row.authUserEncrypted) };
}


const createSmtpProfileSchema = z.object({
  name: z.string().trim().min(1, "name is required"),
  host: z.string().trim().min(1, "host is required"),
  port: z.number().int().min(1).max(65535),
  secure: z.boolean().optional(),
  username: z.string().min(1).optional(),
  password: z.string().min(1).optional(),
  defaultFromName: z.string().trim().min(1, "defaultFromName is required"),
  defaultFromEmail: z.email("defaultFromEmail must be a valid email"),
  allowAnyFrom: z.boolean().optional(),
});

const updateSmtpProfileSchema = z.object({
  name: z.string().trim().min(1).optional(),
  host: z.string().trim().min(1).optional(),
  port: z.number().int().min(1).max(65535).optional(),
  secure: z.boolean().optional(),
  username: z.string().min(1).optional(),
  password: z.string().min(1).optional(),
  defaultFromName: z.string().trim().min(1).optional(),
  defaultFromEmail: z.email().optional(),
  allowAnyFrom: z.boolean().optional(),
});

const sendTestSchema = z.object({
  to: z.email("to is required"),
});

interface IdParams {
  id: string;
}

export function registerSmtpProfileRoutes(app: FastifyInstance, db: Db): void {
  void app.register(async (scope) => {
    scope.addHook("preHandler", requireAuth(db, { read: "editor", write: "admin" }));

    scope.post("/smtp-profiles", async (request, reply) => {
      const body = parseBody(createSmtpProfileSchema, request.body, reply);
      if (!body) return reply;
      const { name, host, port, secure, username, password, defaultFromName, defaultFromEmail, allowAnyFrom } =
        body;

      const key = getEncryptionKey();
      const [profile] = await db
        .insert(smtpProfiles)
        .values({
          name,
          host,
          port,
          secure: secure ?? true,
          authUserEncrypted: username ? encrypt(username, key) : null,
          authPassEncrypted: password ? encrypt(password, key) : null,
          defaultFromName,
          defaultFromEmail,
          allowAnyFrom: allowAnyFrom ?? false,
        })
        .returning();

      request.log.info({ smtpProfileId: profile!.id, host, port }, `Added email server "${name}"`);
      return reply.code(201).send({ smtpProfile: sanitize(profile!) });
    });

    scope.get("/smtp-profiles", async (_request, reply) => {
      const rows = await db.select().from(smtpProfiles);
      return reply.send({ smtpProfiles: rows.map(sanitize) });
    });

    scope.get<{ Params: IdParams }>("/smtp-profiles/:id", async (request, reply) => {
      const [profile] = await db
        .select()
        .from(smtpProfiles)
        .where(eq(smtpProfiles.id, request.params.id));
      if (!profile) {
        return reply.code(404).send({ error: "Not found" });
      }
      return reply.send({ smtpProfile: sanitize(profile) });
    });

    scope.patch<{ Params: IdParams }>("/smtp-profiles/:id", async (request, reply) => {
      const body = parseBody(updateSmtpProfileSchema, request.body, reply);
      if (!body) return reply;
      const { name, host, port, secure, username, password, defaultFromName, defaultFromEmail, allowAnyFrom } =
        body;
      const key = getEncryptionKey();

      const [profile] = await db
        .update(smtpProfiles)
        .set({
          ...(name !== undefined && { name }),
          ...(host !== undefined && { host }),
          ...(port !== undefined && { port }),
          ...(secure !== undefined && { secure }),
          ...(username !== undefined && { authUserEncrypted: encrypt(username, key) }),
          ...(password !== undefined && { authPassEncrypted: encrypt(password, key) }),
          ...(defaultFromName !== undefined && { defaultFromName }),
          ...(defaultFromEmail !== undefined && { defaultFromEmail }),
          ...(allowAnyFrom !== undefined && { allowAnyFrom }),
        })
        .where(eq(smtpProfiles.id, request.params.id))
        .returning();

      if (!profile) {
        return reply.code(404).send({ error: "Not found" });
      }
      request.log.info(
        { smtpProfileId: profile.id, fields: changedFields(body) },
        `Updated email server "${profile.name}"`,
      );
      return reply.send({ smtpProfile: sanitize(profile) });
    });

    scope.delete<{ Params: IdParams }>("/smtp-profiles/:id", async (request, reply) => {
      // Newsletters sending through it are left with no email server, not
      // left blocking the delete: their foreign key has no delete rule, so
      // deleting one in use used to fail with a 500. They can't send until
      // one is chosen (the web app says so before confirming), and a
      // scheduled send that fails for it raises the usual alert.
      const { deleted, unset } = db.transaction((tx) => {
        const unset = tx
          .update(newsletters)
          .set({ smtpProfileId: null, updatedAt: new Date() })
          .where(eq(newsletters.smtpProfileId, request.params.id))
          .returning({ name: newsletters.name })
          .all();
        const [deleted] = tx.delete(smtpProfiles).where(eq(smtpProfiles.id, request.params.id)).returning().all();
        return { deleted, unset };
      });
      if (deleted) {
        request.log.info(
          { smtpProfileId: deleted.id, newslettersLeftWithout: unset.map((n) => n.name) },
          `Deleted email server "${deleted.name}"${unset.length > 0 ? `; ${unset.length} newsletter(s) now have no email server` : ""}`,
        );
        if (loadSystemMail(db).smtpProfileId === deleted.id) {
          saveSystemMail(db, { smtpProfileId: null });
          request.log.warn(`System email is off: its email server "${deleted.name}" was deleted`);
        }
      }
      return reply.code(204).send();
    });

    scope.post<{ Params: IdParams }>("/smtp-profiles/:id/test", async (request, reply) => {
      const [profile] = await db
        .select()
        .from(smtpProfiles)
        .where(eq(smtpProfiles.id, request.params.id));
      if (!profile) {
        return reply.code(404).send({ error: "Not found" });
      }

      try {
        await verifySmtpConnection(smtpCredentialsFor(profile));
        request.log.info({ smtpProfileId: profile.id }, `Connection test passed for email server "${profile.name}"`);
        return reply.send({ ok: true });
      } catch (err) {
        const message = err instanceof Error ? err.message : "Unknown error";
        request.log.warn(
          { err, smtpProfileId: profile.id },
          `Connection test failed for email server "${profile.name}": ${message}`,
        );
        return reply.send({ ok: false, message });
      }
    });

    scope.post<{ Params: IdParams }>(
      "/smtp-profiles/:id/send-test",
      async (request, reply) => {
        const body = parseBody(sendTestSchema, request.body, reply);
        if (!body) return reply;
        const { to } = body;

        const [profile] = await db
          .select()
          .from(smtpProfiles)
          .where(eq(smtpProfiles.id, request.params.id));
        if (!profile) {
          return reply.code(404).send({ error: "Not found" });
        }

        try {
          const result = await sendEmail(smtpCredentialsFor(profile), {
            from: fromHeader(profile.defaultFromName, profile.defaultFromEmail),
            to,
            subject: "LatestArr test email",
            html: "<p>This is a test email from LatestArr.</p>",
            text: "This is a test email from LatestArr.",
          });
          request.log.info(
            { smtpProfileId: profile.id, messageId: result.messageId },
            `Sent a test email to ${to} using email server "${profile.name}"`,
          );
          return reply.send({ ok: true, messageId: result.messageId });
        } catch (err) {
          const message = err instanceof Error ? err.message : "Unknown error";
          request.log.warn(
            { err, smtpProfileId: profile.id },
            `Couldn't send a test email to ${to} using email server "${profile.name}": ${message}`,
          );
          return reply.send({ ok: false, message });
        }
      },
    );
  });
}
