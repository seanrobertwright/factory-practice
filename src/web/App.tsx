import { useEffect, useReducer, useRef, type FormEvent } from "react";
import { capture, initialCapture, isCaptureKey, requestNote } from "./capture";

// The home screen: today's daily note with the capture box. Press `n` to capture, Enter to save.
export function App() {
  const [state, dispatch] = useReducer(capture, initialCapture);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    requestNote().then((r) => dispatch(r.ok ? { type: "loaded", note: r.note } : { type: "failed", error: r.error }));
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (!isCaptureKey(e)) return;
      e.preventDefault(); // focus the box without typing the `n`
      inputRef.current?.focus();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  async function save(e: FormEvent) {
    e.preventDefault();
    if (state.sent !== null) return;
    dispatch({ type: "submitted" });
    const r = await requestNote({
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text: state.text }),
    });
    dispatch(r.ok ? { type: "saved", note: r.note } : { type: "failed", error: r.error });
  }

  return (
    <main style={{ fontFamily: "system-ui, sans-serif", maxWidth: 640, margin: "2rem auto", padding: "0 1rem" }}>
      <form onSubmit={save}>
        <input
          ref={inputRef}
          type="text"
          aria-label="Capture"
          placeholder="Press n to capture · Enter to save"
          value={state.text}
          onChange={(e) => dispatch({ type: "typed", text: e.target.value })}
          style={{ width: "100%", boxSizing: "border-box", padding: "0.5rem", fontSize: "1rem" }}
        />
      </form>
      {state.error && (
        <p role="alert" style={{ color: "#b00020" }}>
          {state.error}
        </p>
      )}
      {state.note && <pre style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>{state.note.markdown}</pre>}
    </main>
  );
}
