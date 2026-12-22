"use client";

import type { SetupKey } from "@chartemis/core";
import { Check, Circle } from "lucide-react";
import type { Route } from "next";
import Link from "@/components/ui/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { DashboardCard } from "@/components/dashboard/dashboard-card";
import { Button, buttonVariants } from "@/components/ui/button";
import { offerSetup, SETUP_COVERS, type SetupStep } from "@/lib/onboarding/steps";
import { cn } from "@/lib/utils";

const UNDO_MS = 5000;

interface StarterOption {
  readonly key: SetupKey | "blank";
  readonly title: string;
  readonly summary: string;
  readonly platform: string;
  readonly timezone: string;
  readonly currency: string;
  readonly symbols: string;
  readonly cta: string;
}

const STARTERS: readonly StarterOption[] = [
  {
    key: "london-ny-fx",
    title: "London/NY FX",
    summary: "UK clock (NY anchored), EUR/USD & USD/CAD, 3 FX models with tags, risk and news rules.",
    platform: "cTrader CSV",
    timezone: "Europe/London",
    currency: "USD",
    symbols: "EUR/USD, USD/CAD",
    cta: "Use London/NY FX",
  },
  {
    key: "us-indices-futures",
    title: "US Indices / Futures",
    summary: "New York RTH sessions and windows, MES, MNQ, ES and NQ with CME tick specs. You set your own risk and news rules.",
    platform: "cTrader CSV",
    timezone: "America/New_York",
    currency: "USD",
    symbols: "MES, MNQ, ES, NQ",
    cta: "Use US Indices / Futures",
  },
  {
    key: "blank",
    title: "Blank custom",
    summary: "Start empty and set your own time zone, instruments, risk rules and models step by step.",
    platform: "cTrader CSV",
    timezone: "Your time zone",
    currency: "Account currency",
    symbols: "Your instruments",
    cta: "Start blank",
  },
];

/**
 * Getting started (3R-iv, ux-review §4.6 O1, P1-7 / C7): market-neutral starter setups (London/NY FX,
 * US Indices / Futures, Blank custom) plus the manual setup checklist ticked from saved data.
 */
export function GettingStarted({
  steps,
  setupHref,
  onDismiss,
  onApplySetup,
  showMarketDetails = false,
}: {
  steps: readonly SetupStep[];
  /** Models page fallback when `onApplySetup` is omitted (e.g. lab). */
  setupHref: Route;
  onDismiss: () => Promise<unknown> | void;
  /** Optional server action to apply a starter setup in one click (live Dashboard). */
  onApplySetup?: (key: SetupKey) => Promise<{ readonly ok: true; readonly nextHref: Route } | { readonly ok: false; readonly message: string }>;
  /** Include market details and the link to verify a broker contract. */
  showMarketDetails?: boolean;
}) {
  const router = useRouter();
  const [dismissed, setDismissed] = useState(false);
  const [committed, setCommitted] = useState(false);
  const [failed, setFailed] = useState(false);
  const [setupError, setSetupError] = useState<string | null>(null);
  const [applying, setApplying] = useState<SetupKey | null>(null);
  const [pending, start] = useTransition();
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pendingDismissRef = useRef(false);
  const onDismissRef = useRef(onDismiss);
  useEffect(() => {
    onDismissRef.current = onDismiss;
  }, [onDismiss]);

  const clearTimer = () => {
    if (timerRef.current !== null) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  };

  useEffect(() => {
    return () => {
      clearTimer();
      // If the user dismissed and navigated away before Undo expired, still persist the dismissal.
      if (pendingDismissRef.current) {
        pendingDismissRef.current = false;
        void onDismissRef.current();
      }
    };
  }, []);

  const commitDismiss = () => {
    clearTimer();
    if (!pendingDismissRef.current) return;
    pendingDismissRef.current = false;
    start(async () => {
      try {
        await onDismissRef.current();
        setFailed(false);
        setCommitted(true);
      } catch (e) {
        if (e && typeof e === "object" && "digest" in e && String((e as { digest: unknown }).digest).startsWith("NEXT_REDIRECT")) throw e;
        setDismissed(false);
        setFailed(true);
      }
    });
  };

  const handleDismiss = () => {
    clearTimer();
    setFailed(false);
    setDismissed(true);
    pendingDismissRef.current = true;
    timerRef.current = setTimeout(commitDismiss, UNDO_MS);
  };

  const handleUndo = () => {
    clearTimer();
    pendingDismissRef.current = false;
    setDismissed(false);
  };

  const handleApply = (key: SetupKey) => {
    if (!onApplySetup) {
      router.push(setupHref);
      return;
    }
    setSetupError(null);
    setApplying(key);
    start(async () => {
      try {
        const res = await onApplySetup(key);
        if (res.ok) {
          if (res.nextHref && res.nextHref !== "/") router.push(res.nextHref);
          else router.refresh();
        } else {
          setSetupError(res.message);
        }
      } catch (e) {
        if (e && typeof e === "object" && "digest" in e && String((e as { digest: unknown }).digest).startsWith("NEXT_REDIRECT")) throw e;
        setSetupError("Could not apply that setup. Try again.");
      } finally {
        setApplying(null);
      }
    });
  };

  const done = steps.filter((s) => s.done).length;
  const next = steps.find((s) => !s.done);
  const setupFirst = offerSetup(steps);
  if (!next || committed) return null;
  if (dismissed)
    return (
      <p role="status" className="type-label flex items-center gap-2 text-muted-foreground">
        Getting started hidden.
        <Button variant="link" size="sm" className="h-auto p-0" disabled={pending} onClick={handleUndo}>
          Undo
        </Button>
      </p>
    );

  return (
    <DashboardCard
      id="getting-started"
      title="Getting started"
      definition="A few minutes of setup so Chartemis can check your trades against your own rules. Each step can be skipped and changed later in Settings."
      aside={
        <div className="flex items-center gap-3">
          {failed ? (
            <p role="status" className="type-label text-warn">
              That didn&apos;t save. Try again.
            </p>
          ) : null}
          <p className="type-label tabular-nums text-muted-foreground">
            {done} of {steps.length} done
          </p>
          <Button variant="ghost" size="sm" disabled={pending} onClick={handleDismiss}>
            Dismiss
          </Button>
        </div>
      }
    >
      {setupFirst ? (
        <div className="flex flex-col gap-3">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h3 className="type-body font-medium">Choose a starter setup</h3>
            <p className="type-label text-muted-foreground">All settings stay editable later.</p>
          </div>
          {setupError ? (
            <p role="alert" className="type-label text-warn">
              {setupError}
            </p>
          ) : null}
          <ul className="grid grid-cols-1 gap-3 lg:grid-cols-3" aria-label="Starter setups">
            {STARTERS.map((starter) => (
              <li key={starter.key} className="flex flex-col gap-2 rounded-md bg-raised p-4">
                <h4 className="type-body font-medium">{starter.title}</h4>
                <p className="type-label text-muted-foreground">{starter.summary}</p>
                {showMarketDetails ? (
                  <dl className="grid grid-cols-2 gap-x-3 gap-y-1 border-t border-border/60 pt-2 type-micro">
                    <div>
                      <dt className="text-muted-foreground">Platform</dt>
                      <dd className="text-foreground">{starter.platform}</dd>
                    </div>
                    <div>
                      <dt className="text-muted-foreground">Time zone</dt>
                      <dd className="text-foreground">{starter.timezone}</dd>
                    </div>
                    <div>
                      <dt className="text-muted-foreground">Currency</dt>
                      <dd className="text-foreground">{starter.currency}</dd>
                    </div>
                    <div>
                      <dt className="text-muted-foreground">Symbols</dt>
                      <dd className="text-foreground">{starter.symbols}</dd>
                    </div>
                  </dl>
                ) : null}
                <div className="mt-auto pt-2">
                  {starter.key === "blank" ? (
                    <Link href={next.href} className={buttonVariants({ size: "sm", variant: "outline" })}>
                      {starter.cta}
                    </Link>
                  ) : onApplySetup ? (
                    <Button
                      size="sm"
                      variant={starter.key === "london-ny-fx" ? "default" : "secondary"}
                      disabled={pending || applying !== null}
                      onClick={() => handleApply(starter.key as SetupKey)}
                    >
                      {applying === starter.key ? "Setting up…" : starter.cta}
                    </Button>
                  ) : (
                    <Link
                      href={setupHref}
                      className={buttonVariants({ size: "sm", variant: starter.key === "london-ny-fx" ? "default" : "secondary" })}
                    >
                      {starter.cta}
                    </Link>
                  )}
                </div>
              </li>
            ))}
          </ul>
          {showMarketDetails ? (
            <p className="type-label text-muted-foreground">
              Only cTrader history CSV is supported. Verify your broker&rsquo;s contract size and a known cash movement in{" "}
              <Link
                href={steps.find((s) => s.id === "instruments")?.href ?? setupHref}
                className="text-foreground underline underline-offset-4 rounded-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                Instruments
              </Link>{" "}
              before importing.
            </p>
          ) : null}
        </div>
      ) : null}
      <p className="type-label text-muted-foreground">{setupFirst ? "Or set up each part yourself:" : "Next, finish setting up:"}</p>
      <ol className={cn("grid grid-cols-1 gap-3 md:grid-cols-3", steps.length > 5 ? "2xl:grid-cols-6" : "2xl:grid-cols-5")}>
        {steps.map((step, i) => {
          const isNext = step === next;
          const covered = setupFirst && SETUP_COVERS.includes(step.id) && !step.done;
          return (
            <li
              key={step.id}
              aria-current={isNext ? "step" : undefined}
              className={cn("flex flex-col gap-2 rounded-md bg-raised p-4", isNext && "ring-1 ring-inset ring-foreground/70")}
            >
              <p className="type-label flex items-center gap-1.5 text-muted-foreground">
                {step.done ? <Check aria-hidden strokeWidth={2} className="size-3.5 text-foreground" /> : <Circle aria-hidden strokeWidth={1.5} className="size-3" />}
                <span className="tabular-nums">Step {i + 1}</span>
                <span>· {step.done ? "Done" : isNext ? "Next" : "To do"}</span>
              </p>
              <h3 className="type-body font-medium">{step.title}</h3>
              <p className="type-label text-muted-foreground">{step.detail}</p>
              {covered ? <p className="type-label text-muted-foreground">Included in starter setups.</p> : null}
              <div className="mt-auto pt-1">
                {isNext && !setupFirst ? (
                  <Link href={step.href} className={buttonVariants({ size: "sm" })}>
                    Set up<span className="sr-only"> {step.title.toLowerCase()}</span>
                  </Link>
                ) : (
                  <Link href={step.href} className={buttonVariants({ size: "sm", variant: step.done ? "ghost" : "outline" })}>
                    {step.done ? "Change" : "Set up"}
                    <span className="sr-only"> {step.title.toLowerCase()}</span>
                  </Link>
                )}
              </div>
            </li>
          );
        })}
      </ol>
    </DashboardCard>
  );
}
