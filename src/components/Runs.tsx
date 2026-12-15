"use client";
import { useState } from "react";
import { api, message } from "@/lib/api";
import { TRIAL_DATE } from "@/lib/config";
import { dayLabel } from "@/lib/month";
import {
  duration, groupStages, isActive, problemsOf, type Problem, progressOf, type Status,
} from "@/lib/progress";
import type { Entry, Run } from "@/lib/types";
import { type RunsState, workerOnline } from "@/lib/useRuns";
import Result from "./Result";

const ICON: Record<Status, string> = {
  done: "✓", running: "●", fallback: "↺", failed: "✕", stalled: "!", waiting: "○", skipped: "–" };
const MODES: Record<string, string> = {
  create: "new Short", rerender: "re-render", fresh: "regenerated fresh" };
const TESTS: [string, string][] = [
  ["", "Normal test"], ["unknown_error", "Test: render fails"],
  ["critic_render", "Test: checks never pass"], ["llm_429", "Test: Gemini limit reached"]];

const dayName = (date: string | null) =>
  !date ? "Music refill" : date === TRIAL_DATE ? "Test run" : dayLabel(date);

function ProblemCard({ p, onRetry, onStyles }: {
  p: Problem; onRetry: (() => void) | null; onStyles: () => void;
}) {
  const [log, setLog] = useState(false);
  return (
    <article className={`note ${p.status === "fallback" ? "" : "bad"} stack`}>
      <h3>{p.label}: {p.status}</h3>
      <dl>
        <dt>Error</dt><dd>{p.error}</dd>
        <dt>Likely cause</dt><dd>{p.cause}</dd>
        <dt>Action taken</dt><dd>{p.action}</dd>
        <dt>Suggested fix</dt><dd>{p.fix}</dd>
      </dl>
      <div className="row">
        <button disabled={!p.log && !p.logUrl} onClick={() => setLog(!log)}>
          {log ? "Hide log" : "View log"}</button>
        <button onClick={onStyles}>Edit styles</button>
        {onRetry && <button className="main" onClick={onRetry}>Retry stage</button>}
      </div>
      {log && p.log && <pre>{p.log}</pre>}
      {log && p.logUrl && <a href={p.logUrl} target="_blank" rel="noreferrer">Open the full log</a>}
    </article>
  );
}

export default function Runs({ state, picked, onPick, entries, onStyles, refresh }: {
  state: RunsState; picked: number | null; onPick: (id: number | null) => void; entries: Entry[];
  onStyles: () => void; refresh: () => void;
}) {
  const [error, setError] = useState("");
  const [sim, setSim] = useState("");
  const run: Run | undefined = picked === null ? state.runs[0] : state.runs.find((r) => r.id === picked);
  const rows = state.stages.filter((s) => s.run_id === run?.id);
  const open = state.jobs.filter((j) => j.state === "queued" || j.state === "claimed");
  const started = (key: string | null) => state.runs.some((r) => r.run_key && r.run_key === key);
  const newest = state.jobs[0];
  const lost = newest?.state === "failed" && !started(newest.run_key) ? newest : null;

  async function send(what: () => Promise<unknown>) {
    setError("");
    try {
      await what();
      onPick(null);
      refresh();
    } catch (e) {
      setError(message(e));
    }
  }

  const groups = run ? groupStages(run, rows) : [];
  const prog = progressOf(groups);
  const active = run ? isActive(run.shown_state) : false;
  const quote = entries.find((e) => e.date === run?.entry_date)?.quote;
  const fromQueue = !!run?.run_key && state.jobs.some((j) => j.run_key === run.run_key);

  return (
    <div className="stack">
      {error && <p role="alert" className="note bad">{error}</p>}
      {!workerOnline(state) && state.readAt > 0 && <p className="note">
        The PC worker is off, so nothing is being made. Start Tamily on your PC; waiting days then
        start by themselves.</p>}
      {open.filter((j) => !started(j.run_key)).map((j) => <p key={j.id} className="note">
        {dayName(j.entry_date)}: {j.state === "queued" ? "waiting in the queue." : "starting…"}</p>)}
      {lost && <p className="note bad">{dayName(lost.entry_date)} could not start: {lost.error}</p>}

      {run ? <section className="card stack">
        <div className="row between">
          <h2>Run #{run.id} · {dayName(run.entry_date)}</h2>
          <span className="row">
            {run.flagged && <span className="badge failed">needs your check</span>}
            <span className={`badge ${run.shown_state}`}>{run.shown_state}</span>
          </span>
        </div>
        {quote && <p className="ta">{quote}</p>}
        <div className="bar" role="progressbar" aria-label="Progress" aria-valuenow={prog.percent}
          aria-valuemin={0} aria-valuemax={100}><div style={{ width: `${prog.percent}%` }} /></div>
        <p className="soft">{[
          active && `stage ${prog.at} of ${prog.of}`, duration(run.duration_s),
          run.mode && (MODES[run.mode] ?? run.mode), run.note].filter(Boolean).join(" · ")}</p>
        {run.flagged && <p className="note bad">The automatic checks were still unhappy after two retries.
          Watch the video carefully before you upload it.</p>}
        <div className="groups">
          {groups.map((g) => <div key={g.group}>
            <h3>{g.label}</h3>
            <ul>{g.stages.map((s) => <li key={s.stage} className={s.status}>
              <span className="icon" aria-hidden>{ICON[s.status] ?? "?"}</span>
              <span>{s.label}{s.attempt > 1 ? ` (try ${s.attempt})` : ""}</span>
              <span className="time soft">{s.status === "skipped" ? "not run"
                : s.status === "done" ? duration(s.duration)
                : s.row ? `${s.status} · ${duration(s.duration)}` : s.status}</span>
            </li>)}</ul>
          </div>)}
        </div>
        {problemsOf(groups).map((p) => <ProblemCard key={p.stage} p={p} onStyles={onStyles}
          onRetry={fromQueue && !active ? () => send(() => api.retry(run.run_key!, p.stage)) : null} />)}
      </section> : <p className="soft">{state.readAt ? "No runs yet." : "Loading…"}</p>}

      {run?.kind === "short" && run.entry_date && !active &&
        <Result key={`${run.id}-${run.shown_state}`} date={run.entry_date} old={run.shown_state !== "done"}
          busy={open.some((j) => j.entry_date === run.entry_date)}
          onQueued={() => { onPick(null); refresh(); }} />}

      <section className="card stack">
        <div className="row between">
          <h2>Latest runs</h2>
          <div className="row">
            <select aria-label="Kind of test" style={{ width: "auto" }} value={sim}
              onChange={(e) => setSim(e.target.value)}>
              {TESTS.map(([v, t]) => <option key={v} value={v}>{t}</option>)}
            </select>
            <button onClick={() => send(() => api.create(TRIAL_DATE, "create", sim || undefined))}>
              Start a test run</button>
          </div>
        </div>
        <p className="soft">A test run makes a Short for a made-up day, without using up any of your quotes.</p>
        <div className="days">
          {state.runs.map((r) => <button key={r.id} className="day" aria-current={r.id === run?.id}
            onClick={() => onPick(r.id)}>
            <span>Run #{r.id}</span><span>{dayName(r.entry_date)}</span>
            <span className={`badge ${r.shown_state}`}>{r.shown_state}</span>
          </button>)}
        </div>
      </section>
    </div>
  );
}
