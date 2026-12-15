// Turns status rows into the progress panel of brief §9 (docs/diagrams/progress-ui.md).
import type { Run, StageRow } from "./types";

export type Status = "done" | "running" | "fallback" | "failed" | "stalled" | "waiting" | "skipped";
export type Stage = {
  stage: string; label: string; status: Status; duration: number | null; attempt: number;
  row: StageRow | null;
};
export type Group = { group: string; label: string; stages: Stage[] };

const SHORT: [string, string[]][] = [
  ["plan", ["load_job", "director", "validate_plan"]],
  ["assets", ["asset_resolver"]],
  ["build", ["render", "critic", "upload_text", "publish"]],
];
const GROUPS: Record<string, string> = { plan: "Plan", assets: "Assets", build: "Build" };
const LABELS: Record<string, string> = {
  load_job: "Load job", director: "Director", validate_plan: "Validate plan",
  asset_resolver: "Music + background", render: "Render", critic: "Critic",
  retry_router: "Retry router", human_review: "Human review", upload_text: "Upload text",
  publish: "Publish", music_gen: "Music on Kaggle", collect: "Collect finished music",
  push: "Send to Kaggle", music_batch: "Music batch", "kaggle:gpu_check": "GPU check",
  "kaggle:music_gen": "Music gen", "kaggle:audio_fx": "Audio FX",
  "kaggle:validate": "Validate music",
};

export function stageLabel(stage: string): string {
  const [a, b, track] = stage.split(":");
  const key = b ? `${a}:${b}` : a;
  return (LABELS[key] ?? key.replace(/_/g, " ")) + (track ? ` (${track})` : "");
}

export const isActive = (state: string) => state === "running" || state === "waiting";

export function groupStages(run: Pick<Run, "kind" | "shown_state">, rows: StageRow[]): Group[] {
  const last = new Map<string, StageRow>();
  const order = [...rows].sort((a, b) => a.id - b.id);
  for (const r of order) {
    const old = last.get(r.stage);
    if (!old || r.attempt >= old.attempt) last.set(r.stage, r);
  }
  const expected = run.kind === "short" ? SHORT : [["assets", []] as [string, string[]]];
  const out: Group[] = [];
  for (const [group, stages] of expected) {
    const extra = [...last.values()].filter((r) => r.stage_group === group && !stages.includes(r.stage));
    const names = [...stages, ...extra.map((r) => r.stage)];
    out.push({
      group, label: GROUPS[group],
      stages: names.map((s) => {
        const row = last.get(s) ?? null;
        return {
          stage: s, label: stageLabel(s), row, attempt: row?.attempt ?? 1,
          duration: row?.duration_s ?? null,
          status: row ? (row.shown_status as Status)
            : isActive(run.shown_state) || run.shown_state === "stalled" ? "waiting" : "skipped",
        };
      }),
    });
  }
  return out;
}

export function progressOf(groups: Group[]): { at: number; of: number; percent: number } {
  const all = groups.flatMap((g) => g.stages);
  const ok = all.filter((s) => s.status === "done" || s.status === "fallback").length;
  const of = all.length;
  return { at: Math.min(ok + 1, of), of, percent: of ? Math.round((100 * ok) / of) : 0 };
}

export type Problem = {
  stage: string; label: string; status: Status; error: string; cause: string; action: string;
  fix: string; log: string | null; logUrl: string | null;
};

export function problemsOf(groups: Group[]): Problem[] {
  return groups.flatMap((g) => g.stages)
    .filter((s) => s.row && ["failed", "fallback", "stalled"].includes(s.status))
    .map((s) => {
      const r = s.row!;
      const stalled = s.status === "stalled";
      return {
        stage: s.stage, label: s.label, status: s.status,
        error: r.error ?? r.note ?? (stalled ? "No sign of life for 3 minutes." : "No message."),
        cause: r.cause ?? (stalled
          ? "The PC worker was closed, or the PC slept or lost internet."
          : "Not a known problem: see the log."),
        action: s.status === "fallback" ? "Used a fallback and went on."
          : s.status === "stalled" ? "None: the run is waiting." : "The run stopped here.",
        fix: r.fix ?? (stalled
          ? "Start the PC worker again: it closes this run. Then press Retry stage."
          : s.status === "fallback" ? "Nothing needed, unless you don't like the result."
          : "Press Retry stage. If it fails again, look at the log."),
        log: r.log_tail, logUrl: r.log_url,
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
