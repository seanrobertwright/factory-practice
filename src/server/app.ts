import { Hono } from "hono";
import type { Database } from "bun:sqlite";
import { countEvents } from "./db";
import { appendCapture, readDailyNote } from "./notes";

// The API. Every route the UI calls lives under /api. /health answers once the app can serve.
// The server's clock decides which day is "today"; the browser never sends a date or a file name.
export function createApp(db: Database, opts: { notesDir: string; now?: () => Date }): Hono {
  const now = opts.now ?? (() => new Date());
  const app = new Hono();
  app.get("/health", (c) => c.text("ok"));
  app.get("/api/events/count", (c) => c.json(countEvents(db)));

  app.get("/api/notes/today", (c) => c.json(readDailyNote(opts.notesDir, now())));
  app.post("/api/notes/today", async (c) => {
    const body = await c.req.json().catch(() => null);
    const text = typeof body?.text === "string" ? body.text.trim() : "";
    // The one place that owns the empty-capture rule: nothing is written.
    if (!text) return c.json({ error: "Nothing to capture" }, 400);
    return c.json(appendCapture(opts.notesDir, text, now()));
  });

  // Every failure answers with the same { error } shape, which the UI shows.
  app.onError((err, c) => {
    console.error(err);
    return c.json({ error: `Something went wrong on the server: ${err.message}` }, 500);
  });
  return app;
}
