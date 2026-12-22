"use client";

import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { createClient } from "@/lib/supabase/client";
import type { DatabaseState } from "@/lib/supabase/health";

const MESSAGES: Record<string, string> = {
  "not-allowed": "This Google account does not have access to Chartemis.",
  "sign-in-failed": "Sign-in did not complete. Try again.",
};

/** Null when even the app's own server didn't answer: Google is then tried as before. */
async function askDatabase(): Promise<DatabaseState | null> {
  try {
    return ((await (await fetch("/auth/database", { cache: "no-store" })).json()) as { state: DatabaseState }).state;
  } catch {
    return null;
  }
}

/** A paused free project (readiness plan 2.3): nothing is lost, and only its owner can wake it. */
function DatabaseAsleep() {
  return (
    <div role="alert" className="type-body flex flex-col gap-1">
      <p className="text-warn">The database is asleep.</p>
      <p className="text-muted-foreground">
        Supabase pauses a free project after about a week without use. Your journal is kept. Open{" "}
        <a href="https://supabase.com/dashboard/projects" target="_blank" rel="noreferrer" className="rounded-sm text-foreground underline underline-offset-4 outline-none focus-visible:ring-2 focus-visible:ring-ring">
          your Supabase projects
        </a>
        , resume this one, wait a few minutes, then sign in.
      </p>
    </div>
  );
}

export function GoogleSignIn() {
  const error = useSearchParams().get("error");
  const [pending, setPending] = useState(false);
  const [failed, setFailed] = useState(false);
  const [database, setDatabase] = useState<DatabaseState | null>(null);

  useEffect(() => {
    let here = true;
    // Only "asleep" is said unasked: a slow or missing answer isn't worth a warning before you try.
    void askDatabase().then((state) => here && state === "asleep" && setDatabase(state));
    return () => {
      here = false;
    };
  }, []);

  async function signIn() {
    setPending(true);
    setFailed(false);
    // Going to Google first would end on Supabase's own error page.
    const state = await askDatabase();
    setDatabase(state);
    if (state === "asleep" || state === "unreachable") return setPending(false);
    const { error: oauthError } = await createClient().auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: `${window.location.origin}/auth/callback` },
    });
    if (oauthError) {
      setPending(false);
      setFailed(true);
    }
  }

  const message = database === "asleep" ? null : database === "unreachable" ? "The database isn't answering. If you have just resumed it, wait a few minutes and try again." : failed ? MESSAGES["sign-in-failed"] : error ? (MESSAGES[error] ?? MESSAGES["sign-in-failed"]) : null;

  return (
    <div className="flex w-full flex-col gap-4">
      <Button type="button" size="lg" className="w-full" disabled={pending} onClick={signIn}>
        {pending ? "Opening Google…" : "Continue with Google"}
      </Button>
      {database === "asleep" ? <DatabaseAsleep /> : null}
      {message ? (
        // A refusal is not a rule break, so it is ochre, not crimson (design-direction §5.1).
        <p role="alert" className="type-body text-warn">
          {message}
          {!failed && database !== "unreachable" && error === "not-allowed" ? <span className="block text-muted-foreground">Use another Google account, or ask for access.</span> : null}
        </p>
      ) : null}
    </div>
  );
}
