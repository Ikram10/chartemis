"use client";

import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { createClient } from "@/lib/supabase/client";

const MESSAGES: Record<string, string> = {
  "not-allowed": "This Google account does not have access to Chartemis.",
  "sign-in-failed": "Sign-in did not complete. Try again.",
};

export function GoogleSignIn() {
  const error = useSearchParams().get("error");
  const [pending, setPending] = useState(false);
  const [failed, setFailed] = useState(false);

  async function signIn() {
    setPending(true);
    setFailed(false);
    const { error: oauthError } = await createClient().auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: `${window.location.origin}/auth/callback` },
    });
    if (oauthError) {
      setPending(false);
      setFailed(true);
    }
  }

  const message = failed ? MESSAGES["sign-in-failed"] : error ? (MESSAGES[error] ?? MESSAGES["sign-in-failed"]) : null;

  return (
    <div className="flex w-full flex-col gap-4">
      <Button type="button" size="lg" className="w-full" disabled={pending} onClick={signIn}>
        {pending ? "Opening Google…" : "Continue with Google"}
      </Button>
      {message ? (
        // A refusal is not a rule break, so it is ochre, not crimson (design-direction §5.1).
        <p role="alert" className="type-body text-ochre">
          {message}
          {!failed && error === "not-allowed" ? <span className="block text-muted-foreground">Use another Google account, or ask for access.</span> : null}
        </p>
      ) : null}
    </div>
  );
}
