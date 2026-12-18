import { createHash, randomBytes } from "node:crypto";
import { type Db, sessions, users } from "@latestarr/db";
import { and, desc, eq, gt } from "drizzle-orm";
import { loadStoredAppSettings } from "../app-settings.js";

export const SESSION_COOKIE = "latestarr_session";


function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export interface CreatedSession {
  token: string;
  expiresAt: Date;
}

export interface SessionMeta {
  ip?: string;
  userAgent?: string;
}

export async function createSession(
  db: Db,
  userId: string,
  meta: SessionMeta = {},
): Promise<CreatedSession> {
  const token = randomBytes(32).toString("base64url");
  // How long is an App setting (#496), 30 days unless an admin changes it.
  // A change applies to sign-ins from then on, not ones already made.
  const expiresAt = new Date(Date.now() + loadStoredAppSettings(db).sessionDays * 24 * 60 * 60 * 1000);

  await db.insert(sessions).values({
    id: hashToken(token),
    userId,
    expiresAt,
    ip: meta.ip,
    userAgent: meta.userAgent,
    lastSeenAt: new Date(),
  });

  return { token, expiresAt };
}

export async function getSessionUser(db: Db, token: string) {
  const id = hashToken(token);
  const [row] = await db
    .select({ user: users, expiresAt: sessions.expiresAt, lastSeenAt: sessions.lastSeenAt })
    .from(sessions)
    .innerJoin(users, eq(sessions.userId, users.id))
    .where(eq(sessions.id, id));

  if (!row) return null;

  // A deactivated account's sessions stop working at once, not when they
  // expire.
  if (row.expiresAt.getTime() < Date.now() || !row.user.isActive) {
    await db.delete(sessions).where(eq(sessions.id, id));
    return null;
  }

  // "Last active" in the list of sign-ins only needs to be close, so it's
  // written at most every few minutes rather than on every request.
  const now = Date.now();
  if (!row.lastSeenAt || now - row.lastSeenAt.getTime() > LAST_SEEN_STEP_MS) {
    await db.update(sessions).set({ lastSeenAt: new Date(now) }).where(eq(sessions.id, id));
  }

  return row.user;
}

const LAST_SEEN_STEP_MS = 5 * 60 * 1000;

/**
 * The id a session is shown and signed out by in the profile (#496). The
 * stored id is a hash of the cookie; this is a hash of that, so the list
 * never hands out the key the sessions table is looked up by.
 */
function publicSessionId(storedId: string): string {
  return createHash("sha256").update(`session:${storedId}`).digest("base64url").slice(0, 22);
}

export interface SessionSummary {
  id: string;
  createdAt: Date;
  expiresAt: Date;
  lastSeenAt: Date | null;
  ip: string | null;
  userAgent: string | null;
  current: boolean;
}

/** A user's sessions that haven't expired, the one making the request first, then the most recently used. */
export async function listUserSessions(db: Db, userId: string, currentToken: string): Promise<SessionSummary[]> {
  const current = hashToken(currentToken);
  const rows = await db
    .select()
    .from(sessions)
    .where(and(eq(sessions.userId, userId), gt(sessions.expiresAt, new Date())))
    .orderBy(desc(sessions.lastSeenAt), desc(sessions.createdAt));
  return rows
    .map((row) => ({
      id: publicSessionId(row.id),
      createdAt: row.createdAt,
      expiresAt: row.expiresAt,
      lastSeenAt: row.lastSeenAt,
      ip: row.ip,
      userAgent: row.userAgent,
      current: row.id === current,
    }))
    .sort((a, b) => Number(b.current) - Number(a.current));
}

/**
 * Signs out one of the user's own sessions by the id the list showed.
 * Returns false when there's no such session for this user.
 */
export async function deleteUserSessionById(db: Db, userId: string, publicId: string): Promise<boolean> {
  const rows = await db.select({ id: sessions.id }).from(sessions).where(eq(sessions.userId, userId));
  const match = rows.find((row) => publicSessionId(row.id) === publicId);
  if (!match) return false;
  await db.delete(sessions).where(eq(sessions.id, match.id));
  return true;
}

export async function deleteSession(db: Db, token: string): Promise<void> {
  await db.delete(sessions).where(eq(sessions.id, hashToken(token)));
}

// Signs a user out everywhere, e.g. when an admin deactivates them or
// resets their password. `exceptToken` keeps the caller's own session.
export async function deleteUserSessions(db: Db, userId: string, exceptToken?: string): Promise<number> {
  const keep = exceptToken ? hashToken(exceptToken) : undefined;
  const rows = await db.select({ id: sessions.id }).from(sessions).where(eq(sessions.userId, userId));
  let deleted = 0;
  for (const row of rows) {
    if (row.id !== keep) {
      await db.delete(sessions).where(eq(sessions.id, row.id));
      deleted += 1;
    }
  }
  return deleted;
}
