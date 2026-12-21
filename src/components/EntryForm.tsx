"use client";
import { useEffect, useRef, useState } from "react";
import { api, ApiError, message, savedText } from "@/lib/api";
import { approveNeeds, dayLabel, emptyEntry, NO_AUTHOR, sameEntry, usedBefore } from "@/lib/month";
import type { Entry, MonthData } from "@/lib/types";

/** One day. The texts are kept in state exactly as typed and sent as they are. */
export default function EntryForm({ saved, data, edit, setEdit, nameTa, setNameTa, onSaved, reload, onStarted,
  busyWith }: {
  saved: Entry; data: MonthData; edit: Entry; setEdit: (e: Entry | null) => void;
  nameTa: string | null; setNameTa: (n: string | null) => void;
  onSaved: (month: string, entries: Entry[], sha: string) => void; reload: () => Promise<MonthData>;
  onStarted: () => void; busyWith: string | null;
}) {
  const [busy, setBusy] = useState("");
  const [note, setNote] = useState<{ bad: boolean; text: string } | null>(null);
  const [drafted, setDrafted] = useState(false);
  // an answer can come after another day was opened: it may not touch what is typed there
  const open = useRef(true);
  useEffect(() => {
    open.current = true;
    return () => { open.current = false; };
  }, []);

  const author = data.authors.find((a) => a.id === edit.author_id);
  const inFile = data.entries.some((e) => e.date === edit.date);
  const changed = !sameEntry(saved, edit);
  const locked = saved.approved;
  const needs = approveNeeds(edit, author?.name_ta ?? "");
  const twin = usedBefore(edit, data.entries, data.history);
  const set = (k: keyof Entry) => (e: { target: { value: string } }) =>
    setEdit({ ...edit, [k]: e.target.value });
  const bg = edit.background.trim();
  const swatch = data.styles.colours.find((c) => c.name.toLowerCase() === bg.toLowerCase())?.hex
    ?? (/^#[0-9a-f]{6}$/i.test(bg) ? bg : "transparent");

  async function run(name: string, what: () => Promise<string>) {
    setBusy(name);
    setNote(null);
    try {
      setNote({ bad: false, text: await what() });
    } catch (e) {
      setNote({ bad: true, text: message(e) });
    } finally {
      setBusy("");
    }
  }
  const save = (entry: Entry, ok: string) => run("save", async () => {
    const r = await api.saveEntry(entry, data.contentSha).catch(async (e) => {
      if (!(e instanceof ApiError) || e.status !== 409) throw e;
      // the month's file changed meanwhile: go on if this day is still as it was here
      const now = await reload();
      const other = now.entries.find((x) => x.date === entry.date) ?? emptyEntry(entry.date);
      if (!sameEntry(other, saved) && !sameEntry(other, entry) && !(open.current && confirm(
        `${dayLabel(entry.date)} was also changed somewhere else. Replace that version with yours?`))) {
        throw new Error("Not saved: this day was also changed somewhere else. Your text is still here.");
      }
      return api.saveEntry(entry, now.contentSha);
    });
    onSaved(entry.date.slice(0, 7), r.entries, r.sha);
    if (open.current) setEdit(null);
    setDrafted(false);
    return savedText(ok, r);
  });
  const draft = () => {
    if ((edit.meaning || edit.translation_en) &&
      !confirm("Replace the translation and meaning with a new draft?")) return;
    void run("draft", async () => {
      const d = await api.draft(edit.quote, author?.name_en ?? "", edit.source);
      if (open.current) setEdit({ ...edit, ...d });
      setDrafted(true);
      return "Draft ready. Read and correct it before you approve.";
    });
  };
  const saveName = () => run("name", async () => {
    const r = await api.saveAuthor({ id: edit.author_id, name_ta: nameTa ?? "" }, data.authorsSha)
      .catch(async (e) => {
        if (e instanceof ApiError && e.status === 409) await reload(); // the next try can work
        throw e;
      });
    await reload();
    if (open.current) setNameTa(null);
    return savedText("Author's name saved.", r);
  });
  const generate = () => run("create", async () => {
    await api.create(edit.date);
    onStarted();
    return "Started.";
  });

  return (
    <section className="card stack">
      <div className="row between">
        <h2>{dayLabel(edit.date, { weekday: "long", day: "numeric", month: "long" })}</h2>
        {locked ? <span className="badge approved">approved</span>
          : inFile && <span className="badge waiting">not approved</span>}
      </div>
      {note && <p role="alert" className={`note ${note.bad ? "bad" : "good"}`}>{note.text}</p>}
      {locked && <p className="soft">The texts are locked because you approved them. Unlock to change them.</p>}
      <fieldset disabled={busy !== ""} className="stack" style={{ border: 0, padding: 0, margin: 0 }}>
        <label>Quote (Tamil)
          <textarea className="ta" lang="ta" rows={3} spellCheck={false} disabled={locked}
            value={edit.quote} onChange={set("quote")} />
          <small>Shown exactly as you type it.</small></label>
        {twin && <p className="note bad">{twin}</p>}
        <div className="two">
          <label>Author
            <select disabled={locked} value={edit.author_id}
              onChange={(e) => { set("author_id")(e); setNameTa(null); }}>
              <option value="">Choose…</option>
              <option value={NO_AUTHOR}>No author</option>
              {data.authors.map((a) => <option key={a.id} value={a.id}>{a.name_en}</option>)}
            </select></label>
          <label>Source<input value={edit.source} onChange={set("source")} /></label>
        </div>
        {edit.author_id === NO_AUTHOR &&
          <p className="soft">No author line on the video or in the upload text.</p>}
        {author && (author.name_ta && nameTa === null
          ? <p className="row"><span className="ta">— {author.name_ta}</span>
            {!locked && <button type="button" onClick={() => setNameTa(author.name_ta)}>Change name</button>}</p>
          : <div className="note stack">
            <label>{author.name_en} in Tamil
              <input className="ta" lang="ta" value={nameTa ?? ""} onChange={(e) => setNameTa(e.target.value)} />
              <small>Shown under the quote. Type it once; it is kept for this author.</small></label>
            <div className="row">
              <button type="button" disabled={!nameTa?.trim() || nameTa === author.name_ta} onClick={saveName}>
                {busy === "name" ? "Saving…" : "Save name"}</button>
              {author.name_ta && <button type="button" onClick={() => setNameTa(null)}>Cancel</button>}
            </div></div>)}
        {!locked && <div className="row">
          <button type="button" disabled={!edit.quote.trim()} onClick={draft}>
            {busy === "draft" ? "Writing…" : "Draft with Gemini"}</button>
          <span className="soft">Writes a first translation and Tamil meaning for you to correct.</span></div>}
        {drafted && <p className="note">These two texts are Gemini&apos;s draft. You have not approved them yet.</p>}
        <label>English translation
          <textarea rows={2} disabled={locked} value={edit.translation_en} onChange={set("translation_en")} /></label>
        <label>Meaning (Tamil)
          <textarea className="ta" lang="ta" rows={3} spellCheck={false} disabled={locked}
            value={edit.meaning} onChange={set("meaning")} /></label>
        <div className="two">
          <label>Background
            <span className="row" style={{ flexWrap: "nowrap" }}>
              <input list="colours" placeholder="chosen for you" value={edit.background} onChange={set("background")} />
              <span className="swatch" style={{ flex: "none", background: swatch }} />
            </span>
            <datalist id="colours">{data.styles.colours.map((c) => <option key={c.name} value={c.name} />)}</datalist>
            <small>A colour from the list, or exact like #B5653B.</small></label>
          <label>Layout
            <select value={edit.layout} onChange={set("layout")}>
              <option value="">Chosen for you</option>
              {Object.keys(data.styles.layouts).map((l) =>
                <option key={l} value={l}>{l.replace(/_/g, " ")}</option>)}
            </select></label>
        </div>
        <label>Music
          <input placeholder="chosen for you" value={edit.music} onChange={set("music")} />
          <small>Describe the sound only, never an artist or song.</small></label>
        {!locked && needs.length > 0 && <p className="soft">To approve, add: {needs.join(", ")}.</p>}
        <div className="row">
          {locked ? <>
            <button type="button" className="main" disabled={changed || !!busyWith} onClick={generate}>
              Generate</button>
            <button type="button" disabled={!changed} onClick={() => save(edit, "Saved.")}>Save</button>
            <button type="button" onClick={() => save({ ...edit, approved: false },
              "Unlocked. Approve it again when you are done.")}>Unlock to edit</button>
          </> : <>
            <button type="button" className="main" disabled={needs.length > 0 || !!twin}
              onClick={() => save({ ...edit, approved: true }, "Approved and saved.")}>Approve and save</button>
            <button type="button" disabled={!changed} onClick={() => save(edit, "Saved.")}>Save</button>
          </>}
          {changed && <button type="button" onClick={() => setEdit(saved)}>Undo changes</button>}
          {busy === "save" && <span className="soft">Saving…</span>}
        </div>
        {locked && (changed || busyWith) && <p className="soft">{changed
          ? "Save your changes before you press Generate." : busyWith}</p>}
      </fieldset>
    </section>
  );
}
