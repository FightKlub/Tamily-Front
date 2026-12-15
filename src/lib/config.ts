// Public by design: the publishable key only lets a visitor reach the login (RLS guards the rest).
// Never put a secret key, GitHub token or Gemini key in this repo.
export const SUPABASE_URL =
  process.env.NEXT_PUBLIC_SUPABASE_URL ?? "https://mznilrbfkcvarvxmewst.supabase.co";
export const SUPABASE_KEY = "sb_publishable_H6eNaCTiySWEAK1y1zF2sA_SiJtnVZ6";
export const TRIAL_DATE = "2099-01-01";
export const POLL_MS = 5000;
