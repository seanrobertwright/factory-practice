import { afterEach, beforeEach, expect, test } from "bun:test";
import { existsSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Database } from "bun:sqlite";
import { createApp } from "./app";
import { openDb, recordEvent } from "./db";

let dir: string;
let db: Database;
let notesDir: string;
// A fixed clock, so these tests cannot flake at midnight.
const now = () => new Date(2026, 11, 2, 9, 5);

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "app-test-"));
  db = openDb(join(dir, "app.db"));
  notesDir = join(dir, "notes");
});

afterEach(() => {
  db.close(); // close before deleting: Windows refuses to delete an open file
  rmSync(dir, { recursive: true, force: true });
});

test("health answers ok", async () => {
  const res = await createApp(db, { notesDir }).request("/health");
  expect(res.status).toBe(200);
  expect(await res.text()).toBe("ok");
});

test("events are counted by type, with zeros for types not seen", async () => {
  expect(await (await createApp(db, { notesDir }).request("/api/events/count")).json()).toEqual({ opened: 0 });
  recordEvent(db, "opened");
  recordEvent(db, "opened");
  expect(await (await createApp(db, { notesDir }).request("/api/events/count")).json()).toEqual({ opened: 2 });
});

const capture = (app: ReturnType<typeof createApp>, body: unknown) =>
  app.request("/api/notes/today", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });

test("a capture is still in today's note after a restart", async () => {
  expect((await capture(createApp(db, { notesDir, now }), { text: "a thought" })).status).toBe(200);
  const restarted = createApp(db, { notesDir, now });
  const note = await (await restarted.request("/api/notes/today")).json();
  expect(note.name).toBe("2026-12-02");
  expect(note.markdown).toContain("- 09:05 a thought");
});

test("an empty capture is refused and nothing is written", async () => {
  const res = await capture(createApp(db, { notesDir, now }), { text: "   " });
  expect(res.status).toBe(400);
  expect((await res.json()).error).toBeString();
  expect(existsSync(notesDir) ? readdirSync(notesDir) : []).toEqual([]);
});

test("a save that fails answers with an error", async () => {
  writeFileSync(notesDir, "not a folder"); // the notes folder cannot be created or written
  const res = await capture(createApp(db, { notesDir, now }), { text: "a thought" });
  expect(res.status).toBe(500);
  expect((await res.json()).error).toBeString();
});

test("stats prints the same format with no database at all", () => {
  const empty = mkdtempSync(join(tmpdir(), "stats-test-"));
  try {
    const p = Bun.spawnSync(["bun", "scripts/stats.ts"], { env: { ...process.env, DATA_DIR: empty }, stdout: "pipe" });
    expect(p.stdout.toString().trim()).toBe("opened 0");
  } finally {
    rmSync(empty, { recursive: true, force: true });
  }
});
