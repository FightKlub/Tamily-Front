// The shapes of the local server's answers (Tamily-back, app/).
export type Entry = {
  date: string; quote: string; author_id: string; source: string; background: string;
  music: string; layout: string; meaning: string; translation_en: string; approved: boolean;
};
export type Author = { id: string; name_en: string; name_ta: string };
export type HistoryRow = { date: string; quote: string; status: string };
export type Styles = {
  colours: { name: string; hex: string }[];
  layouts: Record<string, unknown>;
  music_moods: Record<string, string>;
  defaults: { layout: string; mood: string; colour: string };
};
export type MonthData = {
  entries: Entry[]; contentSha: string | null; authors: Author[]; authorsSha: string;
  styles: Styles; stylesText: string; stylesSha: string; history: HistoryRow[];
};
export type Mode = "create" | "rerender" | "fresh";
export type RunState = "running" | "done" | "stopped" | "failed" | "stalled";
export type Run = {
  run: string; date: string; mode: Mode; state: RunState; flagged: boolean; stopped: string | null;
  started: string | null; ended: string | null; duration_s: number | null;
};
export type StageRow = {
  group: string; stage: string; attempt: number; status: string; duration_s: number | null;
  error: string | null; note: string | null; cause: string | null; fix: string | null;
  log_tail: string | null;
};
export type RunDetail = Run & { stages: StageRow[]; quote: string; own_colour: boolean };
/** What there is of one day. `version` changes when the video is made again. */
export type DayFiles = {
  date: string; video: boolean; version: string; upload: string | null; check: string | null;
  /** Why Re-render is not possible: no saved music, a changed text, or no approved entry. */
  no_rerender: "music" | "text" | "entry" | null;
};
