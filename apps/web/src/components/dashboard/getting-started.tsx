"use client";

import { Check, Circle } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import { useState, useTransition } from "react";
import { DashboardCard } from "@/components/dashboard/dashboard-card";
import { Button, buttonVariants } from "@/components/ui/button";
import { offerSetup, SETUP_COVERS, type SetupStep } from "@/lib/onboarding/steps";
import { cn } from "@/lib/utils";

/**
 * Getting started (3R-iv, ux-review §4.6 O1): the setup steps in order, each ticked from your saved
 * data, each linking to the page that completes it. While the London/NY FX setup can still fill a
 * step, it leads as the one primary action; otherwise the next step left does. Every step can be
 * skipped; the card goes once every step is done or it is dismissed (with Undo).
 */
export function GettingStarted({
  steps,
  setupHref,
  onDismiss,
}: {
  steps: readonly SetupStep[];
  /** Models, where the London/NY FX setup is applied. */
  setupHref: Route;
  onDismiss: () => Promise<unknown> | void;
}) {
  const [dismissed, setDismissed] = useState(false);
  const [failed, setFailed] = useState(false);
  const [pending, start] = useTransition();
  const done = steps.filter((s) => s.done).length;
  const next = steps.find((s) => !s.done);
  const setupFirst = offerSetup(steps);
  if (!next) return null;
  if (dismissed)
    return (
      <p role="status" className="type-label flex items-center gap-2 text-muted-foreground">
        Getting started hidden.
        <Button variant="link" size="sm" className="h-auto p-0" onClick={() => setDismissed(false)}>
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
            <p role="status" className="type-label text-ochre">
              That didn&apos;t save. Try again.
            </p>
          ) : null}
          <p className="type-label tabular-nums text-muted-foreground">
            {done} of {steps.length} done
          </p>
          <Button
            variant="ghost"
            size="sm"
            disabled={pending}
            onClick={() =>
              start(async () => {
                // Hidden only once it is remembered; a sign-in redirect still navigates away.
                try {
                  await onDismiss();
                  setFailed(false);
                  setDismissed(true);
                } catch (e) {
                  if (e && typeof e === "object" && "digest" in e && String((e as { digest: unknown }).digest).startsWith("NEXT_REDIRECT")) throw e;
                  setFailed(true);
                }
              })
            }
          >
            Dismiss
          </Button>
        </div>
      }
    >
      {setupFirst ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-md bg-raised p-4">
          <div className="flex flex-col gap-1">
            <h3 className="type-body font-medium">Fastest: start from the London/NY FX setup</h3>
            <p className="type-label text-muted-foreground">
              3 models with their tags, your sessions, instruments and risk rules in one go, all editable. Then add your account.
            </p>
          </div>
          <Link href={setupHref} className={buttonVariants()}>
            Use the London/NY FX setup
          </Link>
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
              {covered ? <p className="type-label text-muted-foreground">Included in the setup.</p> : null}
              <div className="mt-auto pt-1">
                {/* One primary action on the card: the setup when offered, else the next step. */}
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
