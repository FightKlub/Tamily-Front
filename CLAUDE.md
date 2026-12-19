# Tamily — app screens (FightKlub/Tamily-Front, PUBLIC repo)

The screens of the Tamily YouTube Shorts generator. Everything runs on the owner's laptop. **The
brief, rules, decisions and server live in** `../Tamily-back/` (start with its `CLAUDE.md`, then
`docs/brief.md` §9 and Phase 7). Don't duplicate them here.

## What this repo is
- Next.js **static export**: `out/` is served by the local server in Tamily-back (`python -m app`,
  WSL) on http://localhost:3000. No login, no keys, no outside service; the page only calls `/api`.
- `src/lib/` = logic (tested in `tests/`): `api.ts` (every call; sends `X-Tamily: 1`), `types.ts`
  (the server's answers), `progress.ts` (panel + problem cards), `useRuns.ts` (read every 5 s),
  `month.ts`, `upload.ts`. `src/components/` = screens.
- Start: the Desktop shortcut → `Start Tamily.cmd` → `scripts/build.mjs` (builds only after a
  change) → `scripts/server.cmd` (minimised window, `Tamily-back/scripts/app.sh`) → browser.

## Hard rules
- This repo is public: never a key, token or private text here (a hook blocks keys). Never ask the
  owner to paste a secret in chat.
- Never alter the Tamil quote, approved translation, meaning or Tamil author name: show and send
  them byte-for-byte. Never type Tamil in code or tests.
- Free tools only. Ask the owner before choosing anything user-visible.

## Commands
- `npm ci` · `npm run build` · `npm test` · `npm run lint` · `npm run typecheck`
- `npm run e2e` (after a build): clicks through the app in Edge against the real server in a
  throwaway copy (WSL, port 3010; `../Tamily-back/tests/e2e`). Only Gemini and the music are fake;
  about 3 min. `SHOTS=dir` = where the pictures go.
- Desktop shortcut again: `powershell -ExecutionPolicy Bypass -File scripts\make-shortcut.ps1`
