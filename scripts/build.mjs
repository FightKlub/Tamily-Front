// Builds out/ only when something changed since the last build (used by "Start Tamily.cmd").
import { execSync } from "node:child_process";
import { existsSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

process.chdir(fileURLToPath(new URL("..", import.meta.url)));
// a folder's own time changes when a file in it is removed or renamed
const newest = (p) => Math.max(statSync(p).mtimeMs, ...(statSync(p).isDirectory()
  ? readdirSync(p).map((f) => newest(join(p, f))) : []));
const run = (cmd) => execSync(cmd, { stdio: "inherit" });
const time = (p) => (existsSync(p) ? statSync(p).mtimeMs : 0);

if (time("node_modules/.package-lock.json") < time("package-lock.json")) {
  console.log("Getting the app's parts (only after an update)...");
  run("npm ci --no-audit --no-fund");
}
const source = Math.max(...["src", "package.json", "package-lock.json", "next.config.ts", "tsconfig.json"].map(newest));
if (time("out/index.html") < source) {
  console.log("Building the app (only after a change)...");
  run("npm run build");
}
