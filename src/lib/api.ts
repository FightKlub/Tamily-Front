import { createClient } from "@supabase/supabase-js";
import { SUPABASE_KEY, SUPABASE_URL } from "./config";
import type { Author, Entry, Mode, MonthData } from "./types";

// Every call reports whether Supabase could be reached: a paused project answers 540 or not at all.
type Listener = (reachable: boolean) => void;
const listeners = new Set<Listener>();
export function onReachable(fn: Listener): () => void {
  listeners.add(fn);
  return () => void listeners.delete(fn);
}

export async function watchedFetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  try {
    const r = await fetch(input, init);
    listeners.forEach((fn) => fn(r.status !== 540));
    return r;
  } catch (e) {
    if (!(e instanceof DOMException && e.name === "AbortError")) listeners.forEach((fn) => fn(false));
    throw e;
  }
}

export const supabase = createClient(SUPABASE_URL, SUPABASE_KEY, { global: { fetch: watchedFetch } });

export class ApiError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
  }
}

async function call<T>(action: string, body: object = {}): Promise<T> {
  const { data } = await supabase.auth.getSession();
  let r: Response;
  try {
    r = await watchedFetch(`${SUPABASE_URL}/functions/v1/tamily-api`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json", apikey: SUPABASE_KEY,
        Authorization: `Bearer ${data.session?.access_token ?? ""}`,
      },
      body: JSON.stringify({ action, ...body }),
    });
  } catch {
    throw new ApiError("Could not reach Supabase.", 0);
  }
  const out = await r.json().catch(() => ({}));
  if (!r.ok) throw new ApiError(out.error ?? `Error ${r.status}`, r.status);
  return out as T;
}

type Saved = { sha: string; commit: string | null };
export const api = {
  load: (month: string) => call<MonthData>("load", { month }),
  saveEntry: (entry: Entry, sha: string | null) =>
    call<Saved & { entries: Entry[] }>("save_entry", { entry, sha }),
  saveAuthor: (a: Pick<Author, "id" | "name_ta">, sha: string) =>
    call<Saved>("save_author", { ...a, sha }),
  saveStyles: (text: string, sha: string) => call<Saved>("save_styles", { text, sha }),
  draft: (quote: string, author: string, source: string) =>
    call<{ translation_en: string; meaning: string }>("draft", { quote, author, source }),
  create: (date: string, mode: Mode = "create", simulate?: string) =>
    call<{ job: number }>("create", { date, mode, simulate }),
  retry: (run_key: string, stage: string) => call<{ job: number }>("retry", { run_key, stage }),
  remove: (date: string) => call<{ deleted: string[] }>("delete", { date }),
};

export const message = (e: unknown) => (e instanceof Error ? e.message : String(e));

/** Is Supabase there at all? The answer reaches the listeners. */
export const ping = () => watchedFetch(`${SUPABASE_URL}/auth/v1/health`, {
  headers: { apikey: SUPABASE_KEY } }).catch(() => undefined);
