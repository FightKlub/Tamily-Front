"use client";
import { useCallback, useEffect, useState } from "react";
import { api, ApiError, message, supabase } from "@/lib/api";
import { dayLabel, daysOf, emptyEntry, localDay, missingDays, sameEntry, shiftMonth } from "@/lib/month";
import { isActive } from "@/lib/progress";
import type { Entry, MonthData } from "@/lib/types";
import { useRuns, workerOnline } from "@/lib/useRuns";
import EntryForm from "./EntryForm";
import Result from "./Result";
import Runs from "./Runs";
import Styles from "./Styles";

type Tab = "month" | "runs" | "styles";
const LEAVE = "You have changes that are not saved. Leave them?";

export default function App({ email }: { email: string }) {
  const [today] = useState(() => localDay(new Date()));
  const [month, setMonth] = useState(today.slice(0, 7));
  const [day, setDay] = useState(today);
  const [tab, setTab] = useState<Tab>("month");
  const [data, setData] = useState<{ month: string; value: MonthData } | null>(null);
  const [edit, setEdit] = useState<Entry | null>(null);
  const [styles, setStyles] = useState<string | null>(null);
  const [problem, setProblem] = useState<Error | null>(null);
  const [picked, setPicked] = useState<number | null>(null);
  const [tries, setTries] = useState(0);
  const runs = useRuns(picked);

  useEffect(() => {
    let live = true;
    api.load(month).then(
      (value) => { if (live) { setData({ month, value }); setProblem(null); } },
      (e) => { if (live) setProblem(e); });
    return () => { live = false; };
  }, [month, tries]);

  const reload = useCallback(async () => setData({ month, value: await api.load(month) }), [month]);
  const value = data?.month === month ? data.value : null;
  const saved = value?.entries.find((e) => e.date === day) ?? emptyEntry(day);
  const shown = edit?.date === day ? edit : saved;
  const dirty = !!value && (!sameEntry(saved, shown) || (styles !== null && styles !== value.stylesText));

  useEffect(() => {
    if (!dirty) return;
    const stop = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", stop);
    return () => window.removeEventListener("beforeunload", stop);
  }, [dirty]);

  const leaveDay = () => sameEntry(saved, shown) || confirm(LEAVE);
  const openDay = (d: string) => {
    if (d === day || !leaveDay()) return;
    setEdit(null);
    setDay(d);
  };
  const openMonth = (by: number) => {
    if (!leaveDay()) return;
    const m = shiftMonth(month, by);
    setEdit(null);
    setMonth(m);
    setDay(m === today.slice(0, 7) ? today : `${m}-01`);
  };
  const created = () => { setPicked(null); runs.refresh(); setTab("runs"); };

  if (problem instanceof ApiError && problem.status === 403) {
    return <main><section className="card stack login">
      <h1>Tamily</h1>
      <p className="note bad">This account has no access.</p>
      <p className="soft">Signed in as {email}. Only the owner&apos;s account can use this site.</p>
      <button onClick={() => supabase.auth.signOut()}>Log out</button>
    </section></main>;
  }

  const active = runs.runs.some((r) => r.kind === "short" && isActive(r.shown_state));
  const queued = runs.jobs.some((j) =>
    j.entry_date === day && (j.state === "queued" || j.state === "claimed"));
  const lastRun = runs.runs.find((r) => r.kind === "short" && r.entry_date === day);
  const gaps = value ? missingDays(month, value.entries, today) : [];
  const tabs: [Tab, string][] = [
    ["month", "Month"], ["runs", active ? "Progress ●" : "Progress"], ["styles", "Styles"]];

  return (
    <>
      <header className="top">
        <h1>Tamily</h1>
        <nav className="row">{tabs.map(([t, label]) =>
          <button key={t} aria-current={tab === t} onClick={() => setTab(t)}>{label}</button>)}</nav>
        <div className="row right">
          {runs.readAt > 0 && <span className={`badge ${workerOnline(runs) ? "done" : "waiting"}`}>
            PC worker {workerOnline(runs) ? "on" : "off"}</span>}
          <button onClick={() => { if (!dirty || confirm(LEAVE)) void supabase.auth.signOut(); }}>Log out</button>
        </div>
      </header>
      <main>
        {problem && <div role="alert" className="note bad row between"><span>{message(problem)}</span>
          <button onClick={() => setTries(tries + 1)}>Try again</button></div>}
        {tab === "runs" ? <Runs state={runs} picked={picked} onPick={setPicked} refresh={runs.refresh}
          entries={value?.entries ?? []} onStyles={() => setTab("styles")} />
          : !value ? (!problem && <p className="soft">Loading…</p>)
          : tab === "styles" ? <Styles data={value} text={styles ?? value.stylesText} setText={setStyles}
            reload={reload} />
          : <div className="month">
            <section className="card stack">
              <div className="row between">
                <button aria-label="Previous month" onClick={() => openMonth(-1)}>‹</button>
                <h2>{dayLabel(`${month}-01`, { month: "long", year: "numeric" })}</h2>
                <button aria-label="Next month" onClick={() => openMonth(1)}>›</button>
              </div>
              {gaps.length > 0 && <p className="note">{gaps.length} {gaps.length === 1 ? "day has" : "days have"} no
                entry yet. The next one is {dayLabel(gaps[0])}.</p>}
              <div className="days">
                {daysOf(month).map((d) => {
                  const e = value.entries.find((x) => x.date === d);
                  return <button key={d} className="day" aria-current={d === day} onClick={() => openDay(d)}>
                    <span>{dayLabel(d)}</span><span className="ta">{e?.quote ?? ""}</span>
                    {e ? <span className={`badge ${e.approved ? "approved" : "waiting"}`}>
                      {e.approved ? "approved" : "draft"}</span>
                      : <span className="soft">{d >= today ? "empty" : ""}</span>}
                  </button>;
                })}
              </div>
            </section>
            <div className="stack">
              <EntryForm key={day} saved={saved} data={value} edit={shown} setEdit={setEdit} reload={reload}
                onCreated={created} queued={queued}
                onSaved={(entries, sha) => {
                  setData({ month, value: { ...value, entries, contentSha: sha } });
                  setEdit(null);
                }} />
              {lastRun && <Result key={`${day}-${lastRun.id}-${lastRun.shown_state}`} date={day}
                busy={queued} old={lastRun.shown_state !== "done"} onQueued={created} />}
            </div>
          </div>}
      </main>
    </>
  );
}
