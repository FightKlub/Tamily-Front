"use client";
import { useEffect, useState } from "react";
import { api, message, supabase } from "@/lib/api";
import { TRIAL_DATE } from "@/lib/config";
import type { Mode } from "@/lib/types";
import { splitUploadText, type UploadText } from "@/lib/upload";

type Files = { video: string; download: string; text: UploadText | null; raw: string };
const PREVIEW_S = 3600;
const DOWNLOAD_S = 600;

async function fetchFiles(date: string): Promise<Files | null> {
  const bucket = supabase.storage.from("shorts");
  const { data: list, error } = await bucket.list(`entries/${date}`);
  if (error) throw error;
  if (!list.some((f) => f.name === "short.mp4")) return null;
  const path = `entries/${date}/short.mp4`;
  const [video, download, text] = await Promise.all([
    bucket.createSignedUrl(path, PREVIEW_S),
    bucket.createSignedUrl(path, DOWNLOAD_S, { download: `tamily-${date}.mp4` }),
    bucket.download(`entries/${date}/upload.txt`),
  ]);
  if (video.error) throw video.error;
  if (download.error) throw download.error;
  const raw = text.data ? await text.data.text() : "";
  return { video: video.data.signedUrl, download: download.data.signedUrl, raw, text: splitUploadText(raw) };
}

function Copy({ label, text }: { label: string; text: string }) {
  const [done, setDone] = useState(false);
  async function copy() {
    await navigator.clipboard.writeText(text);
    setDone(true);
    setTimeout(() => setDone(false), 1500);
  }
  return (
    <div className="stack" style={{ gap: 4 }}>
      <div className="row between"><h3>{label}</h3>
        <button aria-label={`Copy ${label}`} onClick={copy}>{done ? "Copied" : "Copy"}</button></div>
      <p className="ta">{text}</p>
    </div>
  );
}

/** The finished Short of a day. Give it a `key` that changes when a run ends, so it reloads. */
export default function Result({ date, busy, old, onQueued }: {
  date: string; busy: boolean; old: boolean; onQueued: () => void;
}) {
  const [files, setFiles] = useState<Files | null | undefined>(undefined);
  const [video, setVideo] = useState(""); // kept while the links are renewed, so playing goes on
  const [error, setError] = useState("");
  const [note, setNote] = useState("");
  const [again, setAgain] = useState(0);

  useEffect(() => {
    let live = true;
    const load = (first: boolean) => fetchFiles(date).then(
      (f) => {
        if (!live) return;
        setFiles(f);
        if (first) setVideo(f?.video ?? "");
      },
      (e) => { if (live) setError(message(e)); });
    void load(true);
    const renew = setInterval(() => load(false), (DOWNLOAD_S - 60) * 1000); // links expire
    return () => { live = false; clearInterval(renew); };
  }, [date, again]);

  async function act(what: () => Promise<unknown>, ok: string, queued: boolean) {
    setError("");
    setNote("");
    try {
      await what();
      setNote(ok);
      if (queued) onQueued();
      else setAgain((n) => n + 1);
    } catch (e) {
      setError(message(e));
    }
  }
  const redo = (mode: Mode) => act(() => api.create(date, mode), "Waiting for the PC worker.", true);
  const fresh = () => {
    if (confirm("Make this Short again with new music and a new colour? " +
      "The old music and colour will never be used again.")) void redo("fresh");
  };
  const remove = () => {
    if (confirm("Delete the video and upload text from Storage? Download the MP4 first.")) {
      void act(() => api.remove(date), "Deleted from Storage.", false);
    }
  };

  return (
    <section className="card stack">
      <h2>{date === TRIAL_DATE ? "Test Short" : "Finished Short"}{old && files ? " from an earlier run" : ""}</h2>
      {error && <p role="alert" className="note bad">{error}</p>}
      {note && <p role="status" className="note good">{note}</p>}
      {files === undefined && !error && <p className="soft">Looking for the video…</p>}
      {files === null && <p className="soft">No video is stored for this day.</p>}
      {files && <div className="result">
        <div className="stack">
          <video src={video} controls playsInline preload="metadata" />
          <a className="button" href={files.download}>Download MP4</a>
        </div>
        <div className="stack">
          {files.text ? <>
            <Copy label="Title" text={files.text.title} />
            <Copy label="Description" text={files.text.description} />
            <Copy label="Hashtags" text={files.text.hashtags} />
          </> : files.raw && <Copy label="Upload text" text={files.raw} />}
          <div className="row">
            <button disabled={busy} onClick={() => redo("rerender")}>Re-render</button>
            <button disabled={busy} onClick={fresh}>Regenerate fresh</button>
            <button disabled={busy} className="danger" onClick={remove}>Delete</button>
          </div>
          <p className="soft">Re-render keeps the music and colour and makes the text and layout again.
            Regenerate fresh keeps only the text.</p>
        </div>
      </div>}
    </section>
  );
}
