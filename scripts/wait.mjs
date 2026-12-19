// wait.mjs [seconds]: exit 0 as soon as Tamily answers, 1 if it does not in that time.
const until = Date.now() + 1000 * Number(process.argv[2] ?? 0);
const url = `http://localhost:${process.env.TAMILY_PORT ?? 3000}/api/health`;
const answers = () => fetch(url, { signal: AbortSignal.timeout(2000) })
  .then(async (r) => r.ok && (await r.json()).ok === true).catch(() => false);
let ok = await answers();
while (!ok && Date.now() < until) {
  await new Promise((r) => setTimeout(r, 300));
  ok = await answers();
}
process.exitCode = ok ? 0 : 1;
