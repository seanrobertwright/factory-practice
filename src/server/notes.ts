import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

// The only code that touches the notes folder. Notes are markdown files and the source of truth.
// The app never rewrites or truncates a note: it creates a file or appends to one.

export type Note = { name: string; markdown: string };

const pad = (n: number) => String(n).padStart(2, "0");

/** Today's daily note name, `YYYY-MM-DD`, from the LOCAL date (never UTC). */
export function dailyNoteName(now: Date): string {
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

/** The daily note for `now`. A day with no file yet reads as just its heading; reading never writes. */
export function readDailyNote(notesDir: string, now: Date): Note {
  const name = dailyNoteName(now);
  const path = join(notesDir, `${name}.md`);
  return { name, markdown: existsSync(path) ? readFileSync(path, "utf-8") : `# ${name}\n` };
}

/** Appends one `- HH:MM <text>` line to the daily note for `now`, creating the file if needed. */
export function appendCapture(notesDir: string, text: string, now: Date): Note {
  const name = dailyNoteName(now);
  const path = join(notesDir, `${name}.md`);
  // A capture is one line, whoever calls this.
  const line = `- ${pad(now.getHours())}:${pad(now.getMinutes())} ${text.replace(/\s*[\r\n]+\s*/g, " ")}\n`;
  if (existsSync(path)) {
    // If the owner edited the file and left no final newline, start the capture on its own line.
    const endsInNewline = readFileSync(path, "utf-8").endsWith("\n");
    appendFileSync(path, endsInNewline ? line : `\n${line}`);
  } else {
    mkdirSync(notesDir, { recursive: true });
    writeFileSync(path, `# ${name}\n\n${line}`, { flag: "wx" });
  }
  return { name, markdown: readFileSync(path, "utf-8") };
}
