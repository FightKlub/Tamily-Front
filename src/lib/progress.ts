// Turns a run's stages into the progress panel of brief §9.
import type { Mode, Run, RunState, StageRow } from "./types";

export type Status = "done" | "running" | "fallback" | "failed" | "stalled" | "waiting" | "skipped";
export type Stage = {
  stage: string; label: string; status: Status; duration: number | null; attempt: number;
  step: boolean; row: StageRow | null;
};
export type Group = { group: string; label: string; stages: Stage[] };

const EXPECTED: [string, string, string[]][] = [
  ["plan", "Plan", ["load_job", "director", "validate_plan"]],
  ["assets", "Assets", ["asset_resolver"]],
  ["build", "Build", ["render", "critic", "upload_text", "publish"]],
];
const LABELS: Record<string, string> = {
  load_job: "Load entry", director: "Director", validate_plan: "Check plan",
  asset_resolver: "Music + background", render: "Render", critic: "Check video",
  retry_router: "Decide what to redo", human_review: "Your check", style_default: "Standard style", upload_text: "Upload text",
  publish: "Save to your folder", "music:gpu_check": "Graphics card", "music:music_gen": "Make music",
  "music:audio_fx": "Audio effects", "music:validate": "Check music",
};
export const stageLabel = (stage: string) => LABELS[stage] ?? stage.replace(/[_:]/g, " ");

export const isActive = (state: RunState) => state === "running";

export function groupStages(run: Pick<Run, "state">, rows: StageRow[]): Group[] {
  // "music_gen" only wraps the "music:..." steps: show it when there are none
  const shown = rows.filter((r) => r.stage !== "music_gen" || !rows.some((x) => x.stage.includes(":")));
  const rest = run.state === "running" || run.state === "stalled" ? "waiting" : "skipped";
  return EXPECTED.map(([group, label, stages]) => {
    const extra = shown.filter((r) => r.group === group && !stages.includes(r.stage));
    return {
      group, label,
      stages: [...stages, ...extra.map((r) => r.stage)].map((stage) => {
        const row = shown.find((r) => r.stage === stage) ?? null;
        return {
          stage, label: stageLabel(stage), row, attempt: row?.attempt ?? 1, step: stage.includes(":"),
          duration: row?.duration_s ?? null, status: (row?.status ?? rest) as Status,
        };
      }),
    };
  });
}

/** Counts the main stages; the music steps are part of "Music + background". */
export function progressOf(groups: Group[], state?: RunState): { at: number; of: number; percent: number } {
  const all = groups.flatMap((g) => g.stages).filter((s) => !s.step);
  const ok = all.filter((s) => s.status === "done" || s.status === "fallback").length;
  const of = all.length;
  return { at: Math.min(ok + 1, of), of, percent: state === "done" ? 100 : of ? Math.round((100 * ok) / of) : 0 };
}

export type Problem = {
  stage: string; label: string; status: Status; error: string; cause: string; action: string;
  fix: string; log: string | null; passed: boolean; retry: boolean;
};

/** One card per problem: a failing music step also fails the stages around it, which is one problem. */
export function problemsOf(groups: Group[], state: RunState, mode?: Mode): Problem[] {
  const rows = groups.flatMap((g) => g.stages);
  // the stage that really ended the run has the log of its crash
  const crashed = rows.some((s) => s.status === "failed" && s.row?.log_tail);
  const flagged = rows.some((s) => s.stage === "human_review");
  return groups.flatMap((g) => {
    const bad = g.stages.filter((s) => s.row && ["failed", "fallback", "stalled"].includes(s.status)
      && s.stage !== "human_review"); // the flagged note says it already
    const step = bad.find((s) => s.step);
    return step ? [step, ...bad.filter((s) => !s.step && s.stage !== "asset_resolver")] : bad;
  }).map((s) => {
    const r = s.row!;
    const stalled = s.status === "stalled";
    // failed, but the run found a way on (another plan, a second render): nothing to do
    const ended = state === "stopped" ? s.stage === "load_job" // the entry itself is the problem
      : state === "failed" && !(crashed && !r.log_tail);
    const passed = s.status === "failed" && !s.step && !ended;
    const wrapper = groups.flatMap((g) => g.stages).find((x) => x.stage === "asset_resolver");
    return {
      stage: s.stage, label: s.label, status: s.status,
      error: r.error ?? r.note ?? (stalled ? "The run stopped without a message." : "No message."),
      cause: r.cause ?? (r.log_tail ? "Not a known problem: see the log." : ""),
      action: s.status === "fallback" ? "Used a fallback and went on."
        : passed ? (flagged && s.stage === "critic" ? "Tried again twice, then kept the video for your check."
          : "The run handled this and went on.")
        : stalled ? "None: the run is no longer going." : "The run stopped here.",
      fix: r.fix ?? (flagged && s.stage === "critic"
        ? "Watch the video before you upload it, or make it again."
        : s.status === "fallback" || passed ? "Nothing needed, unless you don't like the result."
        : state === "stopped" ? "Correct the entry on the Month screen, then press Generate."
        : "Press Retry stage. If it fails again, look at the log."),
      log: r.log_tail ?? (s.step ? wrapper?.row?.log_tail ?? null : null),
      passed,
      // a re-render without its saved music fails the same way every time
      retry: !passed && state !== "stopped" && !(mode === "rerender" && s.stage === "asset_resolver"),
    };
  });
}

export function duration(s: number | null): string {
  if (s === null) return "";
  const n = Math.max(0, Math.round(Number(s)));
  if (n < 60) return `${n} s`;
  if (n < 3600) return `${Math.floor(n / 60)} min ${n % 60} s`;
  return `${Math.floor(n / 3600)} h ${Math.floor((n % 3600) / 60)} min`;
}
