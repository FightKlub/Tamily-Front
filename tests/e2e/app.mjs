// Clicks through the whole app in Edge, against the real server in a throwaway copy (WSL, :3010).
//   npm run build && npm run e2e
// Only Gemini and the music step are fake (Tamily-back tests/e2e). Nothing of the owner is touched.
//   npm run e2e -- --real    real Gemini and real music on the GPU, about 12 min, fewer steps
import assert from "node:assert/strict";
import { execFileSync, spawn } from "node:child_process";
import { mkdirSync } from "node:fs";
import { resolve } from "node:path";
import { chromium } from "playwright-core";

const REAL = process.argv.includes("--real");
const LONG = REAL ? 600_000 : 90_000;
const URL_ = "http://localhost:3010";
const SHOTS = resolve(process.env.SHOTS ?? "out-e2e");
mkdirSync(SHOTS, { recursive: true });
const wsl = (...a) => execFileSync("wsl", ["-d", "Ubuntu", "--", ...a], { encoding: "utf8" }).trim();
const HOME = `${wsl("printenv", "HOME")}/tamily-e2e`;
const git = (...a) => wsl("git", "-C", `${HOME}/repo`, ...a);
const back = wsl("wslpath", "-a", resolve("../Tamily-back").replaceAll("\\", "/"));
const exists = (p) => { try { wsl("test", "-e", p); return true; } catch { return false; } };
const history = () => JSON.parse(wsl("cat", `${HOME}/repo/config/history.json`));
const assets = (d) => JSON.parse(wsl("cat", `${HOME}/store/entries/${d}/assets.json`));

let server;
async function serve(how) {
  server = spawn("wsl", ["-d", "Ubuntu", "--", "bash", `${back}/tests/e2e/serve.sh`, how, ...(REAL ? ["--real"] : [])]);
  server.stderr.on("data", (d) => /Error|Traceback/.test(d) && console.error(String(d)));
  await new Promise((ok, no) => {
    server.stdout.on("data", (d) => String(d).includes("serving") && ok());
    server.on("exit", (c) => no(new Error(`server stopped (${c})`)));
  });
  for (let i = 0; ; i++) { // Windows sees a new WSL port a moment later
    if (await fetch(`${URL_}/api/health`).then((r) => r.ok, () => false)) return;
    if (i > 100) throw new Error("the server does not answer from Windows");
    await new Promise((ok) => setTimeout(ok, 200));
  }
}
const stop = () => { try { wsl("pkill", "-f", "tests/e2e/server[.]py"); } catch { /* gone */ } };

let n = 0;
async function step(name, fn) {
  const t = Date.now();
  await fn();
  console.log(`ok ${++n} - ${name} (${((Date.now() - t) / 1000).toFixed(1)} s)`);
}

stop();
await serve("new");
const browser = await chromium.launch({ channel: "msedge" });
const context = await browser.newContext({ viewport: { width: 1280, height: 900 },
  permissions: ["clipboard-read", "clipboard-write"] });
const page = await context.newPage();
page.setDefaultTimeout(15_000);
const errors = [];
page.on("pageerror", (e) => errors.push(String(e)));
let polls = [];
page.on("request", (r) => r.url().endsWith("/api/runs") && polls.push(Date.now()));
let answer = true;
page.on("dialog", (d) => (answer ? d.accept() : d.dismiss()));
const button = (name) => page.getByRole("button", { name, exact: true });
const shot = (name) => page.screenshot({ path: `${SHOTS}/${name}.png`, fullPage: true }) // only to look at
  .catch((e) => console.log(`  no picture ${name}: ${e.message.split("\n")[0]}`));
const good = (t, timeout = 15_000) => page.locator(".note.good", { hasText: t }).waitFor({ timeout });
const tab = (name) => page.locator("nav button", { hasText: name }).click();
const finished = (state, timeout = LONG) =>
  page.locator(`section[data-run] .badge.${state}`).first().waitFor({ timeout });
const pressedRun = async (fn) => { // run the click, wait until the panel shows the new run
  const old = await page.locator("section[data-run]").getAttribute("data-run").catch(() => null);
  await fn();
  await page.waitForFunction((o) => {
    const e = document.querySelector("section[data-run]");
    return e && e.getAttribute("data-run") !== o;
  }, old);
};

try {
  const month = wsl("date", "+%Y-%m");
  const DAY = `${month}-28`;
  const label = new Date(`${DAY}T00:00:00Z`).toLocaleDateString("en-GB",
    { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });
  // Tamil is never typed here: words of the first saved quote, in another order, with a joiner
  let quote;

  await step("the app opens, no login", async () => {
    await page.goto(URL_);
    await page.getByRole("heading", { name: "Tamily" }).waitFor();
    await page.locator(".day").first().waitFor();
    const m = await page.evaluate(() => fetch("/api/month?m=2026-12").then((r) => r.json()));
    quote = m.entries[0].quote.split(" ").reverse().join(" ") + String.fromCodePoint(0x200c);
    await shot("1-month");
  });

  await step("save writes one commit and the exact bytes", async () => {
    await page.locator(".day", { hasText: label }).click();
    await page.getByLabel("Quote (Tamil)").fill(quote);
    await page.locator("label", { hasText: "Author" }).locator("select").first().selectOption("none");
    await page.getByText("No author line on the video").waitFor();
    await page.locator("label", { hasText: "Author" }).locator("select").first().selectOption({ index: 2 }); // the first real author
    await page.getByLabel("Source").fill("Test source");
    const before = Number(git("rev-list", "--count", "HEAD"));
    await button("Save").click();
    await good("Saved.");
    assert.equal(Number(git("rev-list", "--count", "HEAD")), before + 1);
    assert.equal(git("show", "--name-only", "--format=", "HEAD"), `config/content/${month}.yaml`);
    assert.equal(git("rev-parse", "HEAD"), wsl("git", "--git-dir", `${HOME}/github.git`, "rev-parse", "HEAD"));
    await page.reload();
    await page.locator(".day", { hasText: label }).click();
    assert.equal(await page.getByLabel("Quote (Tamil)").inputValue(), quote);
  });

  await step("a late answer leaves the text typed for another day alone", async () => {
    const next = new Date(`${month}-27T00:00:00Z`).toLocaleDateString("en-GB",
      { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });
    const source = page.getByLabel("Source");
    for (const [path, name] of [["draft", "Draft with Gemini"], ["save_entry", "Save"]]) {
      let free;
      const held = new Promise((ok) => { free = ok; });
      await page.route(`**/api/${path}`, async (r) => { await held; await r.continue(); });
      if (path === "save_entry") await source.fill("Late source");
      await button(name).click();
      await page.locator(".day", { hasText: next }).click();
      await source.fill(`typed during ${path}`);
      const answered = page.waitForResponse(`**/api/${path}`, { timeout: 120_000 });
      free();
      await (await answered).finished();
      await page.waitForTimeout(500);
      assert.equal(await source.inputValue(), `typed during ${path}`);
      await page.unroute(`**/api/${path}`);
      await page.locator(".day", { hasText: label }).click();
    }
    assert.equal(await source.inputValue(), "Late source");
    assert.equal(await page.getByLabel("Quote (Tamil)").inputValue(), quote);
  });

  await step("author name, draft, approve", async () => {
    await page.locator(".note label", { hasText: "in Tamil" }).locator("input").fill(quote.split(" ").slice(0, 2).join(" "));
    await button("Save name").click();
    await good("name saved");
    await button("Draft with Gemini").click();
    await good("Draft ready", 120_000);
    await button("Approve and save").click();
    await good("Approved and saved");
    assert.ok(await page.getByLabel("Quote (Tamil)").isDisabled());
    await shot("2-approved");
  });

  let made;
  await step("Generate: the panel moves by itself, about every 5 s", async () => {
    polls = [];
    await button("Generate").click();
    await page.locator("section[data-run] .badge.running").waitFor();
    await page.locator("li.step", { hasText: "Make music" }).waitFor({ timeout: 90_000 });
    await shot("3-progress");
    await tab("Month");
    assert.ok(await button("Generate").isDisabled());
    await tab("Progress");
    await finished("done");
    const gaps = polls.slice(2).map((t, i) => t - polls[i + 1]);
    // real music: while the model loads (about 20 s) the whole laptop is slow to answer
    const typical = [...gaps].sort((x, y) => x - y)[Math.floor(gaps.length / 2)];
    assert.ok(typical > 4500 && typical < 5500 && Math.min(...gaps) > 4500, `poll gaps ${gaps}`);
    assert.ok(Math.max(...gaps) < (REAL ? 30_000 : 7500), `poll gaps ${gaps}`);
    console.log(`  updates every ${typical} ms, longest ${Math.max(...gaps)} ms`);
    made = assets(DAY);
    if (REAL) console.log("  stages:", (await page.locator(".groups li").allInnerTexts())
      .map((t) => t.replace(/\s+/g, " ")).join(" | "));
    await page.waitForFunction(() => { // the preview shows the text (1 s), not the black fade-in
      const v = document.querySelector("video");
      return v && v.readyState >= 2 && !v.seeking && v.currentTime === 1;
    }, null, { timeout: 60_000 });
    await shot("4-done");
  });

  await step("the video plays and seeks", async () => {
    const v = await page.locator("video").evaluate(async (el) => {
      el.muted = true;
      await el.play();
      el.currentTime = 10;
      await new Promise((ok) => el.addEventListener("seeked", ok, { once: true }));
      await new Promise((ok) => setTimeout(ok, 500));
      return { w: el.videoWidth, h: el.videoHeight, d: el.duration, t: el.currentTime };
    });
    assert.deepEqual([v.w, v.h], [1080, 1920]);
    assert.ok(v.d > 14 && v.d <= 15.05 && v.t > 10.1, JSON.stringify(v));
  });

  await step("Copy and Open folder", async () => {
    const file = wsl("cat", `${HOME}/Videos/${DAY}/upload.txt`);
    for (const part of ["Title", "Description", "Hashtags"]) {
      await button(`Copy ${part}`).click();
      const got = (await page.evaluate(() => navigator.clipboard.readText())).replaceAll("\r\n", "\n");
      assert.ok(got && file.includes(got), part);
    }
    await button("Open folder").click();
    await page.waitForFunction(() => ![...document.querySelectorAll("button")]
      .find((b) => b.textContent === "Re-render").disabled);
    assert.match(wsl("cat", `${HOME}/opened.txt`), new RegExp(`${DAY}$`));
  });

  await step("Re-render keeps music and colour", async () => {
    await pressedRun(() => button("Re-render").click());
    await finished("done");
    const now = assets(DAY);
    assert.deepEqual([now.track, now.colour_hex], [made.track, made.colour_hex]);
  });

  await step("Regenerate fresh: new music and colour, the old is recorded", async () => {
    await page.locator("video").waitFor();
    await pressedRun(() => button("Regenerate fresh").click());
    await finished("done");
    const now = assets(DAY);
    assert.notEqual(now.track.id, made.track.id);
    assert.notEqual(now.track.seed, made.track.seed);
    assert.notEqual(now.colour_hex, made.colour_hex);
    const row = history().find((h) => h.music_track === made.track.id);
    assert.equal(row.status, "discarded");
  });

  await step("after a text change Re-render is off, and says why", async () => {
    await tab("Month");
    await page.locator("video").waitFor();
    assert.ok(await button("Re-render").isEnabled());
    await button("Unlock to edit").click();
    await page.getByText("This day is not approved now").waitFor();
    await page.getByLabel("English translation").fill("Another translation.");
    await button("Approve and save").click();
    await page.getByText("you changed the text after this Short was made").waitFor();
    assert.ok(await button("Re-render").isDisabled() && await button("Regenerate fresh").isEnabled());
    await tab("Progress");
  });

  await step("a failed render shows its log; Retry stage goes on from there", async () => {
    await page.getByText("Test tools").click();
    const before = wsl("cat", `${HOME}/repo/config/history.json`);
    const test = async (kind, state) => {
      await page.getByLabel("Kind of test").selectOption(kind);
      await pressedRun(() => button("Start a test run").click());
      await finished(state);
    };
    await test("unknown_error", "failed");
    await button("View log").click();
    assert.match(await page.locator("pre").textContent(), /simulated unexpected failure/);
    await shot("5-failed");
    const track = assets("2099-01-01").track;
    await pressedRun(() => button("Retry stage").click());
    await finished("done");
    assert.equal(await page.locator("li.step").count(), 0, "no music step in the retry");
    assert.deepEqual(assets("2099-01-01").track, track);

    if (REAL) return;
    await test("music_no_gpu", "failed");
    const gpu = page.locator("article", { hasText: "NVIDIA GPU is not visible" });
    assert.equal(await gpu.count(), 1, "one problem, one card");
    await shot("5b-no-gpu");
    await test("critic_render", "done");
    await page.locator(".note.bad", { hasText: "Check before you upload" }).waitFor();
    await shot("6-flagged");
    await test("llm_429", "done");
    assert.match(await page.locator("article", { hasText: "Upload text" }).textContent(), /rate limit/i);
    assert.equal(wsl("cat", `${HOME}/repo/config/history.json`), before, "history untouched");
  });

  if (!REAL) await step("a killed run shows stalled", async () => {
    await page.getByLabel("Kind of test").selectOption("");
    await pressedRun(() => button("Start a test run").click());
    await page.locator("li.step", { hasText: "Make music" }).waitFor({ timeout: 90_000 });
    wsl("pkill", "-9", "-f", "fake_agent[.]run");
    await finished("stalled", 15_000);
    await page.getByText("Press Retry stage: it starts again").waitFor();
  });

  if (!REAL) await step("a day without an entry stops, with the fix and no Retry", async () => {
    await pressedRun(() => page.evaluate((date) => fetch("/api/create", { method: "POST",
      headers: { "Content-Type": "application/json", "X-Tamily": "1" },
      body: JSON.stringify({ date, mode: "create" }) }), `${month}-27`));
    await finished("stopped");
    await page.getByText("Correct the entry on the Month screen").waitFor();
    assert.equal(await button("Retry stage").count(), 0);
  });

  await step("Delete asks first, then removes the files; entry and history stay", async () => {
    await tab("Month");
    await page.locator("video").waitFor();
    await page.locator("video").evaluate((el) => { el.muted = true; return el.play(); });
    answer = false;
    await button("Delete").click();
    assert.ok(exists(`${HOME}/Videos/${DAY}/short.mp4`));
    answer = true;
    const rows = history().length;
    await button("Delete").click();
    await good("Deleted.");
    assert.ok(!exists(`${HOME}/Videos/${DAY}`) && !exists(`${HOME}/store/entries/${DAY}`));
    assert.ok(history().length >= rows && git("status", "--porcelain") === "");
    assert.equal(await page.getByLabel("Quote (Tamil)").inputValue(), quote);
  });

  await step("styles: a mistake is refused, a good change is saved", async () => {
    await tab("Styles");
    const box = page.getByLabel("Styles file");
    const text = await box.inputValue();
    await box.fill(text.replace("defaults:", "defaults_x:"));
    await button("Save styles").click();
    await page.locator(".note.bad", { hasText: "Not saved" }).waitFor();
    await box.fill(`${text}# note\n`);
    await button("Save styles").click();
    await good("Saved.");
    await shot("7-styles");
  });

  await step("server off: a clear message; it recovers by itself", async () => {
    stop();
    await page.getByText("Tamily is not running.").waitFor({ timeout: 15_000 });
    await shot("8-offline");
    await serve("again");
    await page.getByText("Tamily is not running.").waitFor({ state: "detached", timeout: 15_000 });
  });

  await step("a small window has no sideways scrolling", async () => {
    await page.setViewportSize({ width: 400, height: 800 });
    for (const t of ["Month", "Progress", "Styles"]) {
      await tab(t);
      const over = await page.evaluate(() =>
        document.documentElement.scrollWidth - document.documentElement.clientWidth);
      assert.ok(over <= 0, `${t}: ${over}px too wide`);
    }
  });
  assert.deepEqual(errors, []);
  console.log(`all ${n} passed; pictures in ${SHOTS}`);
} catch (e) {
  await shot("failed");
  console.error(e);
  process.exitCode = 1;
} finally {
  await browser.close();
  stop();
}
