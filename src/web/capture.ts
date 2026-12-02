import type { Note } from "../server/notes";

// The capture screen's decisions, kept apart from React so they can be tested without a DOM.
export type { Note };

/** The capture key is `n`, and it never fires while a text field has focus or a modifier is held. */
export function isCaptureKey(e: {
  key: string;
  ctrlKey: boolean;
  metaKey: boolean;
  altKey: boolean;
  isComposing?: boolean;
  target: unknown;
}): boolean {
  if (e.key !== "n" || e.ctrlKey || e.metaKey || e.altKey || e.isComposing) return false;
  const target = (e.target ?? {}) as { tagName?: unknown; isContentEditable?: unknown };
  const tag = typeof target.tagName === "string" ? target.tagName.toUpperCase() : "";
  return !["INPUT", "TEXTAREA", "SELECT"].includes(tag) && target.isContentEditable !== true;
}

/** `sent` is the text of the save in flight; saving means `sent !== null`. */
export type CaptureState = { note: Note | null; text: string; sent: string | null; error: string | null };

export type CaptureAction =
  | { type: "typed"; text: string }
  | { type: "loaded"; note: Note }
  | { type: "submitted" }
  | { type: "saved"; note: Note }
  | { type: "failed"; error: string };

export const initialCapture: CaptureState = { note: null, text: "", sent: null, error: null };

export function capture(state: CaptureState, action: CaptureAction): CaptureState {
  switch (action.type) {
    case "typed":
      return { ...state, text: action.text };
    case "loaded":
      return { ...state, note: action.note };
    case "submitted":
      // One save at a time, so an older reply can never overwrite a newer note.
      return state.sent !== null ? state : { ...state, sent: state.text, error: null };
    case "saved":
      // The note is what the server returned. Text typed during the save is kept.
      return { ...state, note: action.note, text: state.text === state.sent ? "" : state.text, sent: null, error: null };
    case "failed":
      // The typed text stays, so nothing is lost.
      return { ...state, sent: null, error: action.error };
  }
}

/**
 * Loads (or, with a POST `init`, saves to) today's note. Never throws: failures come back as `{ ok: false }`.
 * A reply without the server's own `{ error }` (no network, or the dev proxy's bare 500 when the API is down)
 * means the app's server did not answer, and says so.
 */
export async function requestNote(
  init?: RequestInit,
): Promise<{ ok: true; note: Note } | { ok: false; error: string }> {
  const res = await fetch("/api/notes/today", init).catch(() => null);
  const body = await res?.json().catch(() => null);
  if (res?.ok && body) return { ok: true, note: body as Note };
  return { ok: false, error: typeof body?.error === "string" ? body.error : "Could not reach the app" };
}
