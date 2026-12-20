// Everything goes to the local server that also serves this page (Tamily-back, app/).
import type { Author, DayFiles, Entry, Mode, MonthData, Run, RunDetail } from "./types";

/** `status` 0 = the server did not answer at all (Tamily is not running). */
export class ApiError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
  }
}

async function call<T>(path: string, init?: RequestInit): Promise<T> {
  let r: Response;
  try {
    r = await fetch(path, { cache: "no-store", ...init });
  } catch {
    throw new ApiError("Tamily is not running.", 0);
  }
  const out = await r.json().catch(() => ({}));
  if (!r.ok) throw new ApiError(out.error ?? `Error ${r.status}`, r.status);
  return out as T;
}
const get = <T>(path: string, query: Record<string, string> = {}) => {
  const q = new URLSearchParams(query).toString();
  return call<T>(q ? `${path}?${q}` : path);
};
const post = <T>(path: string, body: object) => call<T>(path, {
  method: "POST", body: JSON.stringify(body),
  headers: { "Content-Type": "application/json", "X-Tamily": "1" } });

/** `push_note`: saved here, but not on GitHub yet. */
export type Saved = { sha: string; commit: string | null; pushed: boolean; push_note: string | null };
export const api = {
  month: (m: string) => get<MonthData>("/api/month", { m }),
  saveEntry: (entry: Entry, sha: string | null) =>
    post<Saved & { entries: Entry[] }>("/api/save_entry", { entry, sha }),
  saveAuthor: (a: Pick<Author, "id" | "name_ta">, sha: string) =>
    post<Saved>("/api/save_author", { ...a, sha }),
  saveStyles: (text: string, sha: string) => post<Saved>("/api/save_styles", { text, sha }),
  draft: (quote: string, author: string, source: string) =>
    post<{ translation_en: string; meaning: string }>("/api/draft", { quote, author, source }),
  create: (date: string, mode: Mode = "create", simulate?: string) =>
    post<{ run: string }>("/api/create", { date, mode, simulate }),
  retry: (run: string, stage: string) => post<{ run: string }>("/api/retry", { run, stage }),
  runs: () => get<{ runs: Run[]; active: string | null }>("/api/runs"),
  run: (key: string) => get<RunDetail>(`/api/runs/${encodeURIComponent(key)}`),
  day: (d: string) => get<DayFiles>("/api/day", { d }),
  openFolder: (date: string) => post<{ opened: string }>("/api/open_folder", { date }),
  remove: (date: string) => post<{ deleted: string[]; history: Pick<Saved, "push_note"> }>(
    "/api/delete", { date }),
};
export const videoUrl = (f: DayFiles) => `/api/files/${f.date}/short.mp4?v=${f.version}`;

export const message = (e: unknown) => (e instanceof Error ? e.message : String(e));
/** The message after a save, with the push note if GitHub does not have it yet. */
export const savedText = (ok: string, s: Pick<Saved, "push_note">) =>
  s.push_note ? `${ok} ${s.push_note}` : ok;
