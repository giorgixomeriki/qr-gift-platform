/** Shared by access.ts and draft-session.ts (kept apart so neither imports the other's module for a class). */
export class InvalidEditTokenError extends Error {
  constructor(message = "Invalid or expired edit access") {
    super(message);
    this.name = "InvalidEditTokenError";
  }
}

/** The message every refused edit of an expired draft carries; the client keys its notice on it. */
export const DRAFT_EXPIRED_MESSAGE = "DRAFT_EXPIRED";

/**
 * The presented token is no longer this draft's token: the draft expired and
 * was cleared (possibly re-started by the next customer), or an admin
 * released it. For the sender holding that old session this is the same
 * outcome as DraftExpiredError ("your draft is gone, start again").
 */
export class StaleDraftSessionError extends InvalidEditTokenError {
  constructor() {
    super("Edit token does not match");
    this.name = "StaleDraftSessionError";
  }
}

/** The physical draft expired for inactivity (migrations/0038). Still an InvalidEditTokenError for older handlers. */
export class DraftExpiredError extends InvalidEditTokenError {
  constructor() {
    super(DRAFT_EXPIRED_MESSAGE);
    this.name = "DraftExpiredError";
  }
}
