import type { Entry, HistoryRow } from "./types";

const pad = (n: number) => String(n).padStart(2, "0");

export function localDay(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function daysOf(month: string): string[] {
  const [y, m] = month.split("-").map(Number);
  const n = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return Array.from({ length: n }, (_, i) => `${month}-${pad(i + 1)}`);
}

export function shiftMonth(month: string, by: number): string {
  const [y, m] = month.split("-").map(Number);
  const d = new Date(Date.UTC(y, m - 1 + by, 1));
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}`;
}

export function dayLabel(date: string, opts: Intl.DateTimeFormatOptions = {
  weekday: "short", day: "numeric", month: "short" }): string {
  return new Date(`${date}T00:00:00Z`).toLocaleDateString("en-GB", { ...opts, timeZone: "UTC" });
}

// same rule as the pipeline's quote_key: for COMPARING only, never saved
const INVISIBLE = new RegExp(
  `[${String.fromCharCode(0x200b, 0x200c, 0x200d, 0x2060, 0xfeff)}]`, "g");
export function quoteKey(q: string): string {
  return q.normalize("NFC").replace(INVISIBLE, "").split(/\s+/).filter(Boolean).join(" ");
}

export function emptyEntry(date: string): Entry {
  return { date, quote: "", author_id: "", source: "", background: "", music: "", layout: "",
    meaning: "", translation_en: "", approved: false };
}

/** Where this quote was used before (another day of the month, or a published Short), or null. */
export function usedBefore(e: Entry, entries: Entry[], history: HistoryRow[]): string | null {
  const key = quoteKey(e.quote);
  if (!key) return null;
  const twin = entries.find((x) => x.date !== e.date && quoteKey(x.quote) === key);
  if (twin) return `This quote is already used on ${dayLabel(twin.date)}.`;
  const made = history.find((h) =>
    h.status === "published" && h.date !== e.date && quoteKey(h.quote) === key);
  return made ? `A Short with this quote was already made (${made.date}).` : null;
}

/** Days of the month, from today on, that have no entry yet. */
export function missingDays(month: string, entries: Entry[], today: string): string[] {
  const have = new Set(entries.map((e) => e.date));
  return daysOf(month).filter((d) => d >= today && !have.has(d));
}

/** author_id of a day shown without any author line (same word as the pipeline). */
export const NO_AUTHOR = "none";

/** What is still needed before Approve. */
export function approveNeeds(e: Entry, authorTa: string): string[] {
  const out: string[] = [];
  if (!e.quote.trim()) out.push("the quote");
  if (!e.author_id) out.push("the author");
  else if (e.author_id !== NO_AUTHOR && !authorTa) out.push("the author's name in Tamil");
  if (!e.translation_en.trim()) out.push("the English translation");
  if (!e.meaning.trim()) out.push("the Tamil meaning");
  return out;
}

export function sameEntry(a: Entry, b: Entry): boolean {
  return (Object.keys(a) as (keyof Entry)[]).every((k) => a[k] === b[k]);
}
