# Tamily — website (FightKlub/Tamily-Front, PUBLIC repo)

Owner-only website for the Tamily YouTube Shorts generator. **The full brief, rules, decisions
and diagrams live in the pipeline repo:** `../Tamily-back/` (start with `../Tamily-back/CLAUDE.md`,
then `../Tamily-back/docs/brief.md` §9 and Phase 7). Don't duplicate them here.

## What this repo is
- Next.js **static export** → GitHub Pages. No server code, no secrets, ever: this repo is public.
- Login: Supabase Auth (owner only). Every privileged action goes through the Supabase Edge
  Function (project `mznilrbfkcvarvxmewst`): save config (commit to Tamily-back), Create, Draft with
  Gemini, signed MP4 download, Delete, Re-render, Regenerate fresh.
- Reads the status table (RLS owner-only) every 5 s for the live progress panel
  (`../Tamily-back/docs/diagrams/progress-ui.md`).
- Must show a clear message when the Supabase project is paused (free plan pauses after 7 days idle).
- Runs on the owner's PC (`http://localhost:3000`) until GitHub lifts the billing lock; then the same
  `out/` goes to GitHub Pages (build with `BASE_PATH=/Tamily-Front`). Not public before CAPTCHA or
  sign-ups off.
- `src/lib/` = logic (tested in `tests/`), `src/components/` = screens, `src/lib/config.ts` = public
  Supabase URL + publishable key. `NEXT_PUBLIC_SUPABASE_URL=http://x.invalid` at build = paused test.

## Hard rules
- Only the Supabase **publishable/anon** key may appear here. Never a secret key, service_role key,
  GitHub token or Gemini key (a hook blocks them). Never ask the owner to paste a secret in chat.
- Never alter the Tamil quote, approved translation, meaning or Tamil author name: display and
  save them byte-for-byte.
- Free tools only. Ask the owner before choosing anything user-visible.

## Commands
- Owner: double-click `Start Tamily.cmd` (builds, starts the PC worker in WSL, opens the site).
- `npm ci` · `npm run dev` · `npm run build` (static export to `out/`) · `npm start` (serve `out/`) ·
  `npm test` · `npm run lint` · `npm run typecheck`

## MCP
Phase 7 needs GitHub ON and Supabase ON (table in `../Tamily-back/CLAUDE.md`). If working from this
folder, the servers must be added here too (local scope is per folder).
