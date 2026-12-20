"use client";
import { useState } from "react";
import { api, message } from "@/lib/api";
import { TRIAL_DATE } from "@/lib/config";
import { dayLabel } from "@/lib/month";
import {
  duration, groupStages, isActive, problemsOf, type Problem, progressOf, type Status,
} from "@/lib/progress";
import type { Run } from "@/lib/types";
import type { RunsState } from "@/lib/useRuns";
import Result from "./Result";

const ICON: Record<Status, string> = {
  done: "✓", running: "●", fallback: "↺", failed: "✕", stalled: "!", waiting: "○", skipped: "–" };
const MODES: Record<string, string> = {
  create: "new Short", rerender: "re-render", fresh: "regenerated fresh" };
const TESTS: [string, string][] = [
  ["", "Normal test"], ["music_no_gpu", "Graphics card not found"], ["unknown_error", "Render fails"],
  ["critic_render", "Checks never pass"], ["llm_429", "Gemini limit reached"]];

const dayName = (date: string) => date === TRIAL_DATE ? "Test run" : dayLabel(date);
const clock = (iso: string | null) => !iso ? "" : new Date(iso).toLocaleString("en-GB", {
  day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

function ProblemCard({ p, onRetry, onStyles }: {
  p: Problem; onRetry: (() => void) | null; onStyles: () => void;
}) {
  const [log, setLog] = useState(false);
  return (
    <article className={`note ${p.status === "fallback" || p.passed ? "" : "bad"} stack`}>
      <h3>{p.label}: {p.status}</h3>
      <dl>
        <dt>Error</dt><dd>{p.error}</dd>
        {p.cause && <><dt>Likely cause</dt><dd>{p.cause}</dd></>}
        <dt>Action taken</dt><dd>{p.action}</dd>
        <dt>Suggested fix</dt><dd>{p.fix}</dd>
      </dl>
      <div className="row">
        {p.log && <button onClick={() => setLog(!log)}>{log ? "Hide log" : "View log"}</button>}
        <button onClick={onStyles}>Edit styles</button>
        {onRetry && <button className="main" onClick={onRetry}>Retry stage</button>}
      </div>
      {log && p.log && <pre>{p.log}</pre>}
    </article>
  );
}

export default function Runs({ state, onPick, refresh, onStyles, busyWith }: {
  state: RunsState; onPick: (run: string | null) => void;
  onStyles: () => void; refresh: () => void; busyWith: string | null;
}) {
  const [error, setError] = useState("");
  const [sim, setSim] = useState("");
  const run = state.detail;
  // these two must really make music; the others may reuse the last test run's
  const testMode = sim === "" || sim === "music_no_gpu" ? "fresh" : "create";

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

  const groups = run ? groupStages(run, run.stages) : [];
  const prog = progressOf(groups, run?.state);
  const active = run ? isActive(run.state) : false;
  const problems = problemsOf(groups, run?.state ?? "done", run?.mode);
  // an older run of a day says nothing about the files and music that are there now
  const newest = !!run && state.runs.find((r) => r.date === run.date)?.run === run.run;
  const row = (r: Run) => <button key={r.run} className="day" aria-current={r.run === run?.run}
    onClick={() => onPick(r.run)}>
    <span>{dayName(r.date)}</span><span className="soft">{clock(r.started)} · {MODES[r.mode] ?? r.mode}</span>
    <span className={`badge ${r.flagged ? "failed" : r.state}`}>{r.flagged ? "needs your check" : r.state}</span>
  </button>;

  return (
    <div className="stack">
      {error && <p role="alert" className="note bad">{error}</p>}
      {run ? <section className="card stack" data-run={run.run}>
        <div className="row between">
          <h2>{dayName(run.date)}</h2>
          <span className="row">
            {run.flagged && <span className="badge failed">needs your check</span>}
            <span className={`badge ${run.state}`}>{run.state}</span>
          </span>
        </div>
        {run.quote && <p className="ta">{run.quote}</p>}
        <div className="bar" role="progressbar" aria-label="Progress" aria-valuenow={prog.percent}
          aria-valuemin={0} aria-valuemax={100}><div style={{ width: `${prog.percent}%` }} /></div>
        <p className="soft">{[
          active && `stage ${prog.at} of ${prog.of}`, duration(run.duration_s),
          MODES[run.mode] ?? run.mode, clock(run.started)].filter(Boolean).join(" · ")}</p>
        {active && <p className="soft">Keep the small Tamily window open until this is finished.</p>}
        {run.stopped && problems.length === 0 && <p className="note bad">{run.stopped}</p>}
        {run.flagged && <p className="note bad">The automatic checks were still unhappy after two retries.
          Watch the video carefully before you upload it.</p>}
        <div className="groups">
          {groups.map((g) => <div key={g.group}>
            <h3>{g.label}</h3>
            <ul>{g.stages.map((s) => <li key={s.stage} className={`${s.status}${s.step ? " step" : ""}`}>
              <span className="icon" aria-hidden>{ICON[s.status] ?? "?"}</span>
              <span>{s.label}{s.attempt > 1 ? ` (try ${s.attempt})` : ""}</span>
              <span className="time soft">{s.status === "skipped" ? "not run"
                : s.status === "done" ? duration(s.duration)
                : s.row ? `${s.status} · ${duration(s.duration)}` : s.status}</span>
            </li>)}</ul>
          </div>)}
        </div>
        {problems.map((p) => <ProblemCard key={`${run.run}-${p.stage}`} p={p} onStyles={onStyles}
          onRetry={!active && !busyWith && newest && p.retry ? () => send(() => api.retry(run.run, p.stage)) : null} />)}
      </section> : <p className="soft">{state.ready ? "No runs yet. Press Generate on an approved day."
        : "Loading…"}</p>}

      {run && !active && newest && <Result key={`${run.run}-${run.state}`} date={run.date}
        old={run.state !== "done"} busyWith={busyWith}
        ownColour={run.own_colour} offline={state.offline}
        onStarted={() => { onPick(null); refresh(); }} />}

      {state.runs.length > 0 && <section className="card stack">
        <h2>Latest runs</h2>
        <div className="days runs">{state.runs.map(row)}</div>
      </section>}

      <details className="card">
        <summary>Test tools</summary>
        <div className="stack" style={{ marginTop: 12 }}>
          <p className="soft">Makes a Short for a made-up day from a copy of one of your entries. Your quotes
            and history are not touched. You can also try what a problem looks like.</p>
          <div className="row">
            <select aria-label="Kind of test" style={{ width: "auto" }} value={sim}
              onChange={(e) => setSim(e.target.value)}>
              {TESTS.map(([v, t]) => <option key={v} value={v}>{t}</option>)}
            </select>
            <button disabled={!!busyWith}
              onClick={() => send(() => api.create(TRIAL_DATE, testMode, sim || undefined))}>
              Start a test run</button>
          </div>
        </div>
      </details>
    </div>
  );
}
