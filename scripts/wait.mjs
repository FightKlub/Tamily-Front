// wait.mjs [seconds]: exit 0 as soon as Tamily answers, 1 if nothing does in that time,
// 2 if another program is using the port.
const until = Date.now() + 1000 * Number(process.argv[2] ?? 0);
const url = `http://localhost:${process.env.TAMILY_PORT ?? 3000}/api/health`;
const look = () => fetch(url, { signal: AbortSignal.timeout(2000) })
  .then(async (r) => (r.ok && (await r.json().catch(() => null))?.ok === true ? 0 : 2))
  .catch(() => 1);
let code = await look();
while (code === 1 && Date.now() < until) {
  await new Promise((r) => setTimeout(r, 300));
  code = await look();
}
process.exitCode = code;
