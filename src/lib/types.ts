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
export type Run = {
  id: number; run_key: string | null; kind: string; entry_date: string | null; mode: string | null;
  shown_state: string; flagged: boolean; note: string | null; actions_url: string | null;
  started_at: string | null; created_at: string; duration_s: number;
};
export type StageRow = {
  id: number; run_id: number; stage_group: string; stage: string; attempt: number;
  shown_status: string; duration_s: number | null; error: string | null; note: string | null;
  cause: string | null; fix: string | null; log_tail: string | null; log_url: string | null;
};
export type Job = {
  id: number; entry_date: string; mode: Mode; state: string; run_key: string | null;
  error: string | null; created_at: string; retry_from: string | null;
};
export type Worker = { name: string; seen_at: string };
