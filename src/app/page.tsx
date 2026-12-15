"use client";
import type { Session } from "@supabase/supabase-js";
import { useEffect, useState } from "react";
import App from "@/components/App";
import Login from "@/components/Login";
import { onReachable, ping, supabase } from "@/lib/api";
import { SUPABASE_URL } from "@/lib/config";

export default function Page() {
  const [session, setSession] = useState<Session | null | undefined>(undefined);
  const [reachable, setReachable] = useState(true);

  useEffect(() => onReachable(setReachable), []);
  useEffect(() => {
    void ping(); // so a paused project shows before anyone logs in
    void supabase.auth.getSession().then(({ data }) => setSession(data.session));
    const { data } = supabase.auth.onAuthStateChange((_event, s) => setSession(s));
    return () => data.subscription.unsubscribe();
  }, []);

  const ref = new URL(SUPABASE_URL).hostname.split(".")[0];
  return (
    <>
      {!reachable && <div role="alert" className="note bad" style={{ margin: 16 }}>
        <b>Supabase cannot be reached.</b> If your internet works, the project is paused: the free plan
        pauses it after 7 days without use.{" "}
        <a href={`https://supabase.com/dashboard/project/${ref}`} target="_blank" rel="noreferrer">
          Open the project on supabase.com</a> and press <b>Restore</b>, then reload this page. Nothing is lost.
      </div>}
      {session === undefined ? <main><p className="soft">Loading…</p></main>
        : session ? <App key={session.user.id} email={session.user.email ?? ""} /> : <Login />}
    </>
  );
}
