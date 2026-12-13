/**
 * Single source of truth for the product name and marketing copy.
 *
 * Renaming the app should only need this file plus the two static entry points
 * that cannot import it: `index.html` and `public/manifest.webmanifest`.
 *
 * Note: localStorage keys in `core/persistence.ts` intentionally keep their
 * historical `deskspace.*` names so layouts saved before the rename still load.
 */
export const APP_NAME = "Kerf";
export const APP_WORDMARK = "KERF";
export const APP_TAGLINE = "Know it fits before you buy it.";

/** Used in <title> tags and the app sheet header. */
export const APP_SUBTITLE = "3D Desk Setup & Fit Planner";

export const APP_DESCRIPTION =
  "Plan your desk setup in interactive 3D before you buy or rearrange. Enter exact centimetre dimensions, place generic peripherals, and spot overlaps or overhangs instantly.";

/** Prefix for downloaded PNGs (plan sheet, hero poster, share image). */
export const APP_FILE_PREFIX = "kerf";
