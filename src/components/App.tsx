"use client";
import { useCallback, useEffect, useState } from "react";
import { api, message } from "@/lib/api";
import { TRIAL_DATE } from "@/lib/config";
import { dayLabel, daysOf, emptyEntry, localDay, missingDays, sameEntry, shiftMonth } from "@/lib/month";
import type { Entry, MonthData } from "@/lib/types";
import { useRuns } from "@/lib/useRuns";
import EntryForm from "./EntryForm";
import Result from "./Result";
import Runs from "./Runs";
import Styles from "./Styles";

type Tab = "month" | "runs" | "styles";
const LEAVE = "You have changes that are not saved. Leave them?";

export default function App() {
  const [today] = useState(() => localDay(new Date()));
  const [month, setMonth] = useState(today.slice(0, 7));
  const [day, setDay] = useState(today);
  const [tab, setTab] = useState<Tab>("month");
  const [data, setData] = useState<{ month: string; value: MonthData } | null>(null);
  const [edit, setEdit] = useState<Entry | null>(null);
  const [nameTa, setNameTa] = useState<string | null>(null); // an author's name being typed
  const [styles, setStyles] = useState<string | null>(null);
  const [problem, setProblem] = useState<Error | null>(null);
  const [picked, setPicked] = useState<string | null>(null);
  const [tries, setTries] = useState(0);
  const runs = useRuns(picked);

  useEffect(() => {
    let live = true;
    if (runs.offline) return; // read again as soon as Tamily answers
    api.month(month).then(
      (value) => { if (live) { setData({ month, value }); setProblem(null); } },
      (e) => { if (live) setProblem(e); });
    return () => { live = false; };
  }, [month, tries, runs.offline]);

  const reload = useCallback(async () => {
    const fresh = await api.month(month);
    setData((now) => now?.month === month ? { month, value: fresh } : now); // not over another month
    return fresh;
  }, [month]);
  const value = data?.month === month ? data.value : null;
  const saved = value?.entries.find((e) => e.date === day) ?? emptyEntry(day);
  const shown = edit?.date === day ? edit : saved;
  const nameTyped = !!nameTa?.trim()
    && nameTa !== value?.authors.find((a) => a.id === shown.author_id)?.name_ta;
  const typed = !sameEntry(saved, shown) || nameTyped;
  const dirty = !!value && (typed || (styles !== null && styles !== value.stylesText));

  useEffect(() => {
    if (!dirty) return;
    const stop = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", stop);
    return () => window.removeEventListener("beforeunload", stop);
  }, [dirty]);

  const leaveDay = () => !typed || confirm(LEAVE);
  const openDay = (d: string) => {
    if (d === day || !leaveDay()) return;
    setEdit(null);
    setNameTa(null);
    setDay(d);
  };
  const openMonth = (by: number) => {
    if (!leaveDay()) return;
    const m = shiftMonth(month, by);
    setEdit(null);
    setNameTa(null);
    setMonth(m);
    setDay(m === today.slice(0, 7) ? today : `${m}-01`);
  };
  const started = () => { setPicked(null); runs.refresh(); setTab("runs"); };

  const going = runs.runs.find((x) => x.run === runs.active);
  const busyWith = going ? `A Short is being made (${going.date === TRIAL_DATE ? "test run"
    : dayLabel(going.date)}). Wait until it is finished.` : null;
  const lastRun = runs.runs.find((x) => x.date === day);
  const gaps = value ? missingDays(month, value.entries, today) : [];
  const tabs: [Tab, string][] = [
    ["month", "Month"], ["runs", going ? "Progress ●" : "Progress"], ["styles", "Styles"]];

  return (
    <>
      <header className="top">
        <h1>Tamily</h1>
        <nav className="row">{tabs.map(([t, label]) =>
          <button key={t} aria-current={tab === t} onClick={() => setTab(t)}>{label}</button>)}</nav>
      </header>
      <main>
        {runs.offline && <p role="alert" className="note bad"><b>Tamily is not running.</b> Double-click the
          Tamily shortcut on your Desktop. This page goes on by itself when it is back.</p>}
        {problem && !runs.offline && <div role="alert" className="note bad row between"><span>{message(problem)}</span>
          <button onClick={() => setTries(tries + 1)}>Try again</button></div>}
        {runs.error && <p role="alert" className="note bad">{runs.error}</p>}
        {tab === "runs" ? <Runs state={runs} busyWith={busyWith} onPick={setPicked} refresh={runs.refresh}
          onStyles={() => setTab("styles")} />
          : !value ? (!problem && !runs.offline && <p className="soft">Loading…</p>)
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
                nameTa={nameTa} setNameTa={setNameTa} onStarted={started} busyWith={busyWith}
                onSaved={(m, entries, sha) => setData((now) => now?.month === m
                  ? { month: m, value: { ...now.value, entries, contentSha: sha } } : now)} />
              <Result key={`${day}-${lastRun?.run}-${lastRun?.state}`} date={day}
                old={!!lastRun && lastRun.state !== "done"} busyWith={busyWith}
                ownColour={!!saved.background} onStarted={started}
                offline={runs.offline} stamp={`${value.contentSha}-${value.authorsSha}`} />
            </div>
          </div>}
      </main>
    </>
  );
}
