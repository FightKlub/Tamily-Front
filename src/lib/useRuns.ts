import { useCallback, useEffect, useState } from "react";
import { api, ApiError, message } from "./api";
import { POLL_MS } from "./config";
import type { Run, RunDetail } from "./types";

export type RunsState = {
  runs: Run[]; active: string | null; detail: RunDetail | null; ready: boolean; offline: boolean;
  error: string;
};
const EMPTY: RunsState = { runs: [], active: null, detail: null, ready: false, offline: false, error: "" };

/** The runs, read again every 5 s (brief §9). `picked` = the run shown, null = the newest. */
export function useRuns(picked: string | null) {
  const [state, setState] = useState<RunsState>(EMPTY);
  const [tick, setTick] = useState(0);
  useEffect(() => {
    let live = true;
    let timer: ReturnType<typeof setTimeout>;
    const loop = async () => {
      try {
        const { runs, active } = await api.runs();
        const key = picked ?? runs[0]?.run;
        const detail = key ? await api.run(key) : null;
        if (live) setState({ runs, active, detail, ready: true, offline: false, error: "" });
      } catch (e) {
        const offline = e instanceof ApiError && e.status === 0;
        if (live) setState((s) => ({ ...s, offline, error: offline ? "" : message(e) }));
      }
      if (live) timer = setTimeout(loop, POLL_MS);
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
