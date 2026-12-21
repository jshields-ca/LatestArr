import { encrypt } from "@latestarr/crypto";
import { type Db, sourceConnections } from "@latestarr/db";
import { eq } from "drizzle-orm";
import type { Logger } from "../logger.js";
import { getEncryptionKey } from "../secrets.js";

/**
 * Saves a source's credentials when its adapter had to change them: Pley's
 * OAuth refresh tokens each work once, so the new ones must be kept for the
 * next use (#526). Passed to adapters as SourceConnectionConfig.saveCredentials.
 */
export function credentialSaver(db: Db, sourceId: string, log?: Pick<Logger, "warn">) {
  return async (credentials: Record<string, string>): Promise<void> => {
    try {
      await db
        .update(sourceConnections)
        .set({ credentialsEncrypted: encrypt(JSON.stringify(credentials), getEncryptionKey()) })
        .where(eq(sourceConnections.id, sourceId));
    } catch (err) {
      log?.warn({ err, sourceId }, "Couldn't save a source's renewed sign-in: it will need signing in again after a restart");
      throw err;
    }
  };
}
