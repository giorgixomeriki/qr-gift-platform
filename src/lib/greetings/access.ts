import "server-only";
import { eq } from "drizzle-orm";
import { withPublicContext } from "@/db/client";
import { greetings } from "@/db/schema";
import { verifyEditToken } from "@/lib/security/edit-token";
import { InvalidEditTokenError } from "./edit-errors";
import { checkDraftSession } from "./draft-session";

export { InvalidEditTokenError, DraftExpiredError, DRAFT_EXPIRED_MESSAGE } from "./edit-errors";

/**
 * Verifies a presented sender edit token against the greeting it claims to
 * unlock. Reads via withPublicContext first (DRAFT/ACTIVE greeting metadata,
 * including edit_token_hash, is publicly SELECT-able — see
 * migrations/0001's greetings_select policy) purely to fetch the hash to
 * compare against; this is NOT itself an authorization grant.
 *
 * Then the draft-session guard (migrations/0038) runs without recording
 * activity: an abandoned physical draft is expired here (DraftExpiredError)
 * rather than handed back. A check is not an edit, so it never keeps a draft
 * alive. Writes go through withDraftSession (lib/greetings/draft-session.ts),
 * which re-checks under a row lock in the writing transaction.
 */
export async function verifyGreetingEditAccess(greetingId: string, presentedToken: string) {
  const [greeting] = await withPublicContext((tx) =>
    tx.select().from(greetings).where(eq(greetings.id, greetingId)).limit(1),
  );
  if (!greeting) throw new InvalidEditTokenError("Greeting not found");
  if (!verifyEditToken(presentedToken, greeting.editTokenHash)) {
    throw new InvalidEditTokenError("Edit token does not match");
  }
  if (greeting.status !== "DRAFT") {
    throw new InvalidEditTokenError("Greeting is no longer editable");
  }
  await checkDraftSession(greetingId, presentedToken, { touch: false });
  return greeting;
}
