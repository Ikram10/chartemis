import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { GoogleAuthProvider, onAuthStateChanged, signInWithPopup, signOut, type User } from "firebase/auth";
import { doc, getDoc } from "firebase/firestore";
import { getFirebase, type FirebaseServices } from "../lib/firebase";
import { ensureSettingsSeeded } from "../data/settings";

export type SessionState =
  | { status: "loading" }
  | { status: "error"; message: string }
  | { status: "signedOut" }
  | { status: "notAllowed"; user: User }
  | { status: "ready"; user: User; fb: FirebaseServices };

interface SessionContextValue {
  state: SessionState;
  signIn: () => Promise<void>;
  signOutUser: () => Promise<void>;
}

const SessionContext = createContext<SessionContextValue | null>(null);

export function useSession(): SessionContextValue {
  const ctx = useContext(SessionContext);
  if (!ctx) throw new Error("useSession must be used inside <SessionProvider>");
  return ctx;
}

/** The signed-in, allowlisted user and Firebase services. Only valid inside the gated app. */
export function useReady(): Extract<SessionState, { status: "ready" }> {
  const { state } = useSession();
  if (state.status !== "ready") throw new Error("useReady used outside the gated app");
  return state;
}

const errorCode = (e: unknown) => (e && typeof e === "object" && "code" in e ? String(e.code) : "");
const errorMessage = (e: unknown) => (e instanceof Error ? e.message : String(e));

export function SessionProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<SessionState>({ status: "loading" });
  const [fb, setFb] = useState<FirebaseServices | null>(null);

  useEffect(() => {
    let unsubscribe = () => {};
    getFirebase()
      .then((services) => {
        setFb(services);
        unsubscribe = onAuthStateChanged(services.auth, async (user) => {
          if (!user) return setState({ status: "signedOut" });
          setState({ status: "loading" });
          try {
            // Allowlist gate: rules only let a user read config/allowlist if they are on it.
            await getDoc(doc(services.db, "config", "allowlist"));
            await ensureSettingsSeeded(services.db, user.uid);
            setState({ status: "ready", user, fb: services });
          } catch (e) {
            if (errorCode(e) === "permission-denied") setState({ status: "notAllowed", user });
            else setState({ status: "error", message: errorMessage(e) });
          }
        });
      })
      .catch((e) => setState({ status: "error", message: errorMessage(e) }));
    return () => unsubscribe();
  }, []);

  const value: SessionContextValue = {
    state,
    signIn: async () => {
      if (!fb) return;
      const provider = new GoogleAuthProvider();
      provider.setCustomParameters({ prompt: "select_account" });
      await signInWithPopup(fb.auth, provider);
    },
    signOutUser: async () => {
      if (fb) await signOut(fb.auth);
    },
  };

  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}
