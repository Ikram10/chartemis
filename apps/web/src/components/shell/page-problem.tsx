"use client";

import type { Route } from "next";
import Link from "@/components/ui/link";
import { useState, useSyncExternalStore, type ReactNode } from "react";
import { Button, buttonVariants } from "@/components/ui/button";
import { AppShell } from "./app-shell";
import { focusContent } from "./focus-content";
import type { NavId } from "./sidebar";

export interface WayBack {
  readonly href: string;
  readonly label: string;
}

const PROBLEM_TITLE = "page-problem";

/** What a page says in place of its content: a heading, one line and the next step. */
export function ProblemMessage({ title, children, action }: { title: string; children: ReactNode; action: ReactNode }) {
  return (
    <div className="flex min-h-[60vh] flex-col items-center justify-center gap-4 px-6 py-10 text-center">
      <div className="flex max-w-sm flex-col gap-1">
        <h1 id={PROBLEM_TITLE} tabIndex={-1} className="type-card-title outline-none">
          {title}
        </h1>
        <p className="type-body text-muted-foreground">{children}</p>
      </div>
      <div className="flex flex-wrap justify-center gap-2">{action}</div>
    </div>
  );
}

function subscribeOnline(listener: () => void) {
  window.addEventListener("online", listener);
  window.addEventListener("offline", listener);
  return () => {
    window.removeEventListener("online", listener);
    window.removeEventListener("offline", listener);
  };
}

/**
 * After Try again the button goes, and with it the focus. The page comes back in steps (a placeholder, then
 * the page or the same problem), so whichever is there takes the focus, until you press or tap something.
 */
function holdFocus() {
  const stop = () => {
    clearInterval(timer);
    window.removeEventListener("keydown", stop, true);
    window.removeEventListener("pointerdown", stop, true);
  };
  const until = Date.now() + 10_000;
  const timer = setInterval(() => {
    if (Date.now() > until) return stop();
    const at = document.activeElement;
    const problem = document.getElementById(PROBLEM_TITLE);
    if (at && at !== document.body && !(problem && at.id === "content")) return;
    if (problem) problem.focus();
    else focusContent(document.getElementById("content"));
  }, 100);
  window.addEventListener("keydown", stop, true);
  window.addEventListener("pointerdown", stop, true);
}

/** Which side failed. The browser only knows for certain when it is offline; otherwise the read failed on the server. */
export function LoadFailed({ title, note, back, retry }: { title: string; note?: string; back?: WayBack; retry: () => void }) {
  const online = useSyncExternalStore(subscribeOnline, () => navigator.onLine, () => true);
  const [trying, setTrying] = useState(false);
  const again = () => {
    setTrying(true);
    retry();
    holdFocus();
  };
  return (
    <ProblemMessage
      title={title}
      action={
        <>
          <Button variant="outline" onClick={again} aria-busy={trying || undefined}>
            {trying ? "Trying…" : "Try again"}
          </Button>
          {back ? (
            <Link href={back.href as Route} className={buttonVariants({ variant: "ghost" })}>
              {back.label}
            </Link>
          ) : null}
        </>
      }
    >
      {online ? "It couldn't be read from the server just now. Nothing you saved is lost. Try again in a moment." : "This device is offline. Reconnect, then try again."}
      {note ? ` ${note}` : null}
    </ProblemMessage>
  );
}

/** A page whose read failed, with the menu still there. The error's detail stays on the server. */
export function PageError({ active, ...problem }: { active: NavId | null; title: string; note?: string; back?: WayBack; retry: () => void }) {
  return (
    <AppShell active={active} variant="app">
      <LoadFailed {...problem} />
    </AppShell>
  );
}

/** An address with nothing behind it, with the menu still there. */
export function PageMissing({ active, title, children, back }: { active: NavId | null; title: string; children: ReactNode; back: WayBack }) {
  return (
    <AppShell active={active} variant="app">
      <ProblemMessage
        title={title}
        action={
          <Link href={back.href as Route} className={buttonVariants({ variant: "outline" })}>
            {back.label}
          </Link>
        }
      >
        {children}
      </ProblemMessage>
    </AppShell>
  );
}
