/**
 * Premium Product Experience flags (read on the server per request; no rebuild to switch).
 *
 * PERSONAL_STYLE_ENABLED=1 — senders may personalise type, signature, photo presentation and
 * the new closing scenes, and those choices are stored. While off, the pickers are hidden and
 * every design is stored in the form the previous release reads (custom-design.ts
 * legacyCompatibleDesign), so a rollback never meets a document it would reject.
 *
 * PREMIUM_EXPERIENCE_SINCE (ISO instant) — greetings activated at or after it (and every
 * draft/preview while it is set) get each world's recommended photo presentation and its
 * cinematic closing scene. Greetings activated earlier keep exactly what they were sent with.
 */
export function personalStyleEnabled(): boolean {
  return process.env.PERSONAL_STYLE_ENABLED === "1";
}

export function premiumExperienceSince(): Date | null {
  const raw = process.env.PREMIUM_EXPERIENCE_SINCE;
  if (!raw) return null;
  const d = new Date(raw);
  return Number.isNaN(d.getTime()) ? null : d;
}

/** Drafts/previews: on while the moment is set. Activated greetings: only those activated at or after it. */
export function premiumExperienceFor(activatedAt: Date | null): boolean {
  const since = premiumExperienceSince();
  if (!since) return false;
  return activatedAt === null || activatedAt.getTime() >= since.getTime();
}
