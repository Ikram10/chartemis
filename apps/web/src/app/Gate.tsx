import { useState, type ReactNode } from "react";
import { useSession } from "./session";
import { Logo } from "../components/Logo";

function Centered({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-full items-center justify-center p-6">
      <div className="w-full max-w-md rounded-2xl border border-night-700 bg-night-900 p-8 shadow-2xl">{children}</div>
    </div>
  );
}

/** Renders the app only for a signed-in, allowlisted user. */
export function Gate({ children }: { children: ReactNode }) {
  const { state, signIn, signOutUser } = useSession();
  const [busy, setBusy] = useState(false);
  const [signInError, setSignInError] = useState<string | null>(null);

  if (state.status === "ready") return <>{children}</>;

  if (state.status === "loading") {
    return (
      <Centered>
        <div className="flex items-center gap-3 text-moon-500">
          <span className="h-2 w-2 animate-pulse rounded-full bg-arrow-400" /> Loading…
        </div>
      </Centered>
    );
  }

  if (state.status === "error") {
    return (
      <Centered>
        <h1 className="text-lg font-semibold text-loss">Something went wrong</h1>
        <p className="mt-3 text-sm text-moon-500">{state.message}</p>
        <p className="mt-4 text-sm text-moon-500">
          Check that Firestore is created and the web app is registered (see docs/phase-0.md → Troubleshooting).
        </p>
      </Centered>
    );
  }

  if (state.status === "notAllowed") {
    return (
      <Centered>
        <h1 className="text-lg font-semibold">Not on the allowlist</h1>
        <p className="mt-2 text-sm text-moon-500">
          Signed in as <span className="text-moon-100">{state.user.email}</span>, but this account can't use Chartemis yet.
        </p>
        <div className="mt-5 rounded-lg border border-night-700 bg-night-950 p-3">
          <div className="text-xs uppercase tracking-wide text-moon-500">Your UID</div>
          <code className="mt-1 block break-all font-mono text-sm text-moon-300">{state.user.uid}</code>
        </div>
        <p className="mt-4 text-sm text-moon-500">
          If this is your account, add the UID to <code className="font-mono text-moon-300">config/allowlist</code> in
          Firestore (docs/phase-0.md, step 4), then reload.
        </p>
        <button
          className="mt-6 w-full rounded-lg border border-night-600 px-4 py-2 text-sm hover:bg-night-800"
          onClick={() => void signOutUser()}
        >
          Sign out
        </button>
      </Centered>
    );
  }

  return (
    <Centered>
      <Logo className="h-10" />
      <p className="mt-4 text-sm text-moon-500">Private trading journal. Wait. Never chase. One clean shot.</p>
      <button
        disabled={busy}
        className="mt-8 w-full rounded-lg bg-arrow-500 px-4 py-2.5 font-medium text-white hover:bg-arrow-400 disabled:opacity-60"
        onClick={async () => {
          setBusy(true);
          setSignInError(null);
          try {
            await signIn();
          } catch (e) {
            setSignInError(e instanceof Error ? e.message : String(e));
          } finally {
            setBusy(false);
          }
        }}
      >
        {busy ? "Signing in…" : "Sign in with Google"}
      </button>
      {signInError && <p className="mt-3 text-sm text-loss">{signInError}</p>}
    </Centered>
  );
}
