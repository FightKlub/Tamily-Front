"use client";
import { useState } from "react";
import { message, supabase } from "@/lib/api";

export default function Login() {
  const [signUp, setSignUp] = useState(false);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ bad: boolean; text: string } | null>(null);

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const get = (k: string) => String(f.get(k) ?? "");
    const email = get("email").trim();
    const password = get("password");
    if (signUp && password !== get("confirm")) {
      return setNote({ bad: true, text: "The two passwords are not the same." });
    }
    setBusy(true);
    setNote(null);
    try {
      if (signUp) {
        const { data, error } = await supabase.auth.signUp({ email, password, options: {
          data: { name: get("name").trim() },
          emailRedirectTo: window.location.origin + window.location.pathname } });
        if (error) throw error;
        if (!data.session) {
          setNote({ bad: false, text: "Check your email and open the link in it, then log in here." });
          setSignUp(false);
        }
      } else {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
      }
    } catch (err) {
      setNote({ bad: true, text: message(err) });
    } finally {
      setBusy(false);
    }
  }

  return (
    <main>
      <form className="card stack login" onSubmit={submit}>
        <h1>Tamily</h1>
        <h2>{signUp ? "Create your account" : "Log in"}</h2>
        {note && <p role="alert" className={`note ${note.bad ? "bad" : "good"}`}>{note.text}</p>}
        {signUp && <label>Name<input name="name" autoComplete="name" required maxLength={80} /></label>}
        <label>Email<input name="email" type="email" autoComplete="email" required /></label>
        <label>Password
          <input name="password" type="password" required minLength={signUp ? 8 : undefined}
            autoComplete={signUp ? "new-password" : "current-password"} />
          {signUp && <small>At least 8 characters.</small>}
        </label>
        {signUp && <label>Confirm password
          <input name="confirm" type="password" required autoComplete="new-password" /></label>}
        <button className="main" disabled={busy}>
          {busy ? "Please wait…" : signUp ? "Sign up" : "Log in"}</button>
        <button type="button" onClick={() => { setSignUp(!signUp); setNote(null); }}>
          {signUp ? "I have an account: log in" : "First time here? Sign up"}</button>
      </form>
    </main>
  );
}
