"use client";

import type { Route } from "next";
import Link from "next/link";
import { BucketReport } from "@/components/reports/bucket-report";
import { ModelRules } from "@/components/reports/models-report";
import { ROnly } from "@/components/reports/reports-context";
import { SignedRText } from "@/components/reports/stat-parts";
import { isSmallSample } from "@/components/sample-size";
import type { BtStatsView } from "@/lib/backtest/stats";
import type { CohortPick } from "@/lib/backtest/view";
import { cn } from "@/lib/utils";
import { FigureRow } from "./backtest-lab";

const trades = (n: number) => `${n} ${n === 1 ? "trade" : "trades"}`;

/** Trades · Stats on a session's page (6C): each its own route, so the URL says which is open. */
export function SessionTabs({ base, id, active }: { base: string; id: string; active: "trades" | "stats" }) {
  const tab = (key: "trades" | "stats", href: string, label: string) => (
    <Link
      href={href as Route}
      aria-current={active === key ? "page" : undefined}
      className={cn(
        "inline-flex h-8 items-center rounded-sm px-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring",
        active === key ? "segment-active" : "text-muted-foreground hover:text-foreground",
      )}
    >
      {label}
    </Link>
  );
  return (
    <nav aria-label="Session" className="flex self-start rounded-md bg-raised p-1">
      {tab("trades", `${base}/${id}`, "Trades")}
      {tab("stats", `${base}/${id}/stats`, "Stats")}
    </nav>
  );
}

/** The rule sets a cohort Stats page can show, as links (the active one marked). */
export function CohortPicker({ options }: { options: readonly { key: string; label: string; href: string; active: boolean }[] }) {
  if (options.length < 2) return null;
  return (
    <nav aria-label="Rule sets" className="flex flex-wrap gap-1 self-start rounded-md bg-raised p-1">
      {options.map((o) => (
        <Link
          key={o.key}
          href={o.href as Route}
          aria-current={o.active ? "page" : undefined}
          className={cn(
            "inline-flex h-8 items-center rounded-sm px-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring",
            o.active ? "segment-active" : "text-muted-foreground hover:text-foreground",
          )}
        >
          {o.label}
        </Link>
      ))}
    </nav>
  );
}

/** "12 rule-following graded trades. Counted apart: 2 discretionary, 1 not graded yet." */
function countsNote(c: BtStatsView["counts"]): string {
  const apart = [c.discretionary ? `${c.discretionary} discretionary` : null, c.notGraded ? `${c.notGraded} not graded yet` : null].filter(Boolean);
  const noR = c.withoutR ? ` ${trades(c.withoutR)} without R (no usable stop) count here but in no R figure.` : "";
  return `Every figure counts the ${trades(c.ruleFollowing)} graded on the model's rules.${apart.length ? ` Counted apart: ${apart.join(", ")}.` : ""}${noR} Under 10 trades figures are greyed.`;
}

/**
 * A backtest Stats tab (6C): the set's figures in R (the page's one hero is its net R), the model's
 * rules with their follow rate and cost, then Sessions, Execution windows and Day & Time, through the
 * Reports parts in R only (a backtest balance is notional).
 */
export function BacktestStats({ view, gradeHref }: { view: BtStatsView; gradeHref?: string | null }) {
  const { counts, figures } = view;
  const small = isSmallSample(figures.trades);
  return (
    <ROnly>
      <div className="flex flex-col gap-6">
        <section aria-labelledby="bt-stats-net" className="card-surface flex flex-col gap-5 p-5">
          <div className="flex flex-col gap-1">
            <h2 id="bt-stats-net" className="type-label text-muted-foreground">
              {`Net R after costs · ${trades(figures.trades)}`}
            </h2>
            {figures.trades ? <SignedRText value={figures.netR} bySign className="type-kpi-hero" muted={small} /> : <span className="type-kpi-hero text-muted-foreground">—</span>}
          </div>
          {figures.trades ? <FigureRow f={figures} /> : null}
          <p className="type-label text-muted-foreground">{countsNote(counts)}</p>
        </section>

        {figures.trades === 0 && counts.ruleFollowing === 0 ? (
          <section className="card-surface flex flex-col items-start gap-3 p-5">
            <h2 className="type-card-title">No graded trades yet</h2>
            <p className="type-label text-muted-foreground">Stats count the trades graded on the model&rsquo;s rules. Grade a trade and its figures show here.</p>
            {gradeHref ? (
              <Link href={gradeHref as Route} className="type-label rounded-sm text-foreground underline underline-offset-4 outline-none focus-visible:ring-2 focus-visible:ring-ring">
                Grade the next trade
              </Link>
            ) : null}
          </section>
        ) : (
          <>
            {view.models.map((m) => (
              <ModelRules key={m.id} m={m} />
            ))}
            <BucketReport sections={view.sections} headline={null} />
          </>
        )}
      </div>
    </ROnly>
  );
}

/** A rule set's Stats page body (6C): its name and dates, the picker, then the Stats; one next step when there is none yet. */
export function CohortStatsBody({ pick, view }: { pick: CohortPick; view: BtStatsView | null }) {
  if (!pick.cohort || !view)
    return (
      <section className="card-surface flex flex-col items-start gap-3 p-5">
        <h2 className="type-card-title">No rule sets yet</h2>
        <p className="type-label text-muted-foreground">A rule set is the trades graded on the same rules. Grade a session&rsquo;s trades and its rule set shows here.</p>
      </section>
    );
  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-1">
        <h2 className="type-section-title">{pick.title}</h2>
        <p className="type-label text-muted-foreground">{`${pick.description}. Rewording a rule keeps its set; adding, archiving or moving a scored rule starts a new one.`}</p>
      </div>
      <CohortPicker options={pick.options} />
      <BacktestStats view={view} />
    </div>
  );
}
