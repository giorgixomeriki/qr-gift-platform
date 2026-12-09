"use client";

/**
 * The message as typed, kept on the device until the server has it. Phones
 * discard background tabs freely — a sender who switches to Photos or a chat
 * to copy a line can come back to a reloaded page; what they typed must
 * still be there. Cleared once the message is saved (MessageStep).
 */
/**
 * Keys are per draft SESSION (backupKey = greeting id + when this draft was
 * started), not per greeting: an expired or released draft's greeting row is
 * reused by the next customer, and on a shared phone the previous customer's
 * text must never come back into a fresh draft.
 */
const draftKey = (backupKey: string) => `qrs:message:${backupKey}`;
export function readMessageBackup(backupKey: string): string | null {
  try {
    return window.localStorage.getItem(draftKey(backupKey));
  } catch {
    return null;
  }
}
export function writeMessageBackup(backupKey: string, value: string) {
  try {
    window.localStorage.setItem(draftKey(backupKey), value);
  } catch {
    /* storage unavailable (private mode, quota): the server copy still saves on Continue */
  }
}
export function clearMessageBackup(backupKey: string) {
  try {
    window.localStorage.removeItem(draftKey(backupKey));
  } catch {
    /* ignore */
  }
}

/**
 * Removes this device's leftovers of earlier sessions of the same greeting
 * (message and design copies, including the pre-session-key format), keeping
 * only the current session's. Called when a wizard opens.
 */
export function pruneDraftBackups(greetingId: string, backupKey: string) {
  try {
    const keep = new Set([`qrs:message:${backupKey}`, `qrs:design:${backupKey}`]);
    const stale: string[] = [];
    for (let i = 0; i < window.localStorage.length; i++) {
      const k = window.localStorage.key(i);
      if (!k || keep.has(k)) continue;
      for (const prefix of ["qrs:message:", "qrs:design:"]) {
        if (k === prefix + greetingId || k.startsWith(prefix + greetingId + ".")) stale.push(k);
      }
    }
    for (const k of stale) window.localStorage.removeItem(k);
  } catch {
    /* storage unavailable */
  }
}
