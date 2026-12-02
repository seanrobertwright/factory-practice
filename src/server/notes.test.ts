import { afterEach, beforeEach, expect, test } from "bun:test";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { appendCapture, readDailyNote } from "./notes";

let dir: string;
// Local-time constructor: 2 Dec 2026 at h:m in the test process's zone (bun test runs in UTC).
const at = (h: number, m: number) => new Date(2026, 11, 2, h, m);

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "notes-test-"));
});

afterEach(() => {
  rmSync(dir, { recursive: true, force: true });
});

test("the first capture creates today's note with its heading and one line", () => {
  const notesDir = join(dir, "notes");
  appendCapture(notesDir, "first thought", at(9, 5));
  expect(readFileSync(join(notesDir, "2026-12-02.md"), "utf-8")).toBe("# 2026-12-02\n\n- 09:05 first thought\n");
});

test("a second capture appends below the first, and the reply is the file on disk", () => {
  appendCapture(dir, "first thought", at(9, 5));
  const note = appendCapture(dir, "second thought", at(14, 30));
  const onDisk = readFileSync(join(dir, "2026-12-02.md"), "utf-8");
  expect(onDisk).toBe("# 2026-12-02\n\n- 09:05 first thought\n- 14:30 second thought\n");
  expect(note).toEqual({ name: "2026-12-02", markdown: onDisk });
});

test("a capture starts on its own line when the file was edited to end without a newline", () => {
  writeFileSync(join(dir, "2026-12-02.md"), "# 2026-12-02\n\nmy own words");
  appendCapture(dir, "a thought", at(9, 5));
  expect(readFileSync(join(dir, "2026-12-02.md"), "utf-8")).toBe("# 2026-12-02\n\nmy own words\n- 09:05 a thought\n");
});

test("a capture with line breaks is saved as one line", () => {
  appendCapture(dir, "one\r\n  two\n\nthree", at(9, 5));
  expect(readFileSync(join(dir, "2026-12-02.md"), "utf-8")).toBe("# 2026-12-02\n\n- 09:05 one two three\n");
});

test("reading a day with no note shows its heading and creates no file", () => {
  expect(readDailyNote(dir, at(9, 5))).toEqual({ name: "2026-12-02", markdown: "# 2026-12-02\n" });
  expect(existsSync(join(dir, "2026-12-02.md"))).toBe(false);
});

test("the note and its time follow the local clock, not UTC", () => {
  const zone = process.env.TZ;
  process.env.TZ = "America/New_York"; // 21:30 here on 2 Dec is already 3 Dec in UTC
  try {
    appendCapture(dir, "evening thought", at(21, 30));
  } finally {
    if (zone === undefined) delete process.env.TZ;
    else process.env.TZ = zone;
  }
  expect(readFileSync(join(dir, "2026-12-02.md"), "utf-8")).toBe("# 2026-12-02\n\n- 21:30 evening thought\n");
});
