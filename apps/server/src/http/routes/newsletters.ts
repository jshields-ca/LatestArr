import { getAdapter, MEDIA_KINDS } from "@latestarr/adapter-core";
import {
  type Db,
  newsletterRecipientGroups,
  newsletterSources,
  newsletters,
  recipientGroupMembers,
  recipientGroups,
  recipients,
  sendRunRecipientResults,
  sendRuns,
  smtpProfiles,
  sourceConnections,
} from "@latestarr/db";
import { and, desc, eq, isNull, sql } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { designSettingsSchema } from "../../render/design.js";
import { withoutPlaceholder } from "../../mailer/unsubscribe.js";
import {
  describeSendFailure,
  NewsletterMisconfiguredError,
  NewsletterNotFoundError,
  previewNewsletter,
  runNewsletter,
  SendAlreadyRunningError,
  sendTestNewsletter,
} from "../../pipeline/run-newsletter.js";
import {
  planSendToTheRest,
  SendRunNotFoundError,
  sendToTheRest,
  SendToRestUnavailableError,
} from "../../pipeline/send-to-the-rest.js";
import type { SchedulerHandle } from "../../scheduler/engine.js";
import { nextScheduledRunAfter, refreshScheduler } from "../../scheduler/engine.js";
import { isUniqueConstraintError } from "../db-errors.js";
import { changedFields } from "../log-fields.js";
import { hasRole, type Role } from "../../auth/roles.js";
import { requireAuth } from "../require-auth.js";
import { MAX_SUBJECT_LENGTH, SUBJECT_VARIABLES, unknownSubjectVariables } from "../../render/subject.js";
import { parseBody } from "../validate.js";
import { sanitize as withoutCredentials } from "./sources.js";

type NewsletterRow = typeof newsletters.$inferSelect;

// What a newsletter's row on the Newsletters page shows at a glance (#512):
// when it sends next, how its last send went, and enough to say when it
// can't send (no sources, nobody to send to). Counted in a few grouped
// queries, not one per newsletter, except the last send's.
async function newsletterSummaries(db: Db, rows: NewsletterRow[]) {
  const sourceCounts = new Map(
    (
      await db
        .select({ newsletterId: newsletterSources.newsletterId, count: sql<number>`count(*)` })
        .from(newsletterSources)
        .groupBy(newsletterSources.newsletterId)
    ).map((row) => [row.newsletterId, Number(row.count)]),
  );
  // People a send would actually go to: active and not unsubscribed, each
  // counted once however many of the newsletter's groups they're in.
  const recipientCounts = new Map(
    (
      await db
        .select({
          newsletterId: newsletterRecipientGroups.newsletterId,
          count: sql<number>`count(distinct ${recipients.id})`,
        })
        .from(newsletterRecipientGroups)
        .innerJoin(recipientGroupMembers, eq(recipientGroupMembers.groupId, newsletterRecipientGroups.groupId))
        .innerJoin(recipients, eq(recipients.id, recipientGroupMembers.recipientId))
        .where(and(eq(recipients.isActive, true), isNull(recipients.unsubscribedAt)))
        .groupBy(newsletterRecipientGroups.newsletterId)
    ).map((row) => [row.newsletterId, Number(row.count)]),
  );
  const now = new Date();

  return Promise.all(
    rows.map(async (newsletter) => {
      const [lastRun] = await db
        .select({
          id: sendRuns.id,
          status: sendRuns.status,
          startedAt: sendRuns.startedAt,
          finishedAt: sendRuns.finishedAt,
          itemCountIncluded: sendRuns.itemCountIncluded,
          recipientCount: sendRuns.recipientCount,
        })
        .from(sendRuns)
        .where(eq(sendRuns.newsletterId, newsletter.id))
        .orderBy(desc(sendRuns.startedAt))
        .limit(1);
      let nextSendAt: Date | null = null;
      if (newsletter.isEnabled) {
        try {
          nextSendAt = nextScheduledRunAfter(newsletter.scheduleCron, newsletter.timezone, now);
        } catch {
          // A schedule croner can't read has no next send to show.
        }
      }
      return {
        ...newsletter,
        summary: {
          sourceCount: sourceCounts.get(newsletter.id) ?? 0,
          recipientCount: recipientCounts.get(newsletter.id) ?? 0,
          nextSendAt,
          lastRun: lastRun ?? null,
        },
      };
    }),
  );
}

const domainOf = (email: string) => email.slice(email.lastIndexOf("@") + 1).toLowerCase();

// A newsletter's own From address (#491), checked only when it changes, so
// an address already saved keeps sending (the web app warns about it) and
// saving other fields never trips over it. Clearing it, back to the email
// server's own, is always allowed. Returns why it's refused, or null.
async function fromAddressProblem(
  db: Db,
  role: Role | undefined,
  fromEmail: string | undefined,
  previous: string | undefined,
  smtpProfileId: string | null | undefined,
): Promise<{ status: 400 | 403; error: string } | null> {
  if (!fromEmail || fromEmail.toLowerCase() === previous?.toLowerCase()) return null;
  // Any address on every recipient's screen is a way to pose as someone
  // else, so it's for admins, like the email servers themselves.
  if (!role || !hasRole(role, "admin")) {
    return { status: 403, error: "Only admins can change a newsletter's From address." };
  }
  if (!smtpProfileId) {
    return { status: 400, error: "Choose an email server before setting a From address." };
  }
  const [profile] = await db.select().from(smtpProfiles).where(eq(smtpProfiles.id, smtpProfileId));
  if (!profile) return { status: 400, error: "That email server no longer exists." };
  const domain = domainOf(profile.defaultFromEmail);
  if (!profile.allowAnyFrom && domainOf(fromEmail) !== domain) {
    return {
      status: 400,
      error: `Use an address at ${domain}, the domain of "${profile.name}". To send from another domain, turn on "Allow any From address" for that email server under Email servers.`,
    };
  }
  return null;
}

const senderIdentitySchema = z.object({
  fromName: z.string().trim().min(1).optional(),
  fromEmail: z.email().optional(),
  replyTo: z.email().optional(),
});

const previewSchema = z.object({
  design: designSettingsSchema.optional(),
});

const sendTestSchema = z.object({
  to: z.email("A valid email address is required"),
});

// {variables} are filled in on each send (#267); a typo is refused here
// rather than reaching an inbox as "{dat}".
const subjectSchema = z
  .string()
  .max(MAX_SUBJECT_LENGTH, `Keep the subject under ${MAX_SUBJECT_LENGTH} characters`)
  .superRefine((value, ctx) => {
    const unknown = unknownSubjectVariables(value);
    if (unknown.length > 0) {
      ctx.addIssue({
        code: "custom",
        message: `${unknown.map((name) => `{${name}}`).join(", ")} ${unknown.length === 1 ? "isn't a variable" : "aren't variables"}. Use ${SUBJECT_VARIABLES.map((name) => `{${name}}`).join(", ")}.`,
      });
    }
  });

// Shown as is in the web app, so it says what to do (#295).
const LOOKBACK_MESSAGE = "Lookback must be a whole number of days, 1 or more.";

const createNewsletterSchema = z.object({
  name: z.string().trim().min(1, "name and scheduleCron are required"),
  scheduleCron: z.string().trim().min(1, "name and scheduleCron are required"),
  timezone: z.string().trim().min(1).optional(),
  subjectTemplate: subjectSchema.optional(),
  lookbackDays: z.number(LOOKBACK_MESSAGE).int(LOOKBACK_MESSAGE).min(1, LOOKBACK_MESSAGE).optional(),
  skipWhenEmpty: z.boolean().optional(),
  smtpProfileId: z.string().min(1).optional(),
  templateId: z.string().min(1).optional(),
  senderIdentity: senderIdentitySchema.optional(),
});

const updateNewsletterSchema = z.object({
  name: z.string().trim().min(1).optional(),
  scheduleCron: z.string().trim().min(1).optional(),
  timezone: z.string().trim().min(1).optional(),
  subjectTemplate: subjectSchema.optional(),
  lookbackDays: z.number(LOOKBACK_MESSAGE).int(LOOKBACK_MESSAGE).min(1, LOOKBACK_MESSAGE).optional(),
  skipWhenEmpty: z.boolean().optional(),
  showOnceAcrossServers: z.boolean().optional(),
  isEnabled: z.boolean().optional(),
  smtpProfileId: z.string().min(1).nullable().optional(),
  templateId: z.string().min(1).nullable().optional(),
  senderIdentity: senderIdentitySchema.optional(),
});

// The kinds of content a newsletter takes from a source. Leaving it out (or
// null) means the source's defaults.
const mediaTypeFilterSchema = z
  .array(z.enum(MEDIA_KINDS))
  .min(1, "Choose at least one kind of content, or unlink the source")
  .max(MEDIA_KINDS.length)
  .transform((kinds) => [...new Set(kinds)]);

// A source that would read every library whatever is chosen (one whose
// adapter lacks supportsLibraryChoice) can't take a library choice: it
// would look kept to when it isn't.
function refusesLibraryChoice(sourceKind: string, libraryFilter: string[] | null | undefined): boolean {
  return Boolean(libraryFilter) && !getAdapter(sourceKind)?.capabilities.supportsLibraryChoice;
}

// Kinds the source doesn't have, which a filter can't ask for.
function unsupportedKinds(sourceKind: string, kinds: string[] | undefined | null): string[] {
  if (!kinds) return [];
  const supported: readonly string[] = getAdapter(sourceKind)?.capabilities.supportsMediaKinds ?? [];
  return kinds.filter((kind) => !supported.includes(kind));
}

// The libraries a newsletter reads from a source (#483), or null for all of
// them. Ids go into the source's own URLs, so only plain ones are taken:
// every source's library ids are letters, digits, "-" and "_".
const libraryFilterSchema = z
  .array(z.string().regex(/^[A-Za-z0-9_-]{1,100}$/, "isn't a library id"))
  .min(1, "Choose at least one library, or all of them")
  .max(500)
  .transform((ids) => [...new Set(ids)]);

const addSourceSchema = z.object({
  sourceConnectionId: z.string().min(1, "sourceConnectionId is required"),
  mediaTypeFilter: mediaTypeFilterSchema.optional(),
  libraryFilter: libraryFilterSchema.nullable().optional(),
});

const updateSourceSchema = z
  .object({
    mediaTypeFilter: mediaTypeFilterSchema.nullable().optional(),
    libraryFilter: libraryFilterSchema.nullable().optional(),
  })
  .refine((body) => body.mediaTypeFilter !== undefined || body.libraryFilter !== undefined, {
    message: "Nothing to change",
  });

const addRecipientGroupSchema = z.object({
  groupId: z.string().min(1, "groupId is required"),
});

interface IdParams {
  id: string;
}

interface NewsletterSourceParams {
  id: string;
  sourceConnectionId: string;
}

interface NewsletterGroupParams {
  id: string;
  groupId: string;
}

interface SendRunParams {
  id: string;
  runId: string;
}

export function registerNewsletterRoutes(app: FastifyInstance, db: Db, scheduler?: SchedulerHandle): void {
  async function refreshSchedule(): Promise<void> {
    if (scheduler) {
      await refreshScheduler(scheduler, db);
    }
  }

  void app.register(async (scope) => {
    scope.addHook("preHandler", requireAuth(db, { read: "viewer", write: "editor" }));

    scope.post("/newsletters", async (request, reply) => {
      const body = parseBody(createNewsletterSchema, request.body, reply);
      if (!body) return reply;
      const {
        name,
        scheduleCron,
        timezone,
        subjectTemplate,
        lookbackDays,
        skipWhenEmpty,
        smtpProfileId,
        templateId,
        senderIdentity,
      } = body;

      const fromProblem = await fromAddressProblem(
        db,
        request.sessionUser?.role,
        senderIdentity?.fromEmail,
        undefined,
        smtpProfileId,
      );
      if (fromProblem) return reply.code(fromProblem.status).send({ error: fromProblem.error });

      const [newsletter] = await db
        .insert(newsletters)
        .values({
          name,
          scheduleCron,
          ...(timezone !== undefined && { timezone }),
          ...(subjectTemplate !== undefined && { subjectTemplate }),
          ...(lookbackDays !== undefined && { lookbackDays }),
          // New newsletters skip empty scheduled sends unless told otherwise.
          skipWhenEmpty: skipWhenEmpty ?? true,
          ...(smtpProfileId !== undefined && { smtpProfileId }),
          ...(templateId !== undefined && { templateId }),
          ...(senderIdentity !== undefined && { senderIdentity }),
        })
        .returning();

      request.log.info({ newsletterId: newsletter!.id }, `Created newsletter "${name}"`);
      await refreshSchedule();
      return reply.code(201).send({ newsletter });
    });

    scope.get("/newsletters", async (_request, reply) => {
      const rows = await db.select().from(newsletters);
      return reply.send({ newsletters: await newsletterSummaries(db, rows) });
    });

    scope.get<{ Params: IdParams }>("/newsletters/:id", async (request, reply) => {
      const [newsletter] = await db
        .select()
        .from(newsletters)
        .where(eq(newsletters.id, request.params.id));
      if (!newsletter) {
        return reply.code(404).send({ error: "Not found" });
      }

      const sources = await db
        .select({ source: sourceConnections, filters: newsletterSources })
        .from(newsletterSources)
        .innerJoin(sourceConnections, eq(newsletterSources.sourceConnectionId, sourceConnections.id))
        .where(eq(newsletterSources.newsletterId, newsletter.id));

      const groups = await db
        .select({ group: recipientGroups })
        .from(newsletterRecipientGroups)
        .innerJoin(recipientGroups, eq(newsletterRecipientGroups.groupId, recipientGroups.id))
        .where(eq(newsletterRecipientGroups.newsletterId, newsletter.id));

      return reply.send({
        newsletter,
        sources: sources.map((row) => ({
          ...withoutCredentials(row.source),
          mediaTypeFilter: row.filters.mediaTypeFilter,
          libraryFilter: row.filters.libraryFilter,
        })),
        recipientGroups: groups.map((row) => row.group),
      });
    });

    scope.patch<{ Params: IdParams }>("/newsletters/:id", async (request, reply) => {
      const body = parseBody(updateNewsletterSchema, request.body, reply);
      if (!body) return reply;
      const {
        name,
        scheduleCron,
        timezone,
        subjectTemplate,
        lookbackDays,
        skipWhenEmpty,
        showOnceAcrossServers,
        isEnabled,
        smtpProfileId,
        templateId,
        senderIdentity,
      } = body;

      if (senderIdentity?.fromEmail) {
        const [saved] = await db.select().from(newsletters).where(eq(newsletters.id, request.params.id));
        if (!saved) return reply.code(404).send({ error: "Not found" });
        const fromProblem = await fromAddressProblem(
          db,
          request.sessionUser?.role,
          senderIdentity.fromEmail,
          saved.senderIdentity?.fromEmail,
          smtpProfileId !== undefined ? smtpProfileId : saved.smtpProfileId,
        );
        if (fromProblem) return reply.code(fromProblem.status).send({ error: fromProblem.error });
      }

      const [newsletter] = await db
        .update(newsletters)
        .set({
          ...(name !== undefined && { name }),
          ...(scheduleCron !== undefined && { scheduleCron }),
          ...(timezone !== undefined && { timezone }),
          ...(subjectTemplate !== undefined && { subjectTemplate }),
          ...(lookbackDays !== undefined && { lookbackDays }),
          ...(skipWhenEmpty !== undefined && { skipWhenEmpty }),
          ...(showOnceAcrossServers !== undefined && { showOnceAcrossServers }),
          ...(isEnabled !== undefined && { isEnabled }),
          ...(smtpProfileId !== undefined && { smtpProfileId }),
          ...(templateId !== undefined && { templateId }),
          // Every field cleared (#489) leaves no identity, as on a new newsletter.
          ...(senderIdentity !== undefined && {
            senderIdentity: Object.keys(senderIdentity).length > 0 ? senderIdentity : null,
          }),
          updatedAt: new Date(),
        })
        .where(eq(newsletters.id, request.params.id))
        .returning();

      if (!newsletter) {
        return reply.code(404).send({ error: "Not found" });
      }
      const fields = changedFields(body);
      const message =
        fields.length === 1 && isEnabled !== undefined
          ? `${isEnabled ? "Enabled" : "Paused"} newsletter "${newsletter.name}"`
          : `Updated newsletter "${newsletter.name}"`;
      request.log.info({ newsletterId: newsletter.id, fields }, message);
      await refreshSchedule();
      return reply.send({ newsletter });
    });

    scope.delete<{ Params: IdParams }>("/newsletters/:id", async (request, reply) => {
      const [deleted] = await db.delete(newsletters).where(eq(newsletters.id, request.params.id)).returning();
      if (deleted) {
        request.log.info({ newsletterId: deleted.id }, `Deleted newsletter "${deleted.name}"`);
      }
      await refreshSchedule();
      return reply.code(204).send();
    });

    scope.post<{ Params: IdParams }>(
      "/newsletters/:id/sources",
      async (request, reply) => {
        const body = parseBody(addSourceSchema, request.body, reply);
        if (!body) return reply;
        const { sourceConnectionId, mediaTypeFilter, libraryFilter } = body;

        const [newsletter] = await db
          .select()
          .from(newsletters)
          .where(eq(newsletters.id, request.params.id));
        if (!newsletter) {
          return reply.code(404).send({ error: "Newsletter not found" });
        }

        const [source] = await db
          .select()
          .from(sourceConnections)
          .where(eq(sourceConnections.id, sourceConnectionId));
        if (!source) {
          return reply.code(404).send({ error: "Source connection not found" });
        }
        const unsupported = unsupportedKinds(source.kind, mediaTypeFilter);
        if (unsupported.length > 0) {
          return reply.code(400).send({ error: `"${source.name}" doesn't have ${unsupported.join(", ")}` });
        }
        if (refusesLibraryChoice(source.kind, libraryFilter)) {
          return reply.code(400).send({ error: `"${source.name}" can't read only some of its libraries` });
        }

        try {
          await db.insert(newsletterSources).values({
            newsletterId: newsletter.id,
            sourceConnectionId,
            mediaTypeFilter,
            libraryFilter,
          });
        } catch (err) {
          if (isUniqueConstraintError(err)) {
            return reply.code(409).send({ error: "Source is already linked to this newsletter" });
          }
          throw err;
        }

        request.log.info(
          { newsletterId: newsletter.id, sourceId: source.id },
          `Linked source "${source.name}" to newsletter "${newsletter.name}"`,
        );
        return reply.code(204).send();
      },
    );

    // What a newsletter takes from a linked source: some of its kinds, or
    // null for the source's defaults; some of its libraries, or null for all.
    scope.patch<{ Params: NewsletterSourceParams }>(
      "/newsletters/:id/sources/:sourceConnectionId",
      async (request, reply) => {
        const body = parseBody(updateSourceSchema, request.body, reply);
        if (!body) return reply;
        const { id, sourceConnectionId } = request.params;
        const [link] = await db
          .select({ newsletter: newsletters.name, source: sourceConnections.name, sourceKind: sourceConnections.kind })
          .from(newsletterSources)
          .innerJoin(newsletters, eq(newsletterSources.newsletterId, newsletters.id))
          .innerJoin(sourceConnections, eq(newsletterSources.sourceConnectionId, sourceConnections.id))
          .where(and(eq(newsletterSources.newsletterId, id), eq(newsletterSources.sourceConnectionId, sourceConnectionId)));
        if (!link) {
          return reply.code(404).send({ error: "That source isn't linked to this newsletter" });
        }
        const unsupported = unsupportedKinds(link.sourceKind, body.mediaTypeFilter);
        if (unsupported.length > 0) {
          return reply.code(400).send({ error: `"${link.source}" doesn't have ${unsupported.join(", ")}` });
        }
        if (refusesLibraryChoice(link.sourceKind, body.libraryFilter)) {
          return reply.code(400).send({ error: `"${link.source}" can't read only some of its libraries` });
        }
        await db
          .update(newsletterSources)
          .set({
            ...(body.mediaTypeFilter !== undefined && { mediaTypeFilter: body.mediaTypeFilter }),
            ...(body.libraryFilter !== undefined && { libraryFilter: body.libraryFilter }),
          })
          .where(and(eq(newsletterSources.newsletterId, id), eq(newsletterSources.sourceConnectionId, sourceConnectionId)));
        request.log.info(
          { newsletterId: id, sourceId: sourceConnectionId, mediaTypeFilter: body.mediaTypeFilter, libraryFilter: body.libraryFilter },
          `Changed what newsletter "${link.newsletter}" includes from "${link.source}"`,
        );
        return reply.code(204).send();
      },
    );

    scope.delete<{ Params: NewsletterSourceParams }>(
      "/newsletters/:id/sources/:sourceConnectionId",
      async (request, reply) => {
        const { id, sourceConnectionId } = request.params;
        const [link] = await db
          .select({ newsletter: newsletters.name, source: sourceConnections.name })
          .from(newsletterSources)
          .innerJoin(newsletters, eq(newsletterSources.newsletterId, newsletters.id))
          .innerJoin(sourceConnections, eq(newsletterSources.sourceConnectionId, sourceConnections.id))
          .where(and(eq(newsletterSources.newsletterId, id), eq(newsletterSources.sourceConnectionId, sourceConnectionId)));
        await db
          .delete(newsletterSources)
          .where(and(eq(newsletterSources.newsletterId, id), eq(newsletterSources.sourceConnectionId, sourceConnectionId)));
        if (link) {
          request.log.info(
            { newsletterId: id, sourceId: sourceConnectionId },
            `Unlinked source "${link.source}" from newsletter "${link.newsletter}"`,
          );
        }
        return reply.code(204).send();
      },
    );

    scope.post<{ Params: IdParams }>(
      "/newsletters/:id/recipient-groups",
      async (request, reply) => {
        const body = parseBody(addRecipientGroupSchema, request.body, reply);
        if (!body) return reply;
        const { groupId } = body;

        const [newsletter] = await db
          .select()
          .from(newsletters)
          .where(eq(newsletters.id, request.params.id));
        if (!newsletter) {
          return reply.code(404).send({ error: "Newsletter not found" });
        }

        const [group] = await db
          .select()
          .from(recipientGroups)
          .where(eq(recipientGroups.id, groupId));
        if (!group) {
          return reply.code(404).send({ error: "Recipient group not found" });
        }

        try {
          await db.insert(newsletterRecipientGroups).values({ newsletterId: newsletter.id, groupId });
        } catch (err) {
          if (isUniqueConstraintError(err)) {
            return reply.code(409).send({ error: "Group is already linked to this newsletter" });
          }
          throw err;
        }

        request.log.info(
          { newsletterId: newsletter.id, groupId },
          `Linked group "${group.name}" to newsletter "${newsletter.name}"`,
        );
        return reply.code(204).send();
      },
    );

    scope.delete<{ Params: NewsletterGroupParams }>(
      "/newsletters/:id/recipient-groups/:groupId",
      async (request, reply) => {
        const { id, groupId } = request.params;
        const [link] = await db
          .select({ newsletter: newsletters.name, group: recipientGroups.name })
          .from(newsletterRecipientGroups)
          .innerJoin(newsletters, eq(newsletterRecipientGroups.newsletterId, newsletters.id))
          .innerJoin(recipientGroups, eq(newsletterRecipientGroups.groupId, recipientGroups.id))
          .where(and(eq(newsletterRecipientGroups.newsletterId, id), eq(newsletterRecipientGroups.groupId, groupId)));
        await db
          .delete(newsletterRecipientGroups)
          .where(and(eq(newsletterRecipientGroups.newsletterId, id), eq(newsletterRecipientGroups.groupId, groupId)));
        if (link) {
          request.log.info(
            { newsletterId: id, groupId },
            `Unlinked group "${link.group}" from newsletter "${link.newsletter}"`,
          );
        }
        return reply.code(204).send();
      },
    );

    scope.post<{ Params: IdParams }>("/newsletters/:id/send-now", async (request, reply) => {
      try {
        const result = await runNewsletter(db, request.params.id, { trigger: "manual", log: request.log });
        return reply.send(result);
      } catch (err) {
        if (err instanceof NewsletterNotFoundError) {
          return reply.code(404).send({ error: err.message });
        }
        if (err instanceof NewsletterMisconfiguredError) {
          return reply.code(400).send({ error: err.message });
        }
        if (err instanceof SendAlreadyRunningError) {
          return reply.code(409).send({ error: err.message });
        }
        // A genuine pipeline failure (source fetch, template render, SMTP,
        // ...) — runNewsletter has already recorded it on the SendRun row,
        // logged it, and rethrown. Without this catch, it would fall through
        // to Fastify's default error handler and reach the frontend as a
        // bare "Internal Server Error" (see describeSendFailure for why). 502
        // since this is almost always this newsletter's own upstream
        // dependency (a source or the SMTP server), not this API itself.
        return reply.code(502).send({ error: describeSendFailure(err) });
      }
    });

    // An optional `design` previews unsaved design settings against this
    // newsletter's real items.
    // Previewing changes nothing, so viewers can too.
    scope.post<{ Params: IdParams }>("/newsletters/:id/preview", { config: { minRole: "viewer" } }, async (request, reply) => {
      const body = parseBody(previewSchema, request.body ?? {}, reply);
      if (!body) return reply;
      try {
        const preview = await previewNewsletter(db, request.params.id, {
          log: request.log,
          design: body.design && { settings: body.design },
        });
        return reply.send(preview);
      } catch (err) {
        if (err instanceof NewsletterNotFoundError) {
          return reply.code(404).send({ error: err.message });
        }
        return reply.code(502).send({ error: describeSendFailure(err) });
      }
    });

    scope.post<{ Params: IdParams }>("/newsletters/:id/send-test", async (request, reply) => {
      const body = parseBody(sendTestSchema, request.body, reply);
      if (!body) return reply;
      try {
        const result = await sendTestNewsletter(db, request.params.id, body.to, { log: request.log });
        return reply.send(result);
      } catch (err) {
        if (err instanceof NewsletterNotFoundError) {
          return reply.code(404).send({ error: err.message });
        }
        if (err instanceof NewsletterMisconfiguredError) {
          return reply.code(400).send({ error: err.message });
        }
        return reply.code(502).send({ error: describeSendFailure(err) });
      }
    });

    // renderedHtml is excluded here — it can be tens to hundreds of KB per
    // run, and this list can return many runs at once. Fetch it
    // individually via GET /send-runs/:runId/html instead.
    scope.get<{ Params: IdParams }>("/newsletters/:id/send-runs", async (request, reply) => {
      const rows = await db
        .select({
          id: sendRuns.id,
          newsletterId: sendRuns.newsletterId,
          status: sendRuns.status,
          startedAt: sendRuns.startedAt,
          finishedAt: sendRuns.finishedAt,
          itemCountIncluded: sendRuns.itemCountIncluded,
          recipientCount: sendRuns.recipientCount,
          error: sendRuns.error,
          itemsSnapshot: sendRuns.itemsSnapshot,
          restSentAt: sendRuns.restSentAt,
        })
        .from(sendRuns)
        .where(eq(sendRuns.newsletterId, request.params.id))
        .orderBy(desc(sendRuns.startedAt), sql`rowid desc`);
      // Only the newest partly sent or failed send can be finished (see
      // send-to-the-rest.ts), so that's the only one worth checking.
      const candidate = rows.find((row) => row.status === "partial_failure" || row.status === "failed");
      const restAvailable = candidate
        ? (await planSendToTheRest(db, request.params.id, candidate.id)).available
        : false;
      return reply.send({
        sendRuns: rows.map((row) => ({ ...row, canSendToRest: restAvailable && row.id === candidate?.id })),
      });
    });

    scope.get<{ Params: SendRunParams }>(
      "/newsletters/:id/send-runs/:runId/recipients",
      // Recipients' email addresses are for editors and admins.
      { config: { minRole: "editor" } },
      async (request, reply) => {
        const rows = await db
          .select({
            recipientId: sendRunRecipientResults.recipientId,
            email: recipients.email,
            displayName: recipients.displayName,
            status: sendRunRecipientResults.status,
            error: sendRunRecipientResults.error,
          })
          .from(sendRunRecipientResults)
          .innerJoin(recipients, eq(sendRunRecipientResults.recipientId, recipients.id))
          .innerJoin(sendRuns, eq(sendRunRecipientResults.sendRunId, sendRuns.id))
          .where(
            and(
              eq(sendRunRecipientResults.sendRunId, request.params.runId),
              eq(sendRuns.newsletterId, request.params.id),
            ),
          );
        return reply.send({ recipients: rows });
      },
    );

    // Who "Send to the rest" would send to, for its confirmation, or why
    // this send can't be finished.
    // Lists recipients' email addresses, so it's for editors and admins.
    scope.get<{ Params: SendRunParams }>("/newsletters/:id/send-runs/:runId/rest", { config: { minRole: "editor" } }, async (request, reply) => {
      try {
        return reply.send(await planSendToTheRest(db, request.params.id, request.params.runId));
      } catch (err) {
        if (err instanceof SendRunNotFoundError) return reply.code(404).send({ error: err.message });
        throw err;
      }
    });

    scope.post<{ Params: SendRunParams }>("/newsletters/:id/send-runs/:runId/send-to-rest", async (request, reply) => {
      try {
        const result = await sendToTheRest(db, request.params.id, request.params.runId, request.log);
        return reply.send(result);
      } catch (err) {
        if (err instanceof SendRunNotFoundError) return reply.code(404).send({ error: err.message });
        if (err instanceof SendToRestUnavailableError) return reply.code(409).send({ error: err.message });
        if (err instanceof SendAlreadyRunningError) return reply.code(409).send({ error: err.message });
        if (err instanceof NewsletterMisconfiguredError) return reply.code(400).send({ error: err.message });
        request.log.error({ err, sendRunId: request.params.runId }, `Send to the rest failed: ${describeSendFailure(err)}`);
        return reply.code(502).send({ error: describeSendFailure(err) });
      }
    });

    // Plain text/html, not JSON — this is meant to be opened directly (a
    // link target, not fetched and parsed), the same copy that was
    // actually sent (see SendRuns.renderedHtml's own comment for why it's
    // stored verbatim rather than re-rendered on demand).
    scope.get<{ Params: SendRunParams }>(
      "/newsletters/:id/send-runs/:runId/html",
      async (request, reply) => {
        const [row] = await db
          .select({ renderedHtml: sendRuns.renderedHtml, newsletterId: sendRuns.newsletterId })
          .from(sendRuns)
          .where(eq(sendRuns.id, request.params.runId));
        if (!row || row.newsletterId !== request.params.id) {
          return reply.code(404).send({ error: "Not found" });
        }
        if (!row.renderedHtml) {
          return reply.code(404).send({ error: "No rendered copy available for this send" });
        }
        // Opened on the app's own origin, so the email runs sandboxed: no
        // scripts, no same-origin access to the API, just its markup and images.
        return reply
          .header(
            "content-security-policy",
            "sandbox allow-popups allow-popups-to-escape-sandbox; default-src 'none'; img-src * data:; style-src 'unsafe-inline' https:; font-src https: data:",
          )
          .type("text/html")
          .send(withoutPlaceholder(row.renderedHtml));
      },
    );
  });
}
