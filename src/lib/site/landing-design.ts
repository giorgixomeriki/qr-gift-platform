/**
 * "Create with this design" on the landing showcase: the chosen design rides
 * along in this tab's sessionStorage through /gift to the new draft's theme
 * step, which chooses it once (exactly as a tap would, saved the same way) and
 * forgets it. Nothing is sent anywhere; a missing or unknown value is ignored.
 */
const KEY = "qrs:landing-design";

export function rememberLandingDesign(id: string): void {
  try {
    sessionStorage.setItem(KEY, id);
  } catch {
    /* storage blocked: the theme step simply starts with its default */
  }
}

/** The design chosen on the landing, at most once per choice. */
export function takeLandingDesign(): string | null {
  try {
    const v = sessionStorage.getItem(KEY);
    sessionStorage.removeItem(KEY);
    return v;
  } catch {
    return null;
  }
}
