// No Tamil is typed here: Tamil stand-ins are built from code points (rule: never retype a quote).
import { describe, expect, it } from "vitest";
import * as M from "@/lib/month";
import * as P from "@/lib/progress";
import type { StageRow } from "@/lib/types";
import { splitUploadText } from "@/lib/upload";

const TA = String.fromCodePoint(0xb95, 0xbcb, 0xb9f, 0xbcd, 0x20, 0xb85);
const entry = (date: string, quote: string) => ({ ...M.emptyEntry(date), quote });
const row = (id: number, group: string, stage: string, status: string, more = {}): StageRow => ({
  id, run_id: 1, stage_group: group, stage, attempt: 1, shown_status: status, duration_s: 1,
  error: null, note: null, cause: null, fix: null, log_tail: null, log_url: null, ...more });

describe("month", () => {
  it("lists days and months", () => {
    expect(M.daysOf("2028-02")).toHaveLength(29);
    expect(M.daysOf("2026-12").at(-1)).toBe("2026-12-31");
    expect(M.shiftMonth("2026-12", 1)).toBe("2027-01");
    expect(M.shiftMonth("2026-01", -1)).toBe("2025-12");
  });
  it("warns about empty days from today on", () => {
    const gaps = M.missingDays("2026-12", [entry("2026-12-30", TA)], "2026-12-29");
    expect(gaps).toEqual(["2026-12-29", "2026-12-31"]);
  });
  it("warns about a quote used before", () => {
    const e = entry("2026-12-20", ` ${TA}${String.fromCodePoint(0x200c)} `);
    expect(M.usedBefore(e, [entry("2026-12-15", TA)], [])).toMatch(/already used/);
    const h = { date: "2026-11-01", quote: TA, status: "published" };
    expect(M.usedBefore(e, [], [h])).toMatch(/already made/);
    expect(M.usedBefore(e, [], [{ ...h, status: "discarded" }])).toBeNull();
    expect(M.usedBefore(e, [e], [{ ...h, date: e.date }])).toBeNull();
    expect(M.usedBefore(entry("2026-12-21", " "), [entry("2026-12-22", "")], [])).toBeNull();
  });
  it("says what Approve still needs", () => {
    expect(M.approveNeeds(entry("2026-12-20", ""), "")).toHaveLength(4);
    const full = { ...entry("2026-12-20", TA), author_id: "x", meaning: TA, translation_en: "T" };
    expect(M.approveNeeds(full, "")).toEqual(["the author's name in Tamil"]);
    expect(M.approveNeeds(full, TA)).toEqual([]);
  });
});

describe("progress", () => {
  const running = { kind: "short", shown_state: "running" };
  it("groups stages, keeps the last attempt, shows the rest as waiting", () => {
    const rows = [
      row(1, "plan", "load_job", "done"), row(2, "plan", "director", "done"),
      row(3, "plan", "validate_plan", "done"), row(4, "assets", "asset_resolver", "done"),
      row(5, "build", "render", "done"), row(6, "build", "critic", "failed"),
      row(7, "build", "retry_router", "done"),
      row(8, "build", "render", "running", { attempt: 2 }),
    ];
    const g = P.groupStages(running, rows);
    expect(g.map((x) => x.label)).toEqual(["Plan", "Assets", "Build"]);
    const build = Object.fromEntries(g[2].stages.map((s) => [s.stage, s.status]));
    expect(build).toEqual({ render: "running", critic: "failed", upload_text: "waiting",
      publish: "waiting", retry_router: "done" });
    expect(g[2].stages[0].attempt).toBe(2);
    expect(P.progressOf(g)).toEqual({ at: 6, of: 9, percent: 56 });
  });
  it("stages after a stop were not run", () => {
    const g = P.groupStages({ kind: "short", shown_state: "failed" }, [
      row(1, "plan", "load_job", "failed", { error: "boom", log_tail: "tail" })]);
    expect(g[0].stages[1].status).toBe("skipped");
    const [p] = P.problemsOf(g);
    expect(p).toMatchObject({ stage: "load_job", error: "boom", log: "tail" });
    expect(p.cause).toMatch(/see the log/);
  });
  it("fallback and stalled stages get a card; known causes are shown", () => {
    const g = P.groupStages({ kind: "short", shown_state: "stalled" }, [
      row(1, "plan", "director", "fallback", { note: "429", cause: "limit", fix: "wait" }),
      row(2, "build", "render", "stalled")]);
    const [a, b] = P.problemsOf(g);
    expect(a).toMatchObject({ error: "429", cause: "limit", fix: "wait" });
    expect(a.action).toMatch(/fallback/);
    expect(b.fix).toMatch(/worker/);
  });
  it("refill runs show the Kaggle steps", () => {
    const g = P.groupStages({ kind: "refill", shown_state: "done" }, [
      row(1, "assets", "kaggle:music_gen:calm-0a99e19e", "done")]);
    expect(g).toHaveLength(1);
    expect(g[0].stages[0].label).toBe("Music gen (calm-0a99e19e)");
  });
  it("durations", () => {
    expect([P.duration(null), P.duration(4.4), P.duration(125), P.duration(3720)])
      .toEqual(["", "4 s", "2 min 5 s", "1 h 2 min"]);
  });
});

it("upload text is split without changing it", () => {
  const text = `TITLE\n${TA} | T\n\nDESCRIPTION\n${TA}\n— ${TA}\n\nA b\n\n${TA}\n\nSource: x\n\nHASHTAGS\n#a #b\n`;
  expect(splitUploadText(text)).toEqual({
    title: `${TA} | T`, description: `${TA}\n— ${TA}\n\nA b\n\n${TA}\n\nSource: x`, hashtags: "#a #b" });
  expect(splitUploadText("hello")).toBeNull();
});
