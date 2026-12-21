import {
  getAdapter,
  isSignInError,
  listAdapterKinds,
  MEDIA_KINDS,
  mediaKindsFor,
  type SourceAdapter,
  type SourceConnectionConfig,
} from "@latestarr/adapter-core";
import { decrypt, encrypt } from "@latestarr/crypto";
import { type Db, sourceConnections } from "@latestarr/db";
import { eq } from "drizzle-orm";
import type { FastifyInstance, FastifyReply } from "fastify";
import { z } from "zod";
import { credentialSaver } from "../../pipeline/source-credentials.js";
import { getEncryptionKey } from "../../secrets.js";
import { changedFields } from "../log-fields.js";
import { requireAuth } from "../require-auth.js";
import { parseBody } from "../validate.js";

type SelectedSourceConnection = typeof sourceConnections.$inferSelect;

// A source as the API returns it: never its credentials, even encrypted.
// With the kinds of content it has, and the ones a newsletter gets from it
// until someone chooses (#354), and whether a newsletter can choose some of
// its libraries (#483).
export function sanitize<T extends Pick<SelectedSourceConnection, "credentialsEncrypted" | "kind">>(row: T) {
  const { credentialsEncrypted: _credentialsEncrypted, ...safe } = row;
  const capabilities = getAdapter(row.kind)?.capabilities;
  return {
    ...safe,
    mediaKinds: capabilities ? [...capabilities.supportsMediaKinds] : [],
    defaultMediaKinds: capabilities ? mediaKindsFor(capabilities) : [],
    libraryChoice: capabilities?.supportsLibraryChoice ?? false,
  };
}

function decryptCredentials(row: SelectedSourceConnection): Record<string, string> {
  return JSON.parse(
    decrypt(row.credentialsEncrypted, getEncryptionKey()),
  ) as Record<string, string>;
}

function configOf(db: Db, row: SelectedSourceConnection): SourceConnectionConfig {
  return {
    baseUrl: row.baseUrl,
    publicUrl: row.publicUrl ?? undefined,
    credentials: decryptCredentials(row),
    saveCredentials: credentialSaver(db, row.id),
  };
}

// What to store for credentials that were typed: as typed, or what the
// source's sign-in turns them into (Pley keeps a sign-in, never the
// password: #526). Sends the error and returns undefined when the source
// refuses the sign-in (400, with the field still to fill in) or can't be
// reached to ask (502).
async function credentialsToStore(
  adapter: SourceAdapter,
  config: SourceConnectionConfig,
  reply: FastifyReply,
): Promise<Record<string, string> | undefined> {
  if (!adapter.prepareCredentials) return config.credentials;
  try {
    return await adapter.prepareCredentials(config);
  } catch (err) {
    if (isSignInError(err)) {
      void reply.code(400).send({ error: err.message, ...(err.needs && { needs: err.needs }) });
    } else {
      const reason = err instanceof Error ? err.message : "Unknown error";
      void reply.code(502).send({ error: `Couldn't reach the server to sign in: ${reason}` });
    }
    return undefined;
  }
}

// Ends a sign-in that's no longer used (the source was deleted or signed in
// again). Best-effort: a server that's out of reach keeps it until it ends
// on its own.
async function releaseCredentials(adapter: SourceAdapter | undefined, row: SelectedSourceConnection): Promise<void> {
  if (!adapter?.releaseCredentials) return;
  let config: SourceConnectionConfig;
  try {
    config = { baseUrl: row.baseUrl, credentials: decryptCredentials(row) };
  } catch {
    return;
  }
  await adapter.releaseCredentials(config).catch(() => undefined);
}

// publicUrl is optional and, unlike baseUrl, allowed to be an empty string
// — the edit form's "leave blank to use the address above" affordance
// needs a way to *clear* a previously-set publicUrl back to unset, and an
// empty string is what a cleared text input submits.
//
// Restricted to http(s) (plain z.url() would otherwise accept
// javascript:/data: as "valid" too) — publicUrl flows straight into every
// adapter's per-item link construction and from there into a sent email's
// <a href>, so an admin setting a non-navigable scheme here would land the
// same way an untrusted source's own malicious content could.
const publicUrlSchema = z
  .union([
    z.url({ protocol: /^https?$/, message: "publicUrl must be an http or https URL" }),
    z.literal(""),
  ])
  .optional();

// "Where to watch" (#540): the kinds whose sections show this source's
// button. null puts it back to every kind.
const watchKindsSchema = z.array(z.enum(MEDIA_KINDS)).nullable().optional();

// Kinds the source doesn't have are dropped, and a choice of all of them is
// stored as null, so a kind the source gains later (as music did) shows its
// button like any other.
function storedWatchKinds(adapter: SourceAdapter, watchKinds: readonly string[] | null): string[] | null {
  if (watchKinds === null) return null;
  const supported = adapter.capabilities.supportsMediaKinds;
  const chosen = supported.filter((kind) => watchKinds.includes(kind));
  return chosen.length === supported.length ? null : chosen;
}

const createSourceSchema = z.object({
  name: z.string().trim().min(1, "name is required"),
  kind: z.string().trim().min(1, "kind is required"),
  baseUrl: z.url({ protocol: /^https?$/, error: "baseUrl must be an http:// or https:// address" }),
  publicUrl: publicUrlSchema,
  watchKinds: watchKindsSchema,
  credentials: z.record(z.string(), z.string()),
});

// `kind` is deliberately not editable — changing it would leave stored
// credentials shaped for a different adapter; delete and re-add instead.
const updateSourceSchema = z.object({
  name: z.string().trim().min(1).optional(),
  baseUrl: z.url({ protocol: /^https?$/, error: "baseUrl must be an http:// or https:// address" }).optional(),
  publicUrl: publicUrlSchema,
  watchKinds: watchKindsSchema,
  credentials: z.record(z.string(), z.string()).optional(),
});

interface IdParams {
  id: string;
}

export function registerSourceRoutes(app: FastifyInstance, db: Db): void {
  // Registered as a plugin so the preHandler hook is scoped to these routes
  // only — adding it directly on `app` would apply it to every route on the
  // instance, including /auth/* and /health.
  void app.register(async (scope) => {
    scope.addHook("preHandler", requireAuth(db, { read: "viewer", write: "admin" }));

    scope.post("/sources", async (request, reply) => {
      const body = parseBody(createSourceSchema, request.body, reply);
      if (!body) return reply;
      const { name, kind, baseUrl, publicUrl, watchKinds, credentials } = body;

      const adapter = getAdapter(kind);
      if (!adapter) {
        return reply.code(400).send({ error: `Unknown source kind: ${kind}` });
      }

      const stored = await credentialsToStore(adapter, { baseUrl, publicUrl: publicUrl || undefined, credentials }, reply);
      if (!stored) return reply;
      const credentialsEncrypted = encrypt(JSON.stringify(stored), getEncryptionKey());
      const [row] = await db
        .insert(sourceConnections)
        .values({
          name,
          kind,
          baseUrl,
          publicUrl: publicUrl || null,
          watchKinds: watchKinds ? storedWatchKinds(adapter, watchKinds) : null,
          credentialsEncrypted,
        })
        .returning();

      request.log.info({ sourceId: row!.id, kind }, `Added ${kind} source "${name}"`);
      return reply.code(201).send({ source: sanitize(row!) });
    });

    scope.get("/sources", async (_request, reply) => {
      const rows = await db.select().from(sourceConnections);
      return reply.send({ sources: rows.map(sanitize) });
    });

    // Static route, so it's matched ahead of the "/sources/:id" param route
    // below regardless of registration order.
    scope.get("/sources/kinds", async (_request, reply) => {
      return reply.send({ kinds: listAdapterKinds() });
    });

    scope.get<{ Params: IdParams }>("/sources/:id", async (request, reply) => {
      const [row] = await db
        .select()
        .from(sourceConnections)
        .where(eq(sourceConnections.id, request.params.id));
      if (!row) {
        return reply.code(404).send({ error: "Not found" });
      }
      return reply.send({ source: sanitize(row) });
    });

    scope.patch<{ Params: IdParams }>("/sources/:id", async (request, reply) => {
      const body = parseBody(updateSourceSchema, request.body, reply);
      if (!body) return reply;
      const { name, baseUrl, publicUrl, watchKinds, credentials } = body;

      let existing: SelectedSourceConnection | undefined;
      let adapter: SourceAdapter | undefined;
      if (watchKinds !== undefined || credentials !== undefined) {
        [existing] = await db.select().from(sourceConnections).where(eq(sourceConnections.id, request.params.id));
        if (!existing) return reply.code(404).send({ error: "Not found" });
        adapter = getAdapter(existing.kind);
        if (!adapter) return reply.code(400).send({ error: `Unknown source kind: ${existing.kind}` });
      }
      const storedKinds = watchKinds !== undefined ? storedWatchKinds(adapter!, watchKinds) : undefined;

      let stored: Record<string, string> | undefined;
      if (credentials !== undefined) {
        const nextPublicUrl = publicUrl !== undefined ? publicUrl || undefined : (existing!.publicUrl ?? undefined);
        stored = await credentialsToStore(adapter!, { baseUrl: baseUrl ?? existing!.baseUrl, publicUrl: nextPublicUrl, credentials }, reply);
        if (!stored) return reply;
      }

      const [row] = await db
        .update(sourceConnections)
        .set({
          ...(name !== undefined && { name }),
          ...(baseUrl !== undefined && { baseUrl }),
          ...(publicUrl !== undefined && { publicUrl: publicUrl || null }),
          ...(storedKinds !== undefined && { watchKinds: storedKinds }),
          ...(stored !== undefined && {
            credentialsEncrypted: encrypt(JSON.stringify(stored), getEncryptionKey()),
          }),
        })
        .where(eq(sourceConnections.id, request.params.id))
        .returning();

      // The sign-in these credentials replace isn't used any more.
      if (row && stored !== undefined) await releaseCredentials(adapter, existing!);
      if (!row) {
        return reply.code(404).send({ error: "Not found" });
      }
      request.log.info({ sourceId: row.id, fields: changedFields(body) }, `Updated source "${row.name}"`);
      return reply.send({ source: sanitize(row) });
    });

    scope.delete<{ Params: IdParams }>("/sources/:id", async (request, reply) => {
      const [existing] = await db.select().from(sourceConnections).where(eq(sourceConnections.id, request.params.id));
      if (existing) await releaseCredentials(getAdapter(existing.kind), existing);
      const [deleted] = await db
        .delete(sourceConnections)
        .where(eq(sourceConnections.id, request.params.id))
        .returning();
      if (deleted) {
        request.log.info({ sourceId: deleted.id }, `Deleted source "${deleted.name}"`);
      }
      return reply.code(204).send();
    });

    scope.post<{ Params: IdParams }>("/sources/:id/test", async (request, reply) => {
      const [row] = await db
        .select()
        .from(sourceConnections)
        .where(eq(sourceConnections.id, request.params.id));
      if (!row) {
        return reply.code(404).send({ error: "Not found" });
      }

      const adapter = getAdapter(row.kind);
      if (!adapter) {
        return reply.code(400).send({ error: `Unknown source kind: ${row.kind}` });
      }

      const result = await adapter.testConnection(configOf(db, row));

      await db
        .update(sourceConnections)
        .set({
          status: result.ok ? "ok" : "error",
          lastCheckedAt: new Date(),
          lastError: result.ok ? null : (result.message ?? "Unknown error"),
        })
        .where(eq(sourceConnections.id, row.id));

      if (result.ok) {
        request.log.info({ sourceId: row.id }, `Connection test passed for source "${row.name}"`);
      } else {
        request.log.warn(
          { sourceId: row.id, reason: result.message },
          `Connection test failed for source "${row.name}": ${result.message ?? "Unknown error"}`,
        );
      }
      return reply.send(result);
    });

    // Editors pick libraries and users when setting up a newsletter.
    scope.get<{ Params: IdParams }>("/sources/:id/libraries", { config: { minRole: "editor" } }, async (request, reply) => {
      const [row] = await db
        .select()
        .from(sourceConnections)
        .where(eq(sourceConnections.id, request.params.id));
      if (!row) {
        return reply.code(404).send({ error: "Not found" });
      }

      const adapter = getAdapter(row.kind);
      if (!adapter) {
        return reply.code(400).send({ error: `Unknown source kind: ${row.kind}` });
      }

      const libraries = await adapter.listLibraries(configOf(db, row));

      return reply.send({ libraries });
    });

    // 404s (not a 200 with an empty array) when the adapter doesn't
    // implement listUsers at all, so the web UI can tell "this source
    // type has no known users" apart from "it has zero users right now"
    // — the former hides the whole Import action, the latter would show
    // it with an empty result.
    scope.get<{ Params: IdParams }>("/sources/:id/users", { config: { minRole: "editor" } }, async (request, reply) => {
      const [row] = await db
        .select()
        .from(sourceConnections)
        .where(eq(sourceConnections.id, request.params.id));
      if (!row) {
        return reply.code(404).send({ error: "Not found" });
      }

      const adapter = getAdapter(row.kind);
      if (!adapter) {
        return reply.code(400).send({ error: `Unknown source kind: ${row.kind}` });
      }
      if (!adapter.listUsers) {
        return reply.code(404).send({ error: `${row.kind} sources don't support listing users` });
      }

      // A source that can't list its users says why (Pley signed in on its
      // own page, or a non-admin account), which the import dialog shows.
      try {
        const users = await adapter.listUsers(configOf(db, row));
        return reply.send({ users });
      } catch (err) {
        request.log.warn({ err, sourceId: row.id }, `Couldn't list the users of source "${row.name}"`);
        return reply.code(502).send({ error: err instanceof Error ? err.message : "Couldn't list the source's users" });
      }
    });
  });
}
