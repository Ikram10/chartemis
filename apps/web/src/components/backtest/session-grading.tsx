"use client";

import { useRouter } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { GradePanel } from "@/components/grading/grade-panel";
import { LabGradingProvider } from "@/components/grading/lab-grading-provider";
import { LiveGradingProvider } from "@/components/grading/live-grading-provider";
import { Skeleton } from "@/components/ui/skeleton";
import { Sheet, SheetClose, SheetContent } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import type { SessionGradingResult } from "@/lib/backtest/grading-actions";
import { readHideResultsPreference } from "@/lib/grading/hidden-projection";

/**
 * Grading in place (V1.2 P1, Ikram 7 Dec 2026): the panel opens in a drawer over the session page,
 * from the row's Enter or a trade's "Grade #N". Save closes it, the page reads again and focus goes
 * back to what opened it (the row's Open field, or the list's Grade button); Esc closes it and the trade stays to grade (its draft is kept, Q137).
 * The page `/backtest/[session]/grade/[id]` stays for links from elsewhere.
 */
interface SessionGradingValue {
  /** `label` names the trade in the drawer's header ("#12", "the trade just saved"); `opener` gets focus back. */
  readonly open: (id: string, label?: string, opener?: HTMLElement | null) => void;
  /** The save action can revalidate the session before it returns the new trade id. */
  readonly setGradePending: (pending: boolean) => void;
  /** Mask the session from Save and grade through drawer loading until Reveal or close. */
  readonly resultsHiddenOpen: boolean;
}

const Ctx = createContext<SessionGradingValue | null>(null);

/** The session's grading drawer, when the page has one (the lab twin's and the app's session pages). */
export function useSessionGrading(): SessionGradingValue | null {
  return useContext(Ctx);
}

type Loaded = { readonly id: string; readonly result: SessionGradingResult };

/** The lab's trade stands in for any trade: its grading lab runs on the fixture month (19 Nov). */
const LAB_TRADE = "19-nov";

type OpenDrawer = { readonly id: string; readonly label: string; readonly initialHidden: boolean };

/** `initial`: the lab route that shows the drawer open. */
export function SessionGrading({
  session,
  load,
  lab = false,
  initial,
  initialHideResults,
  children,
}: {
  session: string;
  load?: (session: string, id: string) => Promise<SessionGradingResult>;
  lab?: boolean;
  initial?: { readonly id: string; readonly label: string };
  initialHideResults?: boolean;
  children: ReactNode;
}) {
  const router = useRouter();
  const [open, setOpen] = useState<OpenDrawer | null>(() =>
    initial ? { ...initial, initialHidden: Boolean(initialHideResults) } : null,
  );
  const [drawerHidden, setDrawerHidden] = useState(open?.initialHidden ?? false);
  const [pendingHidden, setPendingHidden] = useState(false);
  const setGradePending = useCallback((pending: boolean) => {
    setPendingHidden(pending && readHideResultsPreference(initialHideResults));
  }, [initialHideResults]);
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [said, setSaid] = useState("");
  const request = useRef(0);
  // The trade the drawer shows now: a save that lands late (after Esc, or once another trade is open) never closes it.
  const current = useRef(open);
  useEffect(() => {
    current.current = open;
  }, [open]);
  // What opened the drawer, so focus goes back where the trader was (the row by default).
  const opener = useRef<HTMLElement | null>(null);
  /** Said once the drawer has closed: while it is open the page sits under it, hidden from screen readers. */
  const sayAfterClose = (text: string) => {
    setSaid("");
    window.setTimeout(() => setSaid(text), 150);
  };

  const show = useCallback(
    (id: string, label = "this trade", from: HTMLElement | null = null) => {
      opener.current = from;
      // Resolve one single hidden state synchronously so drawer provider and background mask match on frame 0 (H4 = A).
      // A previous drawer may have changed the cookie without refreshing the session page.
      const resolvedHidden = readHideResultsPreference(initialHideResults);
      setPendingHidden(false);
      setOpen({ id, label, initialHidden: resolvedHidden });
      setDrawerHidden(resolvedHidden);
      setLoaded(null);
      setSaid("");
      if (lab) return;
      if (!load) {
        setLoaded({ id, result: { ok: false, message: "Grading isn't available on this page." } });
        return;
      }
      const n = ++request.current;
      load(session, id)
        .then((result) => n === request.current && setLoaded({ id, result }))
        .catch(() => n === request.current && setLoaded({ id, result: { ok: false, message: "Couldn't reach the server. Close and try again." } }));
    },
    [initialHideResults, lab, load, session],
  );
  const close = (verdict: string | null) => {
    request.current++;
    const was = current.current;
    setOpen(null);
    setDrawerHidden(false);
    if (verdict !== null) {
      sayAfterClose(`${was ? `${was.label[0]!.toUpperCase()}${was.label.slice(1)}` : "The trade"} graded: ${verdict}.`);
      router.refresh();
    } else if (was) sayAfterClose(`${was.label[0]!.toUpperCase()}${was.label.slice(1)} left to grade.`);
  };
  /** A save landed for `id`: the page reads again either way; the drawer closes only if it still shows that trade. */
  const savedFor = (id: string, verdict: string) => {
    if (current.current?.id === id) close(verdict);
    else {
      sayAfterClose(`Graded: ${verdict}.`);
      router.refresh();
    }
  };
  const resultsHiddenOpen = pendingHidden || (open !== null && drawerHidden);
  const value = useMemo(() => ({ open: show, setGradePending, resultsHiddenOpen }), [show, setGradePending, resultsHiddenOpen]);

  const body = (() => {
    if (!open) return null;
    if (lab) {
      return (
        <LabGradingProvider key={open.id} initialHideResults={open.initialHidden}>
          <p className="type-label mb-4 text-muted-foreground">Lab: the grading lab&apos;s sample trade (19 Nov) stands in for this one; nothing is saved.</p>
          <GradePanel key={LAB_TRADE} slug={LAB_TRADE} onSaved={(verdict) => savedFor(open.id, verdict)} onHiddenChange={setDrawerHidden} />
        </LabGradingProvider>
      );
    }
    if (!loaded || loaded.id !== open.id) {
      return (
        <div className="flex flex-col gap-4" role="status" aria-label="Loading the trade to grade">
          <Skeleton variant="outline" className="h-10 w-80" />
          <Skeleton variant="outline" className="h-64 w-full" />
        </div>
      );
    }
    if (!loaded.result.ok) {
      return (
        <div className="flex flex-col items-start gap-3">
          <p className="type-card-title">This trade can&apos;t be graded here</p>
          <p className="type-label text-warn" role="alert">
            {loaded.result.message}
          </p>
        </div>
      );
    }
    return (
      <LiveGradingProvider
        key={open.id}
        data={{ ...loaded.result.data, queue: [open.id], queueTotal: 1 }}
        back={{ href: `/backtest/${session}`, label: "Back to the session" }}
        initialHideResults={open.initialHidden}
      >
        <GradePanel key={open.id} slug={open.id} onSaved={(verdict) => savedFor(open.id, verdict)} onHiddenChange={setDrawerHidden} />
      </LiveGradingProvider>
    );
  })();

  return (
    <Ctx.Provider value={value}>
      {children}
      <p className="sr-only" role="status">
        {said}
      </p>
      <Sheet
        open={!!open}
        onOpenChange={(o, details) => {
          if (o) return;
          // Esc steps back one level, as on the grading page: Keys help first, then from a control to the panel; then it closes.
          if (details.reason === "escape-key") {
            const panel = document.querySelector<HTMLElement>('[data-slot="sheet-content"] [aria-labelledby="grade-title"]');
            // The dialog takes the key before the panel's own handler, so the step back is taken here.
            if (panel?.hasAttribute("data-keys-open")) {
              details.cancel();
              panel.querySelector<HTMLElement>("[data-keys-toggle]")?.click();
              panel.focus({ preventScroll: true });
              return;
            }
            if (panel && panel.contains(document.activeElement) && document.activeElement !== panel) {
              details.cancel();
              panel.focus({ preventScroll: true });
              return;
            }
          }
          close(null);
        }}
      >
        <SheetContent
          aria-label={open ? `Grade ${open.label}` : "Grade"}
          style={{ "--sticky-top": "3.5rem" } as CSSProperties}
          // Focus starts in the panel, where its keys work; back on the row's Open field when it closes.
          initialFocus={() => document.querySelector<HTMLElement>('[data-slot="sheet-content"] [aria-labelledby="grade-title"]') ?? document.querySelector<HTMLElement>("[data-sheet-top]")}
          finalFocus={() => (opener.current?.isConnected ? opener.current : (document.querySelector<HTMLElement>("[data-row-open]") ?? true))}
        >
          <div data-sheet-top tabIndex={-1} className="sticky top-0 z-10 flex h-14 shrink-0 items-center justify-between gap-3 border-b border-border bg-background px-6 outline-none">
            <p className="type-card-title">{open ? `Grade ${open.label}` : ""}</p>
            <span id="sheet-close-hint" className="sr-only">
              Closing leaves the trade to grade later.
            </span>
            <SheetClose render={<Button type="button" variant="outline" size="sm" aria-describedby="sheet-close-hint" />}>
              Close
            </SheetClose>
          </div>
          <div className="p-6">{body}</div>
        </SheetContent>
      </Sheet>
    </Ctx.Provider>
  );
}
