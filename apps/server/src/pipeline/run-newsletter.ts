import {
  getAdapter,
  MAX_RECENT_ITEMS,
  mediaKindsFor,
  type MediaKind,
  type NewItem,
  type SourceAdapter,
  type SourceConnectionConfig,
} from "@latestarr/adapter-core";
import { decrypt } from "@latestarr/crypto";
import {
  type Db,
  newsletterRecipientGroups,
  newsletterSources,
  newsletters,
  recipientGroupMembers,
  recipients,
  sendRunAttachments,
  sendRunRecipientResults,
  sendRuns,
  smtpProfiles,
  sourceConnections,
  templates,
} from "@latestarr/db";
import { and, eq, inArray, ne } from "drizzle-orm";
import { smtpCredentialsFor } from "../mailer/credentials.js";
import { fromHeader, sendEmail, type EmailAttachment, type SendEmailInput, type SmtpCredentials } from "../mailer/send.js";
import {
  preparePosterPlaceholders,
  resolvePosterPlaceholders,
  type ItemImageSource,
} from "./embed-images.js";
import { type LibraryChoice, libraryChoices } from "./library-choice.js";
import { mergeSharedServerItems, type FetchedFromSource } from "./shared-server-items.js";
import { mergeAcrossServers } from "./across-servers.js";
import { renderMjmlTemplate } from "../render/mjml-template.js";
import { htmlToPlainText } from "../render/plain-text.js";
import { buildSourceButtons, type SourceButton } from "../render/source-buttons.js";
import {
  buildDesignMjml,
  DEFAULT_DESIGN_SETTINGS,
  designContentVariables,
  expandDarkModeMarker,
  type DesignSettings,
  parseDesignSettings,
} from "../render/design.js";
import { logger as defaultLogger, type Logger } from "../logger.js";
import { renderSubject } from "../render/subject.js";
import type { Wording } from "../render/wording.js";
import {
  isPrivateOrigin,
  NOT_A_RECIPIENT,
  personalise,
  unsubscribeOrigin,
  unsubscribeReplyAddress,
  unsubscribeUrlTemplate,
  withoutPlaceholder,
} from "../mailer/unsubscribe.js";
import { resolveButtonIcons } from "./button-icons.js";
import { resolveLogo } from "./design-logo.js";
import { sendFailureAlert } from "../notifications/alerts.js";
import { getEncryptionKey } from "../secrets.js";
import { credentialSaver } from "./source-credentials.js";

export type SendTrigger = "manual" | "scheduled" | "catch-up";

export interface RunNewsletterOptions {
  trigger?: SendTrigger;
  log?: Logger;
}

export class NewsletterNotFoundError extends Error {
  constructor(id: string) {
    super(`Newsletter ${id} not found`);
    this.name = "NewsletterNotFoundError";
  }
}

export class NewsletterMisconfiguredError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "NewsletterMisconfiguredError";
  }
}

export class SendAlreadyRunningError extends Error {
  constructor() {
    super("A send is already running for this newsletter");
    this.name = "SendAlreadyRunningError";
  }
}

// A real send failure (an unreachable source, SMTP rejecting the
// connection, ...) used to bubble out of runNewsletter as a bare thrown
// Error, which the send-now route let fall through to Fastify's default
// error handler — that handler's JSON body puts the generic HTTP reason
// phrase ("Internal Server Error") in `error` and the actual detail in
// `message`, but the frontend only ever reads `error`. The result: a real,
// specific failure (e.g. "fetch failed: connect ECONNREFUSED ...") showed
// up as a useless "Internal Server Error" the moment someone clicked "Send
// now", with the real reason only visible later in Send History. This
// turns that same underlying error into a message worth putting in
// `error` directly.
export function describeSendFailure(err: unknown): string {
  const detail = err instanceof Error ? err.message : String(err);
  if (/ECONNREFUSED|ENOTFOUND|ETIMEDOUT|ECONNRESET|fetch failed/i.test(detail)) {
    return `Could not reach one of this newsletter's connected sources (${detail})`;
  }
  return `Send failed: ${detail}`;
}

type Newsletter = typeof newsletters.$inferSelect;
type NewsletterSourceLink = typeof newsletterSources.$inferSelect;
type SourceConnectionRow = typeof sourceConnections.$inferSelect;

interface LinkedSource {
  link: NewsletterSourceLink;
  source: SourceConnectionRow;
  adapter: SourceAdapter;
  credentials: Record<string, string>;
  saveCredentials: (credentials: Record<string, string>) => Promise<void>;
}

async function resolveLinkedSources(db: Db, newsletter: Newsletter, log: Logger): Promise<LinkedSource[]> {
  const sourceLinks = await db
    .select()
    .from(newsletterSources)
    .where(eq(newsletterSources.newsletterId, newsletter.id));

  const key = getEncryptionKey();
  const resolved: LinkedSource[] = [];

  for (const link of sourceLinks) {
    const [source] = await db
      .select()
      .from(sourceConnections)
      .where(eq(sourceConnections.id, link.sourceConnectionId));
    if (!source) continue;

    const adapter = getAdapter(source.kind);
    if (!adapter) {
      log.warn(
        { sourceId: source.id, kind: source.kind },
        `Skipped source "${source.name}": this version of LatestArr doesn't support "${source.kind}" sources`,
      );
      continue;
    }

    const credentials = JSON.parse(decrypt(source.credentialsEncrypted, key)) as Record<
      string,
      string
    >;
    resolved.push({ link, source, adapter, credentials, saveCredentials: credentialSaver(db, source.id, log) });
  }

  return resolved;
}

interface FetchedItems {
  items: NewItem[];
  /** Maps each item back to the adapter/config it came from, so
   * embed-images.ts can fetch its poster with the right source's own
   * credentials — a newsletter pulling from several linked sources at
   * once means this can't be a single shared config. Keyed by object
   * identity: safe here because every item is a freshly-built object for
   * this one render, never reused or cloned before this map is read. */
  sourceByItem: Map<NewItem, ItemImageSource>;
  /** Sources that answered (a source that fails throws instead). */
  readSourceIds?: string[];
}

// Names the source in the log before the error propagates — the send's own
// failure line only carries the adapter's message (often just "fetch
// failed"), which doesn't say which of several linked sources broke.
async function fetchFromSource<T>(log: Logger, source: SourceConnectionRow, fetch: () => Promise<T>): Promise<T> {
  try {
    return await fetch();
  } catch (err) {
    log.warn({ err, sourceId: source.id }, `Couldn't fetch from source "${source.name}"`);
    throw err;
  }
}

// Which server each linked source reads, for sources that can say (Plex,
// and the Tautulli watching it): source id to server id. Asked only when
// two or more linked sources could overlap, so a newsletter with one such
// source makes no extra requests. A source that can't answer is left out,
// and its items are then never merged with another's.
async function resolveServerIds(linkedSources: LinkedSource[], log: Logger): Promise<Map<string, string>> {
  const serverIds = new Map<string, string>();
  const candidates = linkedSources.filter(({ adapter }) => adapter.getServerId);
  if (candidates.length < 2) return serverIds;

  await Promise.all(
    candidates.map(async ({ source, adapter, credentials, saveCredentials }) => {
      const config: SourceConnectionConfig = {
        baseUrl: source.baseUrl,
        publicUrl: source.publicUrl ?? undefined,
        credentials,
        saveCredentials,
      };
      const serverId = await adapter.getServerId!(config).catch(() => undefined);
      if (serverId) serverIds.set(source.id, serverId);
      else log.debug({ sourceId: source.id }, `"${source.name}" didn't say which server it reads, so its items aren't checked for repeats`);
    }),
  );
  return serverIds;
}

// What to ask a source for. Nothing chosen asks for everything, unless the
// source leaves some kinds off until they're chosen (music, #354).
function fetchKinds(link: LinkedSource["link"], adapter: LinkedSource["adapter"]): MediaKind[] | undefined {
  if (!link.mediaTypeFilter?.length && !adapter.capabilities.defaultMediaKinds) return undefined;
  return mediaKindsFor(adapter.capabilities, link.mediaTypeFilter);
}

// The libraries to read from each source (#483), logging any it skips.
// When a source can't be checked against another (one of them didn't say
// which server it reads, usually because it's unreachable), the send fails
// as it would if that source failed: sending without it would go out
// missing a source, with nothing to say so. A choice that leaves a source
// no libraries is a setting, so that one is only logged.
function resolveLibraryChoices(linkedSources: LinkedSource[], serverIds: Map<string, string>, log: Logger): Map<string, LibraryChoice> {
  const choices = libraryChoices(
    linkedSources.map(({ link, source, adapter }) => ({
      sourceId: source.id,
      sourceName: source.name,
      libraryFilter: link.libraryFilter,
      canShareServer: Boolean(adapter.getServerId),
    })),
    serverIds,
  );
  for (const [sourceId, choice] of choices) {
    if (choice.read) continue;
    if (choice.unsure) throw new Error(choice.reason);
    log.warn({ sourceId }, choice.reason);
  }
  return choices;
}

// The libraries a source is read from, or null to skip it. A source with
// no entry (none should be missing) is skipped rather than read in full.
function librariesFor(choices: Map<string, LibraryChoice>, source: SourceConnectionRow): string[] | undefined | null {
  const choice = choices.get(source.id);
  return choice?.read ? choice.libraries : null;
}

async function fetchRecentItemsFromSources(
  linkedSources: LinkedSource[],
  since: Date,
  log: Logger,
  serverIds: Map<string, string>,
  choices: Map<string, LibraryChoice>,
  { acrossServers = false }: { acrossServers?: boolean } = {},
): Promise<FetchedItems> {
  const fetched: FetchedFromSource[] = [];
  // Which of fetched each item came from, for the merge across servers.
  const sourceIndex = new Map<NewItem, number>();
  const sourceByItem = new Map<NewItem, ItemImageSource>();
  const readSourceIds: string[] = [];

  for (const { link, source, adapter, credentials, saveCredentials } of linkedSources) {
    const libraryIds = librariesFor(choices, source);
    if (libraryIds === null) continue;
    const config: SourceConnectionConfig = {
      baseUrl: source.baseUrl,
      publicUrl: source.publicUrl ?? undefined,
      credentials,
      saveCredentials,
    };
    // Set by the adapter when it stopped at its safety cap, so the warning
    // only appears when items may really have been missed.
    let capReached = false;
    const sourceItems = await fetchFromSource(log, source, () =>
      adapter.fetchRecentItems(config, {
        since,
        mediaKinds: fetchKinds(link, adapter),
        libraryIds,
        outsideIds: acrossServers,
        onCapReached: () => {
          capReached = true;
        },
      }),
    );
    log.debug({ sourceId: source.id, count: sourceItems.length }, `Fetched ${sourceItems.length} items from "${source.name}"`);
    if (capReached) {
      log.warn(
        { sourceId: source.id, count: sourceItems.length },
        `"${source.name}" may have more new items than LatestArr read: it reads up to ${MAX_RECENT_ITEMS} per source (per library for Plex and Audiobookshelf) each time`,
      );
    }
    for (const item of sourceItems) {
      sourceByItem.set(item, { adapter, config });
      sourceIndex.set(item, fetched.length);
    }
    readSourceIds.push(source.id);
    fetched.push({
      sourceName: source.name,
      serverId: serverIds.get(source.id),
      readsAnotherServer: adapter.kind === "tautulli",
      items: sourceItems,
    });
  }

  // A Plex server and its Tautulli return the same items: list each once (#391).
  const shared = mergeSharedServerItems(fetched);
  for (const { from, keptFrom, count } of shared.leftOut) {
    log.debug(`Left out ${count} item(s) from "${from}" that "${keptFrom}" also returned: both read the same server`);
  }
  if (!acrossServers) return { items: shared.items, sourceByItem, readSourceIds };

  // Two different servers over the same files (#392), when asked for.
  const across = mergeAcrossServers(shared.items, (item) => sourceIndex.get(item) ?? 0);
  for (const { from, keptFrom, count } of across.leftOut) {
    log.debug(
      `Left out ${count} item(s) from "${fetched[from]?.sourceName}" that "${fetched[keptFrom]?.sourceName}" also has (same IMDb, TMDB, TVDB or ISBN)`,
    );
  }
  return { items: across.items, sourceByItem, readSourceIds };
}

// A preview or send that read a source shows it works, so the source stops
// reading as "Not yet tested" (or as failing) on Sources and the dashboard
// (#512). Never fails the render it's part of.
async function markSourcesWorking(db: Db, sourceIds: string[], log: Logger): Promise<void> {
  if (sourceIds.length === 0) return;
  try {
    await db
      .update(sourceConnections)
      .set({ status: "ok", lastCheckedAt: new Date(), lastError: null })
      .where(inArray(sourceConnections.id, sourceIds));
  } catch (err) {
    log.debug({ err }, "Couldn't record that the newsletter's sources answered");
  }
}

// Only called for a newsletter rendering through a custom compiled template
// — a Media List block with sort="mostWatched" is the only consumer of this
// pool, so the hardcoded-template fallback path never pays for it.
async function fetchPopularItemsFromSources(
  linkedSources: LinkedSource[],
  since: Date,
  log: Logger,
  choices: Map<string, LibraryChoice>,
): Promise<FetchedItems> {
  const items: NewItem[] = [];
  const sourceByItem = new Map<NewItem, ItemImageSource>();

  for (const { link, source, adapter, credentials, saveCredentials } of linkedSources) {
    const fetchPopular = adapter.fetchPopularItems;
    if (!fetchPopular) continue;
    const libraryIds = librariesFor(choices, source);
    if (libraryIds === null) continue;
    const config: SourceConnectionConfig = {
      baseUrl: source.baseUrl,
      publicUrl: source.publicUrl ?? undefined,
      credentials,
      saveCredentials,
    };
    const sourceItems = await fetchFromSource(log, source, () =>
      fetchPopular.call(adapter, config, {
        since,
        mediaKinds: fetchKinds(link, adapter),
        libraryIds,
      }),
    );
    for (const item of sourceItems) sourceByItem.set(item, { adapter, config });
    items.push(...sourceItems);
  }

  return { items, sourceByItem };
}

// Each content kind's linked source base URL, for a Media List block's
// emptyFallback="link" ("nothing new — go browse the library yourself").
// Cheap: reuses the already-resolved linkedSources, no extra source calls.
// With publicOnly, only sources with a Public URL count: for "+ 12 more"
// (#362), which shouldn't send recipients to an address they can't reach.
function buildSourceLinksByContentType(
  linkedSources: LinkedSource[],
  { publicOnly = false }: { publicOnly?: boolean } = {},
): Record<string, string> {
  const result: Record<string, string> = {};
  for (const { link, source, adapter } of linkedSources) {
    const kinds = mediaKindsFor(adapter.capabilities, link.mediaTypeFilter);
    // publicUrl (when set) is the address a recipient can actually reach —
    // baseUrl may be an internal/API-only host (see the source_connections
    // schema comment), so it's only the fallback here, not the default.
    if (publicOnly && !source.publicUrl) continue;
    const href = source.publicUrl ?? source.baseUrl;
    for (const kind of kinds) {
      if (!(kind in result)) result[kind] = href;
    }
  }
  return result;
}

function buildNewsletterSourceButtons(linkedSources: LinkedSource[]): SourceButton[] {
  return buildSourceButtons(
    linkedSources.map(({ link, source, adapter }) => ({
      kind: source.kind,
      name: source.name,
      publicUrl: source.publicUrl,
      kinds: mediaKindsFor(adapter.capabilities, link.mediaTypeFilter),
      watchKinds: source.watchKinds,
    })),
  );
}

/** Unsaved design to preview with: options-based settings, or code (MJML)
 * plus the settings that carry its intro, footer note, and buttons. */
export interface DesignOverride {
  settings: DesignSettings;
  mjml?: string;
}

interface RenderedNewsletter {
  html: string;
  /** The plain-text part sent alongside the HTML. */
  text: string;
  attachments: EmailAttachment[];
  /** The fetched pool this render drew from — same set `itemCountIncluded`
   * has always counted (its `.length`), now also captured as a
   * {title, kind} snapshot for send-run detail. For a custom template
   * with per-block selection (Media List's count/sort/emptyFallback), this
   * can be a superset of what the template actually rendered — an
   * existing characteristic of itemCountIncluded this doesn't change,
   * just extends to also record titles. */
  items: NewItem[];
  /** The design's wording, so the subject matches the email (#390). */
  wording: Wording;
}

const EMPTY_FETCHED_ITEMS: FetchedItems = { items: [], sourceByItem: new Map() };

// Which email markup and words a newsletter renders with: a preview's
// unsaved design (options, or code with its text), the newsletter's own design or code template, or the
// built-in Default design. Intro, footer note, and buttons belong to the
// design (older versions kept them on the newsletter; see
// migrate-content-into-designs.ts).
async function resolveDesign(
  db: Db,
  newsletter: Newsletter,
  designOverride?: DesignOverride,
): Promise<{ mjml: string; settings: DesignSettings }> {
  if (designOverride) {
    const { settings, mjml } = designOverride;
    return { mjml: mjml ? expandDarkModeMarker(mjml, settings) : buildDesignMjml(settings), settings };
  }
  if (newsletter.templateId) {
    const [template] = await db.select().from(templates).where(eq(templates.id, newsletter.templateId));
    const settings = parseDesignSettings(template?.settings);
    if (template?.mode === "design") return { mjml: buildDesignMjml(settings), settings };
    if (template?.compiledMjml) return { mjml: expandDarkModeMarker(template.compiledMjml, settings), settings };
  }
  return { mjml: buildDesignMjml(DEFAULT_DESIGN_SETTINGS), settings: DEFAULT_DESIGN_SETTINGS };
}

async function renderNewsletterContent(
  db: Db,
  newsletter: Newsletter,
  generatedAt: Date,
  log: Logger,
  designOverride?: DesignOverride,
  // A preview links to a logo's image URL rather than fetching it (see
  // resolveLogo); a send embeds it.
  { forPreview = false }: { forPreview?: boolean } = {},
): Promise<RenderedNewsletter> {
  const since = new Date(Date.now() - newsletter.lookbackDays * 24 * 60 * 60 * 1000);
  const linkedSources = await resolveLinkedSources(db, newsletter, log);
  if (linkedSources.length === 0) {
    log.warn(`Newsletter "${newsletter.name}" has no usable sources linked, so it will have no items`);
  }

  const serverIds = await resolveServerIds(linkedSources, log);
  const choices = resolveLibraryChoices(linkedSources, serverIds, log);
  const acrossServers = { acrossServers: newsletter.showOnceAcrossServers };
  const { items, sourceByItem, readSourceIds } = await fetchRecentItemsFromSources(
    linkedSources,
    since,
    log,
    serverIds,
    choices,
    acrossServers,
  );
  await markSourcesWorking(db, readSourceIds ?? [], log);
  // Real posterUrls are swapped for opaque placeholder tokens *before* any
  // template rendering happens (see embed-images.ts): a section's count/
  // sort/fallback selection can pick only a few items out of the fetched
  // pool, so only posters that actually end up in the output get fetched.
  const addedPlaceholders = preparePosterPlaceholders(items);

  const { mjml, settings } = await resolveDesign(db, newsletter, designOverride);

  // "Most watched" data and the all-time fallback pool cost extra source
  // calls, so they're only fetched when the markup uses them, concurrently.
  const needsPopular = mjml.includes('sort="mostWatched"');
  const needsFallback = mjml.includes('emptyFallback="random"');
  const [popular, fallback] = await Promise.all([
    needsPopular ? fetchPopularItemsFromSources(linkedSources, since, log, choices) : Promise.resolve(EMPTY_FETCHED_ITEMS),
    // No "since" cutoff: the fallback exists for when nothing was added in
    // the lookback window, so it has to look further back than that.
    needsFallback
      ? fetchRecentItemsFromSources(linkedSources, new Date(0), log, serverIds, choices, acrossServers)
      : Promise.resolve(EMPTY_FETCHED_ITEMS),
  ]);
  const logo = await resolveLogo(db, settings, { fetchUrls: !forPreview, log });
  const buttons = await resolveButtonIcons(settings, buildNewsletterSourceButtons(linkedSources), {
    fetchUrls: !forPreview,
    log,
  });
  const popularPlaceholders = preparePosterPlaceholders(popular.items);
  const fallbackPlaceholders = preparePosterPlaceholders(fallback.items);

  const content = designContentVariables(settings);
  const html = await renderMjmlTemplate(mjml, {
    newsletterName: newsletter.name,
    items: addedPlaceholders.items,
    popularItems: popularPlaceholders.items,
    fallbackItems: fallbackPlaceholders.items,
    sourceLinksByContentType: buildSourceLinksByContentType(linkedSources),
    publicLinksByContentType: buildSourceLinksByContentType(linkedSources, { publicOnly: true }),
    sourceButtons: buttons.sourceButtons,
    generatedAt,
    timeZone: newsletter.timezone,
    lookbackDays: newsletter.lookbackDays,
    logo: logo.logo,
    unsubscribeUrl: unsubscribeUrlTemplate(unsubscribeOrigin()),
    unsubscribeByReply: Boolean(await unsubscribeReplyFor(db, newsletter)),
    ...content,
    ctas: buttons.ctas,
  });

  const allPlaceholders = new Map([
    ...addedPlaceholders.placeholders,
    ...popularPlaceholders.placeholders,
    ...fallbackPlaceholders.placeholders,
  ]);
  const allSourceByItem = new Map([...sourceByItem, ...popular.sourceByItem, ...fallback.sourceByItem]);
  const resolved = await resolvePosterPlaceholders(html, allPlaceholders, (item) => allSourceByItem.get(item));
  return {
    html: resolved.html,
    text: htmlToPlainText(resolved.html),
    attachments: [...logo.attachments, ...buttons.attachments, ...resolved.attachments],
    items,
    wording: content.wording,
  };
}

// The images a send embeds, kept so "Send to the rest" can send the same
// email later (#283). Only the newsletter's latest send can be finished
// that way, so earlier sends' images are dropped here, which keeps this to
// one send's images per newsletter.
async function keepAttachmentsForLatestSend(
  db: Db,
  newsletterId: string,
  sendRunId: string,
  attachments: EmailAttachment[],
): Promise<void> {
  const earlier = db
    .select({ id: sendRuns.id })
    .from(sendRuns)
    .where(and(eq(sendRuns.newsletterId, newsletterId), ne(sendRuns.id, sendRunId)));
  await db.delete(sendRunAttachments).where(inArray(sendRunAttachments.sendRunId, earlier));
  if (attachments.length > 0) {
    await db.insert(sendRunAttachments).values(
      attachments.map(({ cid, filename, contentType, content }) => ({ sendRunId, cid, filename, contentType, content })),
    );
  }
}

export async function resolveRecipients(db: Db, newsletterId: string) {
  const groupLinks = await db
    .select()
    .from(newsletterRecipientGroups)
    .where(eq(newsletterRecipientGroups.newsletterId, newsletterId));
  const groupIds = groupLinks.map((link) => link.groupId);
  if (groupIds.length === 0) return [];

  const rows = await db
    .select({ recipient: recipients })
    .from(recipientGroupMembers)
    .innerJoin(recipients, eq(recipientGroupMembers.recipientId, recipients.id))
    .where(inArray(recipientGroupMembers.groupId, groupIds));

  const byId = new Map<string, (typeof rows)[number]["recipient"]>();
  for (const row of rows) {
    byId.set(row.recipient.id, row.recipient);
  }
  return [...byId.values()];
}

interface RunContext {
  name?: string;
  sendRunId?: string;
}

// Logs every outcome of a send exactly once, whoever triggered it (the
// send-now route, a cron tick, or the startup catch-up), so callers don't
// need their own failure logging.
export async function runNewsletter(
  db: Db,
  newsletterId: string,
  options: RunNewsletterOptions = {},
): Promise<{ sendRunId: string }> {
  const trigger = options.trigger ?? "manual";
  const log = (options.log ?? defaultLogger).child({ newsletterId, trigger });
  const context: RunContext = {};
  try {
    return await executeRun(db, newsletterId, trigger, log, context);
  } catch (err) {
    const label = context.name ? `"${context.name}"` : newsletterId;
    const refused =
      err instanceof NewsletterNotFoundError ||
      err instanceof NewsletterMisconfiguredError ||
      err instanceof SendAlreadyRunningError;
    if (refused) {
      log.warn(`Didn't send newsletter ${label}: ${err.message}`);
    } else {
      log.error({ err, sendRunId: context.sendRunId }, `Newsletter ${label} failed to send: ${describeSendFailure(err)}`);
    }
    // A misconfigured newsletter (e.g. its email server was deleted) would
    // otherwise silently never send on schedule, so it alerts too; an
    // overlapping run or a deleted newsletter doesn't.
    const alertWorthy = !refused || err instanceof NewsletterMisconfiguredError;
    if (trigger !== "manual" && alertWorthy && context.name) {
      await sendFailureAlert(
        db,
        {
          kind: "failed",
          newsletterId,
          newsletterName: context.name,
          trigger,
          reason: refused ? (err as Error).message : describeSendFailure(err),
          sendRunId: context.sendRunId,
        },
        log,
      );
    }
    throw err;
  }
}

export async function loadNewsletter(db: Db, newsletterId: string): Promise<Newsletter> {
  const [newsletter] = await db.select().from(newsletters).where(eq(newsletters.id, newsletterId));
  if (!newsletter) {
    throw new NewsletterNotFoundError(newsletterId);
  }
  return newsletter;
}

interface Sender {
  credentials: SmtpCredentials;
  from: SendEmailInput["from"];
  /** The newsletter's own reply-to, when it has one. */
  replyTo?: string;
  /** Where "unsubscribe" replies go (#383): reply-to, else From; none for no-reply. */
  unsubscribeReply?: string;
}

// The reply address for unsubscribing (#383), without failing when the
// newsletter has no email server yet (a preview can still render).
async function unsubscribeReplyFor(db: Db, newsletter: Newsletter): Promise<string | undefined> {
  const identity = newsletter.senderIdentity;
  if (identity?.replyTo || identity?.fromEmail) return unsubscribeReplyAddress(identity.replyTo || identity.fromEmail);
  if (!newsletter.smtpProfileId) return undefined;
  const [profile] = await db
    .select({ email: smtpProfiles.defaultFromEmail })
    .from(smtpProfiles)
    .where(eq(smtpProfiles.id, newsletter.smtpProfileId));
  return unsubscribeReplyAddress(profile?.email);
}

export async function loadSender(db: Db, newsletter: Newsletter): Promise<Sender> {
  if (!newsletter.smtpProfileId) {
    throw new NewsletterMisconfiguredError("Newsletter has no email server configured");
  }
  const [smtpProfile] = await db
    .select()
    .from(smtpProfiles)
    .where(eq(smtpProfiles.id, newsletter.smtpProfileId));
  if (!smtpProfile) {
    throw new NewsletterMisconfiguredError("Configured email server no longer exists");
  }

  const fromName = newsletter.senderIdentity?.fromName ?? smtpProfile.defaultFromName;
  const fromEmail = newsletter.senderIdentity?.fromEmail ?? smtpProfile.defaultFromEmail;
  const replyTo = newsletter.senderIdentity?.replyTo || undefined;
  return {
    credentials: smtpCredentialsFor(smtpProfile),
    from: fromHeader(fromName, fromEmail),
    ...(replyTo && { replyTo }),
    unsubscribeReply: unsubscribeReplyAddress(replyTo ?? fromEmail),
  };
}

// The subject for this issue, with its {variables} filled in (#267).
function subjectFor(newsletter: Newsletter, items: NewItem[], generatedAt: Date, wording: Wording): string {
  return renderSubject(newsletter.subjectTemplate, {
    newsletterName: newsletter.name,
    generatedAt,
    lookbackDays: newsletter.lookbackDays,
    timeZone: newsletter.timezone,
    items,
    wording,
  });
}

// Says when recipients can't unsubscribe themselves, or only from home
// (#383), once per send, with what to change.
export function warnAboutUnsubscribing(log: Logger, name: string, origin: string | undefined, reply: string | undefined): void {
  const byReply = reply ? ` They can still unsubscribe by replying to ${reply}.` : "";
  if (!origin) {
    log.warn(
      `"${name}" is going out without an unsubscribe link: set PUBLIC_URL (or WEB_ORIGIN) to an address recipients can reach, not localhost.${byReply}`,
    );
  } else if (isPrivateOrigin(origin)) {
    log.warn(
      `Unsubscribe links in "${name}" only work on your own network (${origin}). To make them work anywhere, publish just the unsubscribe page and set PUBLIC_URL to that address.${byReply}`,
    );
  }
}

// A browser can't resolve cid: references, so the preview swaps each
// embedded image for an inline data URI of the same bytes.
export function inlineAttachments(html: string, attachments: EmailAttachment[]): string {
  let result = html;
  for (const attachment of attachments) {
    result = result
      .split(`cid:${attachment.cid}`)
      .join(`data:${attachment.contentType};base64,${attachment.content.toString("base64")}`);
  }
  return result;
}

export interface NewsletterPreview {
  subject: string;
  html: string;
  items: { title: string; kind: string }[];
}

// Renders exactly what the next send would contain, without sending it or
// recording a send-run, so it doesn't count as a send for catch-up either.
export async function previewNewsletter(
  db: Db,
  newsletterId: string,
  options: { log?: Logger; design?: DesignOverride } = {},
): Promise<NewsletterPreview> {
  const log = (options.log ?? defaultLogger).child({ newsletterId });
  const newsletter = await loadNewsletter(db, newsletterId);
  try {
    const generatedAt = new Date();
    const { html, attachments, items, wording } = await renderNewsletterContent(
      db,
      newsletter,
      generatedAt,
      log,
      options.design,
      { forPreview: true },
    );
    return {
      subject: subjectFor(newsletter, items, generatedAt, wording),
      html: withoutPlaceholder(inlineAttachments(html, attachments)),
      items: items.map((item) => ({ title: item.title, kind: item.kind })),
    };
  } catch (err) {
    log.warn({ err }, `Couldn't preview newsletter "${newsletter.name}": ${describeSendFailure(err)}`);
    throw err;
  }
}

// Sends the next issue to one address only. Like the preview, it leaves no
// send-run behind, so History and missed-send catch-up are unaffected.
export async function sendTestNewsletter(
  db: Db,
  newsletterId: string,
  to: string,
  options: { log?: Logger } = {},
): Promise<{ messageId: string }> {
  const log = (options.log ?? defaultLogger).child({ newsletterId, trigger: "test" });
  const newsletter = await loadNewsletter(db, newsletterId);
  const sender = await loadSender(db, newsletter);
  try {
    const generatedAt = new Date();
    const { html, text, attachments, items, wording } = await renderNewsletterContent(db, newsletter, generatedAt, log);
    const result = await sendEmail(sender.credentials, {
      from: sender.from,
      to,
      subject: `[Test] ${subjectFor(newsletter, items, generatedAt, wording)}`,
      ...(sender.replyTo && { replyTo: sender.replyTo }),
      ...personalise({ html, text }, unsubscribeOrigin(), NOT_A_RECIPIENT),
      attachments,
    });
    log.info({ items: items.length }, `Sent a test of "${newsletter.name}" to ${to}`);
    return { messageId: result.messageId };
  } catch (err) {
    log.warn({ err }, `Couldn't send a test of "${newsletter.name}" to ${to}: ${describeSendFailure(err)}`);
    throw err;
  }
}

async function executeRun(
  db: Db,
  newsletterId: string,
  trigger: SendTrigger,
  baseLog: Logger,
  context: RunContext,
): Promise<{ sendRunId: string }> {
  const startedAt = Date.now();
  const newsletter = await loadNewsletter(db, newsletterId);
  context.name = newsletter.name;
  const sender = await loadSender(db, newsletter);

  const runningRuns = await db
    .select()
    .from(sendRuns)
    .where(and(eq(sendRuns.newsletterId, newsletterId), eq(sendRuns.status, "running")));
  if (runningRuns.length > 0) {
    throw new SendAlreadyRunningError();
  }

  const [sendRun] = await db
    .insert(sendRuns)
    .values({ newsletterId, status: "running", startedAt: new Date() })
    .returning();
  const sendRunId = sendRun!.id;
  context.sendRunId = sendRunId;
  const log = baseLog.child({ sendRunId });
  log.info(`Sending newsletter "${newsletter.name}"`);

  try {
    const generatedAt = new Date();
    const { html, text, attachments, items, wording } = await renderNewsletterContent(db, newsletter, generatedAt, log);
    const subject = subjectFor(newsletter, items, generatedAt, wording);

    // "Nothing new" means nothing added in the lookback window; a custom
    // template's empty-section fallback content doesn't count. Send now
    // always sends, since someone asked for it explicitly. The skipped run
    // keeps its startedAt, so missed-send catch-up treats it as handled.
    if (items.length === 0 && newsletter.skipWhenEmpty && trigger !== "manual") {
      await db
        .update(sendRuns)
        .set({ status: "skipped", finishedAt: new Date(), itemsSnapshot: [], itemCountIncluded: 0, recipientCount: 0 })
        .where(eq(sendRuns.id, sendRunId));
      log.info(
        { status: "skipped", durationMs: Date.now() - startedAt },
        `Skipped "${newsletter.name}": nothing new in the last ${newsletter.lookbackDays} days`,
      );
      return { sendRunId };
    }

    // Persisted as soon as rendering succeeds, independent of whether the
    // send-loop below ends up sent/partial_failure/failed for individual
    // recipients — "what was sent" is meaningful even if delivery to some
    // (or all) recipients later failed.
    await db
      .update(sendRuns)
      .set({
        itemsSnapshot: items.map((item) => ({ title: item.title, kind: item.kind })),
        renderedHtml: html,
        subject,
      })
      .where(eq(sendRuns.id, sendRunId));
    await keepAttachmentsForLatestSend(db, newsletterId, sendRunId, attachments);

    const recipientRows = await resolveRecipients(db, newsletterId);
    // Inactive people are left out quietly, as always. Anyone who
    // unsubscribed themselves (#383) is recorded as skipped, so the send's
    // history says why they didn't get it.
    const activeRecipients = recipientRows.filter((recipient) => recipient.isActive && !recipient.unsubscribedAt);
    const unsubscribed = recipientRows.filter((recipient) => recipient.isActive && recipient.unsubscribedAt);
    const origin = unsubscribeOrigin();
    if (activeRecipients.length > 0) warnAboutUnsubscribing(log, newsletter.name, origin, sender.unsubscribeReply);
    // Recorded before sending, so a send interrupted partway (see
    // interrupted-sends.ts) can still say how many it was meant to reach.
    await db
      .update(sendRuns)
      .set({ itemCountIncluded: items.length, recipientCount: activeRecipients.length })
      .where(eq(sendRuns.id, sendRunId));

    let sentCount = 0;
    let failedCount = 0;

    if (unsubscribed.length > 0) {
      await db.insert(sendRunRecipientResults).values(
        unsubscribed.map((recipient) => ({ sendRunId, recipientId: recipient.id, status: "skipped_unsubscribed" as const })),
      );
    }

    for (const recipient of activeRecipients) {
      try {
        const result = await sendEmail(sender.credentials, {
          from: sender.from,
          to: recipient.email,
          subject,
          ...(sender.replyTo && { replyTo: sender.replyTo }),
          ...personalise({ html, text }, origin, recipient.unsubscribeToken, sender.unsubscribeReply),
          attachments,
        });
        await db.insert(sendRunRecipientResults).values({
          sendRunId,
          recipientId: recipient.id,
          status: "sent",
          providerMessageId: result.messageId,
        });
        sentCount++;
      } catch (err) {
        log.warn({ err, recipientId: recipient.id }, `Couldn't deliver "${newsletter.name}" to ${recipient.email}`);
        await db.insert(sendRunRecipientResults).values({
          sendRunId,
          recipientId: recipient.id,
          status: "failed",
          error: err instanceof Error ? err.message : "Unknown error",
        });
        failedCount++;
      }
    }

    const finalStatus =
      failedCount === 0 ? "success" : sentCount === 0 && failedCount > 0 ? "failed" : "partial_failure";

    await db
      .update(sendRuns)
      .set({
        status: finalStatus,
        finishedAt: new Date(),
        itemCountIncluded: items.length,
        recipientCount: activeRecipients.length,
      })
      .where(eq(sendRuns.id, sendRunId));

    const summary = {
      status: finalStatus,
      sent: sentCount,
      failed: failedCount,
      items: items.length,
      durationMs: Date.now() - startedAt,
    };
    const total = activeRecipients.length;
    const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;
    if (total === 0) {
      log.warn(summary, `Newsletter "${newsletter.name}" has no active recipients, so nothing was sent`);
    } else if (finalStatus === "success") {
      log.info(summary, `Sent "${newsletter.name}" to ${plural(sentCount, "recipient")} (${plural(items.length, "item")})`);
    } else if (finalStatus === "partial_failure") {
      log.warn(summary, `Sent "${newsletter.name}" to ${sentCount} of ${total} recipients; ${failedCount} failed`);
    } else {
      log.error(summary, `Couldn't deliver "${newsletter.name}" to any of its ${plural(total, "recipient")}`);
    }

    if (trigger !== "manual" && total > 0 && finalStatus !== "success") {
      await sendFailureAlert(
        db,
        {
          kind: finalStatus === "failed" ? "failed" : "partial_failure",
          newsletterId,
          newsletterName: newsletter.name,
          trigger,
          reason:
            finalStatus === "failed"
              ? `It couldn't be delivered to any of its ${plural(total, "recipient")}.`
              : `It reached ${sentCount} of ${total} recipients; ${failedCount} failed.`,
          sendRunId,
        },
        log,
      );
    }

    return { sendRunId };
  } catch (err) {
    await db
      .update(sendRuns)
      .set({
        status: "failed",
        finishedAt: new Date(),
        error: err instanceof Error ? err.message : "Unknown error",
      })
      .where(eq(sendRuns.id, sendRunId));
    throw err;
  }
}
