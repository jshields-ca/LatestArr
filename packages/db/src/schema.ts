import { blob, sqliteTable, text, integer, primaryKey, uniqueIndex } from "drizzle-orm/sqlite-core";

const id = () =>
  text("id")
    .primaryKey()
    .$defaultFn(() => crypto.randomUUID());

const timestamps = {
  createdAt: integer("created_at", { mode: "timestamp" })
    .notNull()
    .$defaultFn(() => new Date()),
  updatedAt: integer("updated_at", { mode: "timestamp" })
    .notNull()
    .$defaultFn(() => new Date()),
};

export const users = sqliteTable("users", {
  id: id(),
  email: text("email").notNull().unique(),
  displayName: text("display_name").notNull(),
  passwordHash: text("password_hash"),
  role: text("role", { enum: ["admin", "editor", "viewer"] })
    .notNull()
    .default("admin"),
  isActive: integer("is_active", { mode: "boolean" }).notNull().default(true),
  // Set when an admin creates the account or resets its password: the
  // password is temporary, so the web app asks for a new one at sign-in.
  mustChangePassword: integer("must_change_password", { mode: "boolean" }).notNull().default(false),
  lastLoginAt: integer("last_login_at", { mode: "timestamp" }),
  // Settings that are only this person's (#496): theme, how dates are
  // shown, update notices. The server checks the shape (user-preferences.ts).
  preferences: text("preferences", { mode: "json" }).$type<Record<string, unknown>>(),
  ...timestamps,
});

export const oidcIdentities = sqliteTable(
  "oidc_identities",
  {
    id: id(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    issuer: text("issuer").notNull(),
    subject: text("subject").notNull(),
    providerLabel: text("provider_label"),
    linkedAt: integer("linked_at", { mode: "timestamp" })
      .notNull()
      .$defaultFn(() => new Date()),
  },
  (table) => ({
    issuerSubjectUnique: uniqueIndex("oidc_identities_issuer_subject_idx").on(
      table.issuer,
      table.subject,
    ),
  }),
);

export const sessions = sqliteTable("sessions", {
  id: text("id").primaryKey(),
  userId: text("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  createdAt: integer("created_at", { mode: "timestamp" })
    .notNull()
    .$defaultFn(() => new Date()),
  expiresAt: integer("expires_at", { mode: "timestamp" }).notNull(),
  ip: text("ip"),
  userAgent: text("user_agent"),
  // When the session was last used, to the nearest few minutes, for the
  // profile's list of sign-ins (#496).
  lastSeenAt: integer("last_seen_at", { mode: "timestamp" }),
});

// A "forgot password" email link. Only a hash of the token is stored, so
// the database alone can't be used to reset anyone's password. Each link
// works once, until expiresAt.
export const passwordResetTokens = sqliteTable("password_reset_tokens", {
  id: text("id").primaryKey(),
  userId: text("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  createdAt: integer("created_at", { mode: "timestamp" })
    .notNull()
    .$defaultFn(() => new Date()),
  expiresAt: integer("expires_at", { mode: "timestamp" }).notNull(),
});

// Security events recorded outside the server process (the recovery
// command run with `docker exec`), so they still reach the Logs page,
// which otherwise only sees the server's own log lines.
export const auditEvents = sqliteTable("audit_events", {
  id: id(),
  time: integer("time", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
  // A pino level: 30 info, 40 warn.
  level: integer("level").notNull().default(30),
  message: text("message").notNull(),
  detail: text("detail", { mode: "json" }).$type<Record<string, unknown>>(),
});

export const sourceConnections = sqliteTable("source_connections", {
  id: id(),
  name: text("name").notNull(),
  kind: text("kind").notNull(),
  baseUrl: text("base_url").notNull(),
  // The user-reachable address for this source, when it differs from
  // baseUrl (the address the adapter itself calls to fetch data) — e.g.
  // Tautulli's baseUrl is its own API host, not a Plex-watchable URL, and a
  // RomM/Plex baseUrl may be a Tailscale/LAN address unreachable by an
  // email recipient on another network. Nullable and optional: every
  // consumer (per-item deep links, the Media List block's empty-pool
  // "browse the library" fallback) falls back to baseUrl when this is
  // unset, so existing source connections are unaffected.
  publicUrl: text("public_url"),
  // Which sections show this source's "Where to watch" button, by content
  // kind (#540): Jellyfin can be turned off under Books when the books live
  // in BookOrbit. Null means every kind the newsletter reads from it, as
  // before. Applies to every newsletter; doesn't change what's read.
  watchKinds: text("watch_kinds", { mode: "json" }).$type<string[]>(),
  credentialsEncrypted: text("credentials_encrypted").notNull(),
  config: text("config", { mode: "json" }).$type<Record<string, unknown>>(),
  status: text("status", { enum: ["ok", "error", "unconfigured"] })
    .notNull()
    .default("unconfigured"),
  lastCheckedAt: integer("last_checked_at", { mode: "timestamp" }),
  lastError: text("last_error"),
  ...timestamps,
});

export const recipients = sqliteTable("recipients", {
  id: id(),
  email: text("email").notNull().unique(),
  displayName: text("display_name"),
  isActive: integer("is_active", { mode: "boolean" }).notNull().default(true),
  unsubscribeToken: text("unsubscribe_token")
    .notNull()
    .$defaultFn(() => crypto.randomUUID()),
  // When they unsubscribed (#383), from every newsletter: through their own
  // link, or marked by an editor when they asked another way (a reply, say).
  // Only they (from the link) or an admin can clear it. Separate from
  // isActive, which is an editor's pause.
  unsubscribedAt: integer("unsubscribed_at", { mode: "timestamp" }),
  // Who marked them unsubscribed, by name; null when they did it themselves.
  unsubscribedBy: text("unsubscribed_by"),
  createdAt: integer("created_at", { mode: "timestamp" })
    .notNull()
    .$defaultFn(() => new Date()),
});

export const recipientGroups = sqliteTable("recipient_groups", {
  id: id(),
  name: text("name").notNull(),
  description: text("description"),
});

export const recipientGroupMembers = sqliteTable(
  "recipient_group_members",
  {
    recipientId: text("recipient_id")
      .notNull()
      .references(() => recipients.id, { onDelete: "cascade" }),
    groupId: text("group_id")
      .notNull()
      .references(() => recipientGroups.id, { onDelete: "cascade" }),
  },
  (table) => ({
    pk: primaryKey({ columns: [table.recipientId, table.groupId] }),
  }),
);

// Addresses whose owner unsubscribed (#383), kept when their recipient is
// deleted, so adding the address again (by hand, a file, or Import users)
// doesn't sign them back up. Only a SHA-256 of the lowercased address is
// kept: enough to recognise it, not to read it back.
// apps/server/src/mailer/unsubscribe-list.ts.
export const unsubscribedAddresses = sqliteTable("unsubscribed_addresses", {
  addressHash: text("address_hash").primaryKey(),
  unsubscribedAt: integer("unsubscribed_at", { mode: "timestamp" }).notNull(),
  // Who marked it, as on recipients; null when they did it themselves.
  unsubscribedBy: text("unsubscribed_by"),
});

// What the latest recipient import changed (#288), so Undo can reverse
// exactly that: see apps/server/src/http/routes/recipient-import.ts. Only
// the latest is kept; an import replaces the one before.
export const recipientImports = sqliteTable("recipient_imports", {
  id: id(),
  createdBy: text("created_by").references(() => users.id, { onDelete: "set null" }),
  createdAt: integer("created_at", { mode: "timestamp" })
    .notNull()
    .$defaultFn(() => new Date()),
  changes: text("changes", { mode: "json" }).$type<Record<string, unknown>>().notNull(),
  undoneAt: integer("undone_at", { mode: "timestamp" }),
});

export const templates = sqliteTable("templates", {
  id: id(),
  name: text("name").notNull(),
  // "design": rendered from `settings` (colours, layout, sections; see
  // apps/server/src/render/design.ts). "code": rendered from compiledMjml,
  // hand-written MJML (including templates from the old drag-and-drop
  // editor), with `settings` supplying only its intro, footer note, and
  // buttons.
  mode: text("mode", { enum: ["design", "code"] }).notNull().default("code"),
  settings: text("settings", { mode: "json" }).$type<Record<string, unknown>>(),
  compiledMjml: text("compiled_mjml"),
  createdBy: text("created_by").references(() => users.id),
  ...timestamps,
});

// Images uploaded for designs (a logo, #302), referenced by id from a
// template's settings. Stored already cleaned up (re-encoded, metadata
// removed), and embedded in each email as an inline attachment. An image
// no design uses any more is removed (see pruneUnusedDesignImages).
export const designImages = sqliteTable("design_images", {
  id: id(),
  contentType: text("content_type").notNull(),
  width: integer("width").notNull(),
  height: integer("height").notNull(),
  content: blob("content", { mode: "buffer" }).notNull(),
  createdBy: text("created_by").references(() => users.id, { onDelete: "set null" }),
  createdAt: integer("created_at", { mode: "timestamp" })
    .notNull()
    .$defaultFn(() => new Date()),
});

export const smtpProfiles = sqliteTable("smtp_profiles", {
  id: id(),
  name: text("name").notNull(),
  host: text("host").notNull(),
  port: integer("port").notNull(),
  secure: integer("secure", { mode: "boolean" }).notNull().default(true),
  authUserEncrypted: text("auth_user_encrypted"),
  authPassEncrypted: text("auth_pass_encrypted"),
  defaultFromName: text("default_from_name").notNull(),
  defaultFromEmail: text("default_from_email").notNull(),
  // Whether a newsletter may send from an address outside this server's own
  // domain (the domain of defaultFromEmail) (#491). Off by default: a From
  // at another domain fails SPF/DKIM alignment, and lets a newsletter pose
  // as someone else. Some relays (a home Postfix, say) really can.
  allowAnyFrom: integer("allow_any_from", { mode: "boolean" }).notNull().default(false),
});

export const newsletters = sqliteTable("newsletters", {
  id: id(),
  name: text("name").notNull(),
  templateId: text("template_id").references(() => templates.id),
  smtpProfileId: text("smtp_profile_id").references(() => smtpProfiles.id),
  senderIdentity: text("sender_identity", { mode: "json" }).$type<{
    fromName?: string;
    fromEmail?: string;
    replyTo?: string;
  }>(),
  subjectTemplate: text("subject_template").notNull().default(""),
  scheduleCron: text("schedule_cron").notNull(),
  timezone: text("timezone").notNull().default("UTC"),
  isEnabled: integer("is_enabled", { mode: "boolean" }).notNull().default(true),
  lookbackDays: integer("lookback_days").notNull().default(7),
  // Scheduled and catch-up sends with nothing new in the lookback window
  // are recorded as "skipped" instead of emailing an empty issue. The
  // column defaults to false so existing newsletters keep sending as
  // before; the create route turns it on for new ones.
  skipWhenEmpty: integer("skip_when_empty", { mode: "boolean" }).notNull().default(false),
  // List an item once when two servers over the same files both have it,
  // matched on IMDb, TMDB, TVDB or ISBN (#392). Off, so nobody's list
  // changes unless they ask.
  showOnceAcrossServers: integer("show_once_across_servers", { mode: "boolean" }).notNull().default(false),
  // No longer used: the font, intro, footer note, and buttons now belong to
  // the design (templates.settings.content). Kept for one release so an
  // upgrade can be rolled back; apps/server/src/render/
  // migrate-content-into-designs.ts copied them across. Drop them in a
  // later release.
  emailFont: text("email_font").notNull().default("ubuntu"),
  introText: text("intro_text"),
  footerNote: text("footer_note"),
  ctas: text("ctas", { mode: "json" }).$type<{ label: string; url: string }[]>(),
  ...timestamps,
});

export const newsletterSources = sqliteTable(
  "newsletter_sources",
  {
    newsletterId: text("newsletter_id")
      .notNull()
      .references(() => newsletters.id, { onDelete: "cascade" }),
    sourceConnectionId: text("source_connection_id")
      .notNull()
      .references(() => sourceConnections.id, { onDelete: "cascade" }),
    mediaTypeFilter: text("media_type_filter", { mode: "json" }).$type<string[]>(),
    libraryFilter: text("library_filter", { mode: "json" }).$type<string[]>(),
  },
  (table) => ({
    pk: primaryKey({ columns: [table.newsletterId, table.sourceConnectionId] }),
  }),
);

export const newsletterRecipientGroups = sqliteTable(
  "newsletter_recipient_groups",
  {
    newsletterId: text("newsletter_id")
      .notNull()
      .references(() => newsletters.id, { onDelete: "cascade" }),
    groupId: text("group_id")
      .notNull()
      .references(() => recipientGroups.id, { onDelete: "cascade" }),
  },
  (table) => ({
    pk: primaryKey({ columns: [table.newsletterId, table.groupId] }),
  }),
);

export const sendRuns = sqliteTable("send_runs", {
  id: id(),
  newsletterId: text("newsletter_id")
    .notNull()
    .references(() => newsletters.id, { onDelete: "cascade" }),
  status: text("status", {
    enum: ["pending", "running", "success", "partial_failure", "failed", "skipped"],
  })
    .notNull()
    .default("pending"),
  startedAt: integer("started_at", { mode: "timestamp" }),
  finishedAt: integer("finished_at", { mode: "timestamp" }),
  itemCountIncluded: integer("item_count_included").notNull().default(0),
  recipientCount: integer("recipient_count").notNull().default(0),
  error: text("error"),
  // A lightweight snapshot of what was actually included — title/kind
  // only, not the full NewItem shape — set once rendering succeeds, even
  // if the send itself later fails partway through recipients. Null for
  // any send-run from before this column existed, and for one that failed
  // before rendering got far enough to produce content.
  itemsSnapshot: text("items_snapshot", { mode: "json" }).$type<{ title: string; kind: string }[]>(),
  // The actual rendered HTML sent, so "what did this newsletter look
  // like" doesn't require re-rendering (which could differ from what was
  // actually sent if templates/sources changed since). Same
  // set-once-rendering-succeeds timing as itemsSnapshot. Stored inline
  // rather than as a file — newsletter HTML is a few KB to at most a few
  // hundred KB with embedded images stripped to CID refs (the images
  // themselves are sent as attachments, not inlined into this column) —
  // not large enough to justify separate blob storage.
  renderedHtml: text("rendered_html"),
  // The subject it went out with, stored with renderedHtml so "Send to the
  // rest" (#283) can send the same email. Null for sends from before 0.12.
  subject: text("subject"),
  // When someone last used "Send to the rest" on this send.
  restSentAt: integer("rest_sent_at", { mode: "timestamp" }),
});

// The images embedded in a send (posters, as cid: attachments), so "Send to
// the rest" (#283) can send the same email later. Kept only for each
// newsletter's latest send: they're removed when the next send renders.
export const sendRunAttachments = sqliteTable("send_run_attachments", {
  id: id(),
  sendRunId: text("send_run_id")
    .notNull()
    .references(() => sendRuns.id, { onDelete: "cascade" }),
  cid: text("cid").notNull(),
  filename: text("filename").notNull(),
  contentType: text("content_type").notNull(),
  content: blob("content", { mode: "buffer" }).notNull(),
});

export const sendRunRecipientResults = sqliteTable("send_run_recipient_results", {
  id: id(),
  sendRunId: text("send_run_id")
    .notNull()
    .references(() => sendRuns.id, { onDelete: "cascade" }),
  recipientId: text("recipient_id")
    .notNull()
    .references(() => recipients.id, { onDelete: "cascade" }),
  status: text("status", {
    enum: ["sent", "bounced", "failed", "skipped_unsubscribed"],
  }).notNull(),
  providerMessageId: text("provider_message_id"),
  error: text("error"),
});

export const settings = sqliteTable("settings", {
  key: text("key").primaryKey(),
  value: text("value", { mode: "json" }).$type<unknown>(),
});
