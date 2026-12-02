import { expect, test } from "bun:test";
import { capture, initialCapture, isCaptureKey, requestNote, type CaptureState } from "./capture";

const key = (over: Partial<Parameters<typeof isCaptureKey>[0]> = {}) => ({
  key: "n",
  ctrlKey: false,
  metaKey: false,
  altKey: false,
  target: { tagName: "BODY" },
  ...over,
});

test("n opens capture, but never while a text field has focus or with a modifier", () => {
  expect(isCaptureKey(key())).toBe(true);
  expect(isCaptureKey(key({ target: { tagName: "INPUT" } }))).toBe(false);
  expect(isCaptureKey(key({ target: { tagName: "TEXTAREA" } }))).toBe(false);
  expect(isCaptureKey(key({ target: { tagName: "DIV", isContentEditable: true } }))).toBe(false);
  expect(isCaptureKey(key({ ctrlKey: true }))).toBe(false);
  expect(isCaptureKey(key({ key: "m" }))).toBe(false);
});

const note = (markdown: string) => ({ name: "2026-12-02", markdown });
const typed = (text: string): CaptureState => capture({ ...initialCapture, note: note("# 2026-12-02\n") }, { type: "typed", text });

test("a failed save keeps the typed text and shows the error", () => {
  const sending = capture(typed("a thought"), { type: "submitted" });
  const failed = capture(sending, { type: "failed", error: "disk full" });
  expect(failed.text).toBe("a thought");
  expect(failed.error).toBe("disk full");
  expect(failed.sent).toBeNull();
});

test("a save shows the note the server returned and clears the box", () => {
  const sending = capture(typed("a thought"), { type: "submitted" });
  const reply = note("# 2026-12-02\n\n- 09:05 a thought\n");
  const saved = capture(sending, { type: "saved", note: reply });
  expect(saved.note).toEqual(reply);
  expect(saved.text).toBe("");
  expect(saved.sent).toBeNull();
});

test("text typed while a save is in flight is kept, and a second submit waits", () => {
  const sending = capture(typed("a thought"), { type: "submitted" });
  const typing = capture(sending, { type: "typed", text: "next one" });
  expect(capture(typing, { type: "submitted" })).toBe(typing);
  const saved = capture(typing, { type: "saved", note: note("# 2026-12-02\n\n- 09:05 a thought\n") });
  expect(saved.text).toBe("next one");
});

test("a reply that is not OK is a failure, with the server's message or a plain one", async () => {
  const realFetch = globalThis.fetch;
  const replyWith = (make: () => Promise<Response>) => (globalThis.fetch = make as unknown as typeof fetch);
  try {
    replyWith(async () => Response.json(note("# 2026-12-02\n")));
    expect(await requestNote()).toEqual({ ok: true, note: note("# 2026-12-02\n") });
    replyWith(async () => Response.json({ error: "disk full" }, { status: 500 }));
    expect(await requestNote()).toEqual({ ok: false, error: "disk full" });
    // The dev proxy's bare 500 when the API server is down, and no network at all.
    replyWith(async () => new Response("", { status: 500 }));
    expect(await requestNote()).toEqual({ ok: false, error: "Could not reach the app" });
    replyWith(() => Promise.reject(new TypeError("fetch failed")));
    expect(await requestNote()).toEqual({ ok: false, error: "Could not reach the app" });
  } finally {
    globalThis.fetch = realFetch;
  }
});
