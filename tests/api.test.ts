import { afterEach, expect, it, vi } from "vitest";
import { api, ApiError, savedText } from "@/lib/api";
import { emptyEntry } from "@/lib/month";

const answer = (status: number, body: unknown) => vi.stubGlobal("fetch", vi.fn(async () =>
  new Response(JSON.stringify(body), { status })));
afterEach(() => vi.unstubAllGlobals());

it("sends the guard header and the texts exactly as typed", async () => {
  answer(200, { entries: [], sha: "x" });
  const odd = ` ${String.fromCodePoint(0xb95, 0xbcb, 0x200c)}\u2028 `;
  await api.saveEntry({ ...emptyEntry("2026-12-20"), quote: odd }, "s");
  const [path, init] = vi.mocked(fetch).mock.calls[0];
  expect(path).toBe("/api/save_entry");
  expect((init!.headers as Record<string, string>)["X-Tamily"]).toBe("1");
  expect(JSON.parse(init!.body as string).entry.quote).toBe(odd);
});
it("shows the server's own message", async () => {
  answer(409, { error: "A Short is being made" });
  await expect(api.create("2026-12-20")).rejects.toMatchObject({
    status: 409, message: "A Short is being made" });
});
it("no answer at all = Tamily is not running", async () => {
  vi.stubGlobal("fetch", vi.fn(async () => { throw new TypeError("failed"); }));
  const e = await api.runs().catch((x) => x);
  expect(e).toBeInstanceOf(ApiError);
  expect(e.status).toBe(0);
});
it("says when GitHub does not have the save yet", () => {
  expect(savedText("Saved.", { push_note: null })).toBe("Saved.");
  expect(savedText("Saved.", { push_note: "Not sent yet." })).toBe("Saved. Not sent yet.");
});
