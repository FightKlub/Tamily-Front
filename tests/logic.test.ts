// No Tamil is typed here: Tamil stand-ins are built from code points (rule: never retype a quote).
import { describe, expect, it } from "vitest";
import * as M from "@/lib/month";
import * as P from "@/lib/progress";
import type { StageRow } from "@/lib/types";
import { splitUploadText } from "@/lib/upload";

const TA = String.fromCodePoint(0xb95, 0xbcb, 0xb9f, 0xbcd, 0x20, 0xb85);
const entry = (date: string, quote: string) => ({ ...M.emptyEntry(date), quote });
const row = (group: string, stage: string, status: string, more = {}): StageRow => ({
  group, stage, attempt: 1, status, duration_s: 1, error: null, note: null, cause: null, fix: null,
  log_tail: null, ...more });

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
    expect(M.approveNeeds({ ...full, author_id: M.NO_AUTHOR }, "")).toEqual([]);
  });
});

describe("progress", () => {
  const running = { state: "running" as const };
  it("shows every stage, the rest as waiting, and counts retries", () => {
    const g = P.groupStages(running, [
      row("plan", "load_job", "done"), row("plan", "director", "done"),
      row("plan", "validate_plan", "done"), row("assets", "asset_resolver", "done"),
      row("build", "critic", "failed"), row("build", "retry_router", "done"),
      row("build", "render", "running", { attempt: 2 }),
    ]);
    expect(g.map((x) => x.label)).toEqual(["Plan", "Assets", "Build"]);
    const build = Object.fromEntries(g[2].stages.map((s) => [s.stage, s.status]));
    expect(build).toEqual({ render: "running", critic: "failed", upload_text: "waiting",
      publish: "waiting", retry_router: "done" });
    expect(g[2].stages[0].attempt).toBe(2);
    expect(P.progressOf(g)).toEqual({ at: 6, of: 9, percent: 56 });
  });
  it("music steps are listed but do not move the bar", () => {
    const base = [row("assets", "asset_resolver", "running"), row("assets", "music_gen", "running")];
    const more = [...base, row("assets", "music:gpu_check", "done"),
      row("assets", "music:music_gen", "running")];
    const g = P.groupStages(running, more);
    expect(g[1].stages.map((s) => s.label)).toEqual(
      ["Music + background", "Graphics card", "Make music"]);
    expect(P.progressOf(g)).toEqual(P.progressOf(P.groupStages(running, [base[0]])));
  });
  it("stages after a stop were not run; an unknown error has its log", () => {
    const g = P.groupStages({ state: "failed" }, [
      row("plan", "load_job", "failed", { error: "boom", log_tail: "tail" })]);
    expect(g[0].stages[1].status).toBe("skipped");
    const [p] = P.problemsOf(g, "failed");
    expect(p).toMatchObject({ stage: "load_job", error: "boom", log: "tail" });
    expect(p.cause).toMatch(/see the log/);
  });
  it("a missing graphics card is one problem, not three (as in the real run)", () => {
    const why = { cause: "The GPU is not visible", fix: "Restart", error: "no GPU" };
    const g = P.groupStages({ state: "failed" }, [
      row("assets", "asset_resolver", "failed", { ...why, log_tail: "trace" }),
      row("assets", "music_gen", "failed", why), row("assets", "music:gpu_check", "failed", why)]);
    const cards = P.problemsOf(g, "failed");
    expect(cards).toHaveLength(1);
    expect(cards[0]).toMatchObject({ stage: "music:gpu_check", fix: "Restart", log: "trace" });
  });
  it("a failure the run got past is not shown as the end of the run", () => {
    const g = P.groupStages({ state: "done" }, [
      row("plan", "validate_plan", "failed", { error: "colour used" })]);
    const [p] = P.problemsOf(g, "done");
    expect(p.passed).toBe(true);
    expect(p.action).toMatch(/went on/);
  });
  it("of two failed stages, only the one that crashed ended the run", () => {
    const g = P.groupStages({ state: "failed" }, [
      row("plan", "validate_plan", "failed", { error: "colour used" }),
      row("build", "render", "failed", { error: "boom", log_tail: "trace" })]);
    expect(P.problemsOf(g, "failed").map((p) => [p.stage, p.passed])).toEqual(
      [["validate_plan", true], ["render", false]]);
  });
  it("a flagged Short asks for a look, and a finished run has a full bar", () => {
    const g = P.groupStages({ state: "done" }, [
      row("build", "critic", "failed", { error: "ocr" }), row("build", "human_review", "fallback")]);
    const cards = P.problemsOf(g, "done");
    expect(cards).toHaveLength(1);
    expect(cards[0].fix).toMatch(/Watch the video/);
    expect(P.progressOf(g, "done").percent).toBe(100);
  });
  it("fallback and stalled stages get a card with the server's cause and fix", () => {
    const g = P.groupStages({ state: "stalled" }, [
      row("plan", "director", "fallback", { note: "429", cause: "limit", fix: "wait" }),
      row("build", "render", "stalled", { cause: "closed", fix: "Press Retry stage" })]);
    const [a, b] = P.problemsOf(g, "failed");
    expect(a).toMatchObject({ error: "429", cause: "limit", fix: "wait" });
    expect(a.action).toMatch(/fallback/);
    expect(b).toMatchObject({ cause: "closed", fix: "Press Retry stage" });
    expect(g[2].stages.at(-1)!.status).toBe("waiting");
  });
  it("a run stopped by its entry says so and offers no Retry", () => {
    const why = "entry 2026-12-20 is not approved";
    const g = P.groupStages({ state: "stopped" }, [
      row("plan", "load_job", "failed", { error: why })]);
    expect(P.problemsOf(g, "stopped", "create")).toMatchObject([
      { error: why, passed: false, retry: false, action: "The run stopped here." }]);
    expect(P.problemsOf(g, "stopped")[0].fix).toMatch(/Correct the entry/);
  });
  it("Retry is not offered when a re-render has no saved music", () => {
    const g = P.groupStages({ state: "failed" }, [
      row("assets", "asset_resolver", "failed", { error: "nothing saved", log_tail: "t" })]);
    expect(P.problemsOf(g, "failed", "rerender")[0].retry).toBe(false);
    expect(P.problemsOf(g, "failed", "create")[0].retry).toBe(true);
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
