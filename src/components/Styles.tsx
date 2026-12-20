"use client";
import { useState } from "react";
import { api, message, savedText } from "@/lib/api";
import type { MonthData } from "@/lib/types";

const COLOUR = /name:\s*"?([^,"}\n]+)"?\s*,\s*hex:\s*"(#[0-9a-fA-F]{6})"/g;

export default function Styles({ data, text, setText, reload }: {
  data: MonthData; text: string; setText: (t: string) => void; reload: () => Promise<unknown>;
}) {
  const [note, setNote] = useState<{ bad: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const changed = text !== data.stylesText;

  async function save() {
    setBusy(true);
    setNote(null);
    try {
      const r = await api.saveStyles(text, data.stylesSha);
      await reload();
      setNote({ bad: false, text: savedText("Saved. The next Short uses it.", r) });
    } catch (e) {
      setNote({ bad: true, text: message(e) });
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="card stack">
      <h2>Styles</h2>
      <p className="soft">Colours, layouts, music moods and defaults. Moods describe only the sound: never
        name an artist, film or song. The file is checked when you save, and a mistake is not saved.</p>
      <div className="row">{[...text.matchAll(COLOUR)].map((m, i) => <span key={i} className="row soft">
        <span className="swatch" style={{ background: m[2] }} />{m[1]}</span>)}</div>
      {note && <p role="alert" className={`note ${note.bad ? "bad" : "good"}`}>{note.text}</p>}
      <textarea className="code" aria-label="Styles file" rows={28} spellCheck={false} value={text}
        disabled={busy} onChange={(e) => setText(e.target.value)} />
      <div className="row">
        <button className="main" disabled={!changed || busy} onClick={save}>
          {busy ? "Saving…" : "Save styles"}</button>
        <button disabled={!changed || busy} onClick={() => setText(data.stylesText)}>Undo changes</button>
      </div>
    </section>
  );
}
