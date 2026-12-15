import { useCallback, useEffect, useState } from "react";
import { supabase } from "./api";
import { POLL_MS } from "./config";
import type { Job, Run, StageRow, Worker } from "./types";

export type RunsState = {
  runs: Run[]; jobs: Job[]; stages: StageRow[]; workerSeen: string | null; readAt: number;
};
const EMPTY: RunsState = { runs: [], jobs: [], stages: [], workerSeen: null, readAt: 0 };

async function read(picked: number | null): Promise<RunsState | null> {
  const [runs, jobs, workers] = await Promise.all([
    supabase.from("run_status").select("*").order("id", { ascending: false }).limit(20),
    supabase.from("jobs").select("*").order("id", { ascending: false }).limit(20),
    supabase.from("workers").select("*").order("seen_at", { ascending: false }).limit(1),
  ]);
  if (runs.error || jobs.error || workers.error) return null;
  const list = runs.data as Run[];
  const id = picked ?? list[0]?.id;
  const stages = id === undefined ? null
    : await supabase.from("stage_status").select("*").eq("run_id", id).order("id");
  if (stages?.error) return null;
  return {
    runs: list, jobs: jobs.data as Job[], stages: (stages?.data ?? []) as StageRow[],
    workerSeen: (workers.data as Worker[])[0]?.seen_at ?? null, readAt: Date.now(),
  };
}

/** The status tables, read again every 5 s (brief §9). `picked` = the run shown, null = newest. */
export function useRuns(picked: number | null) {
  const [state, setState] = useState<RunsState>(EMPTY);
  const [tick, setTick] = useState(0);
  useEffect(() => {
    let live = true;
    let timer: ReturnType<typeof setTimeout>;
    const loop = async () => {
      const next = await read(picked).catch(() => null);
      if (!live) return;
      if (next) setState(next);
      timer = setTimeout(loop, POLL_MS);
    };
    void loop();
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [picked, tick]);
  const refresh = useCallback(() => setTick((t) => t + 1), []);
  return { ...state, refresh };
}

export const workerOnline = (s: Pick<RunsState, "workerSeen" | "readAt">) =>
  s.workerSeen !== null && s.readAt - new Date(s.workerSeen).getTime() < 90_000;
