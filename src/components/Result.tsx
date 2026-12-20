"use client";
import { useEffect, useRef, useState } from "react";
import { api, message, savedText, videoUrl } from "@/lib/api";
import { TRIAL_DATE } from "@/lib/config";
import type { DayFiles, Mode } from "@/lib/types";
import { splitUploadText } from "@/lib/upload";

function Copy({ label, text }: { label: string; text: string }) {
  const [state, setState] = useState("Copy");
  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setState("Copied");
    } catch {
      setState("Could not copy");
    }
    setTimeout(() => setState("Copy"), 1500);
  }
  return (
    <div className="stack" style={{ gap: 4 }}>
      <div className="row between"><h3>{label}</h3>
        <button aria-label={`Copy ${label}`} onClick={copy}>{state}</button></div>
      <p className="ta text">{text}</p>
    </div>
  );
}

const NO_RERENDER: Record<NonNullable<DayFiles["no_rerender"]>, string> = {
  music: "Re-render is not possible: the saved music of this Short is gone (it is cleaned up after 7 days). " +
    "Regenerate fresh makes new music.",
  text: "Re-render is not possible: you changed the text after this Short was made. Press Generate on this " +
    "day, or Regenerate fresh. Both make new music.",
  entry: "This day is not approved now, so it cannot be made again. Approve it first.",
};

/** The finished Short of a day. Give it a `key` that changes when a run ends, so it reads again. */
export default function Result({ date, old, busyWith, ownColour, onStarted, offline, stamp = "" }: {
  date: string; old: boolean; busyWith: string | null; ownColour: boolean; onStarted: () => void;
  offline: boolean; stamp?: string; // `stamp` changes when the entry was saved
}) {
  const [files, setFiles] = useState<DayFiles | null>(null);
  const [unread, setUnread] = useState("");
  const [note, setNote] = useState<{ bad: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [again, setAgain] = useState(0);
  const player = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    let live = true;
    if (offline) return; // read again as soon as Tamily answers
    api.day(date).then((f) => { if (live) { setFiles(f); setUnread(""); } },
      (e) => { if (live) setUnread(message(e)); });
    return () => { live = false; };
  }, [date, again, offline, stamp]);

  async function act(what: () => Promise<string | void>) {
    setBusy(true);
    setNote(null);
    try {
      const ok = await what();
      if (ok) setNote({ bad: false, text: ok });
    } catch (e) {
      setNote({ bad: true, text: message(e) });
    } finally {
      setBusy(false);
      setAgain((n) => n + 1);
    }
  }
  const redo = (mode: Mode) => act(async () => {
    await api.create(date, mode);
    onStarted();
  });
  const fresh = () => {
    if (confirm(`Make this Short again with new music${ownColour ? "" : " and a new colour"}? ` +
      (ownColour ? "It keeps the colour you chose for this day. " : "") +
      "The old music will never be used again.")) void redo("fresh");
  };
  const remove = () => {
    if (!confirm("Delete this video, its upload text and its saved music? " +
      "The entry itself stays.")) return;
    void act(async () => {
      const v = player.current; // Windows cannot delete a file that is still being played
      if (v) {
        v.removeAttribute("src");
        v.load();
      }
      return savedText("Deleted.", (await api.remove(date)).history);
    });
  };

  if (!files) return unread ? <p role="alert" className="note bad">{unread}</p> : null;
  const said = note && <p role={note.bad ? "alert" : "status"}
    className={`note ${note.bad ? "bad" : "good"}`}>{note.text}</p>;
  if (!files.video) return said;
  const text = splitUploadText(files.upload ?? "");
  const off = busy || !!busyWith;
  return (
    <section className="card stack">
      <h2>{date === TRIAL_DATE ? "Test Short" : "Finished Short"}{old ? " from an earlier run" : ""}</h2>
      {said}
      {files.check && <div className="note bad stack"><b>Check before you upload</b>
        <p className="text">{files.check}</p></div>}
      <div className="result">
        <div className="stack">
          <video key={`${files.version}-${again}`} ref={player} src={`${videoUrl(files)}#t=1`} controls playsInline
            preload="auto" onPlay={(e) => {
              if (e.currentTarget.currentTime === 1) e.currentTarget.currentTime = 0;
            }} />
          <button onClick={() => act(async () => { await api.openFolder(date); })}>Open folder</button>
        </div>
        <div className="stack">
          {text ? <>
            <Copy label="Title" text={text.title} />
            <Copy label="Description" text={text.description} />
            <Copy label="Hashtags" text={text.hashtags} />
          </> : files.upload && <Copy label="Upload text" text={files.upload} />}
          <div className="row">
            <button disabled={off || !!files.no_rerender} onClick={() => redo("rerender")}>Re-render</button>
            <button disabled={off || files.no_rerender === "entry"} onClick={fresh}>Regenerate fresh</button>
            <button disabled={off} className="danger" onClick={remove}>Delete</button>
          </div>
          {busyWith ? <p className="soft">{busyWith}</p>
            : !files.no_rerender ? <p className="soft">Re-render keeps the music and colour and makes the text
              and layout again. Regenerate fresh keeps only the text.</p>
            : <p className="soft">{NO_RERENDER[files.no_rerender]}</p>}
        </div>
      </div>
    </section>
  );
}
