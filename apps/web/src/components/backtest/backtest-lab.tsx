"use client";

import { useViewMode } from "@/lib/view-mode";
import type { DriftRow } from "@chartemis/core";
import type { Route } from "next";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useId, useRef, useState, useTransition, type ReactNode } from "react";
import { Flag, Minus, Trash2, TriangleAlert } from "lucide-react";
import { Area, CartesianGrid, ComposedChart, Line, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { chartTheme, rAxis, stepOf } from "@/components/charts/chart-theme";
import { GradeMark } from "@/components/grade-mark";
import { InfoTip } from "@/components/info-tip";
import { RValue } from "@/components/r-value";
import { pct, ratio, SignedRText } from "@/components/reports/stat-parts";
import { isSmallSample, LowSamplePill } from "@/components/sample-size";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { formatR } from "@/lib/format";
import { cn } from "@/lib/utils";
import { unitFor } from "@/lib/view-mode";
import type { BacktestTrade, BtCohortCard, BtFigures, BtSessionRow } from "@/lib/backtest/figures";
import type { CompareView } from "@/lib/backtest/compare";
import type { CopiesMode } from "@/lib/backtest/live-scope";
import { serializeSelection, type SelectionValue } from "@/lib/accounts/selection";
import { AccountSelector, type SelectorAccount } from "@/components/accounts/account-selector";
import { useSessionGrading } from "./session-grading";
import { exitText, gradeText } from "@/lib/backtest/grade-column";
import { sampleMilestone } from "@/lib/backtest/milestones";

const R = unitFor("r");
const { colors, axis } = chartTheme;
const tick = { fill: colors.axis, fontSize: axis.fontSize };
const trades = (n: number) => `${n} ${n === 1 ? "trade" : "trades"}`;
/** A set's net R and deepest fall, or null with no trade with R: "—", never 0R (non-negotiable 2). */
const netOf = (f: BtFigures): number | null => (f.withR ? f.netR : null);
const fallOf = (f: BtFigures): number | null => (f.withR ? f.maxDrawdownR : null);
const discipline = (v: number | null) => (v === null ? "—" : `${Math.round(v)}`);

/** "Sample" marks every figure on these lab screens as fixture data (fixtures.md "Backtest"). */
export function SampleBadge() {
  return (
    <Badge variant="secondary" className="type-micro">
      Sample backtest data
    </Badge>
  );
}

/** Sessions · Live vs Backtest, as links (each is its own page). */
/** Sessions · Live vs Backtest; `base` is "/lab/backtest" or "/backtest". Compare is hidden until it is built (6C) in the app. */
export function BacktestNav({ active, base = "/lab/backtest", compare = true }: { active: "sessions" | "session" | "compare"; base?: string; compare?: boolean }) {
  const item = (id: "sessions" | "compare", href: string, label: string) => (
    <Link
      href={href as Route}
      aria-current={active === id ? "page" : undefined}
      aria-label={active === "session" && id === "sessions" ? "Back to all sessions" : undefined}
      className={cn(
        "type-label inline-flex h-8 items-center rounded-md px-3 outline-none focus-visible:ring-2 focus-visible:ring-ring",
        active === id || (active === "session" && id === "sessions") ? "bg-raised font-medium text-foreground" : "text-muted-foreground hover:text-foreground",
      )}
    >
      {label}
    </Link>
  );
  return (
    <nav aria-label="Backtesting" className="flex items-center gap-1">
      {item("sessions", base, active === "session" ? "← Sessions" : "Sessions")}
      {compare ? item("compare", `${base}/compare`, "Live vs Backtest") : null}
    </nav>
  );
}

/** One labelled figure in R. */
export function Fig({ label, children, muted, tip, sub }: { label: string; children: ReactNode; muted?: boolean; tip?: string; sub?: ReactNode }) {
  return (
    <div className="flex flex-col gap-1">
      <dt className="type-label flex items-center gap-1.5 text-muted-foreground">
        {label}
        {tip ? <InfoTip label={`About ${label}`} text={tip} /> : null}
      </dt>
      <dd className={cn("text-base font-semibold tabular-nums", muted && "text-muted-foreground")}>{children}</dd>
      {sub ? <dd className="type-label whitespace-nowrap tabular-nums text-muted-foreground">{sub}</dd> : null}
    </div>
  );
}

const RANGE_TIP = "If you kept trading these rules, the true figure is likely in this range (95%). Shown from 10 trades with R.";
const rangeR = (x: number) => `${x < 0 ? "−" : x > 0 ? "+" : ""}${Math.abs(x).toFixed(2)}R`;

export function FigureRow({ f }: { f: BtFigures }) {
  const small = isSmallSample(f.trades);
  return (
    <dl className="grid max-w-[1100px] grid-cols-2 gap-x-8 gap-y-3 sm:grid-cols-3 xl:grid-cols-6">
      <Fig label={`Expectancy (of ${f.trades})`} tip={f.expectancyRange ? RANGE_TIP : undefined} sub={f.expectancyRange ? `likely ${rangeR(f.expectancyRange.lo)} to ${rangeR(f.expectancyRange.hi)}` : null}>
        <SignedRText value={f.expectancyR} bySign muted={small} />
      </Fig>
      <Fig label="Win %" muted={small} tip={f.winRange ? RANGE_TIP : undefined} sub={f.winRange ? `likely ${Math.round(f.winRange.lo)}–${Math.round(f.winRange.hi)}%` : null}>
        {pct(f.winRatePct)}
      </Fig>
      <Fig label="Profit factor" muted={small}>
        {f.profitFactor === null ? "— no losses" : ratio(f.profitFactor)}
      </Fig>
      <Fig label="W / BE / L" muted={small} sub={f.longestWins || f.longestLosses ? `longest run ${f.longestWins} W · ${f.longestLosses} L` : null}>
        {`${f.wins} / ${f.breakevens} / ${f.losses}`}
      </Fig>
      <Fig label="Deepest fall">
        {f.withR ? <SignedRText value={f.maxDrawdownR} muted={small} /> : "—"}
      </Fig>
      <Fig label="Discipline" muted={small}>
        {discipline(f.discipline)}
      </Fig>
    </dl>
  );
}

// ---------------------------------------------------------------- /backtest

export interface BacktestHero {
  readonly title: string;
  /** Null when nothing is graded on the model's present rules yet (Q193): no figures, never 0R. */
  readonly figures: BtFigures | null;
  readonly note: string;
  /** "Compare with live", or null where there is no Compare. */
  readonly compareHref: string | null;
  /** The rule set's Stats page (6C); null where there is none. */
  readonly statsHref?: string | null;
  /** With nothing graded on the present rules yet (Q193): the one next step. */
  readonly next?: { readonly href: string; readonly label: string } | null;
}

/** Trades counted apart: their count, net R over those with an R, and how many have none (4A). */
type Bucket = { readonly trades: number; readonly netR: number; readonly withoutR?: number };

/** A bucket's net R in brackets, "—" with no R at all, and the trades left out for having none. */
function BucketR({ bucket }: { bucket: Bucket }) {
  const withR = bucket.trades - (bucket.withoutR ?? 0);
  if (!bucket.trades) return null;
  return (
    <>
      (
      {withR ? <SignedRText value={bucket.netR} bySign muted={isSmallSample(bucket.trades)} /> : "—"}
      {bucket.withoutR ? `, ${bucket.withoutR} without R` : ""})
    </>
  );
}

export interface BacktestHomeProps {
  readonly sessions: readonly BtSessionRow[];
  /** The hero: a model's current rule set (the one graded most recently). Null with no rule-following graded trade. */
  readonly hero: BacktestHero | null;
  /** The other rule sets: the model's earlier ones, and other models' (6C). */
  readonly earlier?: readonly BtCohortCard[];
  /** The rule-set cards' heading ("Earlier SLQ rule sets", "Other rule sets"). */
  readonly earlierTitle?: string;
  readonly discretionary: Bucket;
  readonly notGraded: number;
  readonly notGradedHref: string | null;
  /** Backtest trades from before sessions (Q181), counted apart. */
  readonly noSession?: Bucket | null;
  /** New session, or null (the lab's is off). */
  readonly newSessionHref: string | null;
}

export function BacktestHome({ sessions, hero, earlier = [], earlierTitle = "Earlier SLQ rule sets", discretionary, notGraded, notGradedHref, noSession, newSessionHref }: BacktestHomeProps) {
  return (
    <div className="flex flex-col gap-6">
      {hero ? (
        <section aria-labelledby="bt-current" className="card-surface flex flex-col gap-5 p-5">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="flex flex-col gap-1">
              <h2 id="bt-current" className="type-label text-muted-foreground">
                {hero.figures ? `${hero.title} · ${trades(hero.figures.trades)}` : hero.title}
              </h2>
              {!hero.figures ? null : hero.figures.withR ? <SignedRText value={hero.figures.netR} bySign className="type-kpi-hero" muted={isSmallSample(hero.figures.trades)} /> : <span className="type-kpi-hero text-muted-foreground">—</span>}
              <p className="type-label text-muted-foreground">{hero.note}</p>
            </div>
            {hero.statsHref || hero.compareHref || hero.next ? (
              <div className="flex flex-wrap gap-2">
                {hero.next ? (
                  <Link href={hero.next.href as Route} className={buttonVariants({ size: "sm" })}>
                    {hero.next.label}
                  </Link>
                ) : null}
                {hero.statsHref ? (
                  <Link href={hero.statsHref as Route} className={buttonVariants({ variant: "outline", size: "sm" })}>
                    View stats
                  </Link>
                ) : null}
                {hero.compareHref ? (
                  <Link href={hero.compareHref as Route} className={buttonVariants({ variant: "outline", size: "sm" })}>
                    Compare with live
                  </Link>
                ) : null}
              </div>
            ) : null}
          </div>
          {hero.figures ? <FigureRow f={hero.figures} /> : null}
        </section>
      ) : null}

      <div className={cn("grid grid-cols-[minmax(0,1fr)] gap-6", earlier.length > 0 && "3xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]")}>
      <section aria-labelledby="bt-sessions" className="card-surface flex min-w-0 flex-col gap-3 p-5">
        <div className="flex items-center justify-between gap-4">
          <h2 id="bt-sessions" className="type-card-title">
            Your sessions
          </h2>
          {newSessionHref ? (
            <Link href={newSessionHref as Route} className={buttonVariants({ variant: "secondary" })}>
              New session
            </Link>
          ) : (
            <Button disabled title="Built in 6B">
              New session
            </Button>
          )}
        </div>
        <Table className="text-[13px]" scrollLabel="Your sessions">
          <TableHeader>
            <TableRow>
              {["Session", "Model", "Account", "Studied on", "Market range", "Trades", "Net R", "W / BE / L", "Discipline", "Sample goal"].map((h, i) => (
                <TableHead key={h} className={cn("type-micro text-muted-foreground", i >= 5 && "text-right", (i === 2 || i === 3) && "hidden xl:table-cell", i === 7 && "hidden lg:table-cell")}>
                  {h}
                </TableHead>
              ))}
            </TableRow>
          </TableHeader>
          <TableBody>
            {sessions.map((s) => {
              const small = isSmallSample(s.figures.trades);
              const done = s.goal ? Math.min(1, s.figures.trades / s.goal) : null;
              return (
                <TableRow key={s.id} className="h-10">
                  <TableCell className="font-medium">
                    {s.href ? (
                      <Link href={s.href as Route} className="rounded-sm underline decoration-muted-foreground/60 underline-offset-4 outline-none hover:decoration-foreground focus-visible:ring-2 focus-visible:ring-ring">
                        {s.name}
                      </Link>
                    ) : (
                      s.name
                    )}
                    {s.archived ? <span className="type-label font-normal text-muted-foreground"> · archived</span> : null}
                  </TableCell>
                  <TableCell>{s.model}</TableCell>
                  <TableCell className="hidden text-muted-foreground xl:table-cell">{s.account}</TableCell>
                  <TableCell className="hidden text-muted-foreground xl:table-cell">{s.studiedOn}</TableCell>
                  <TableCell className="text-muted-foreground">{s.range}</TableCell>
                  <TableCell className="text-right tabular-nums">
                    {s.trades}
                    {s.discretionary || s.toGrade ? <span className="type-label font-normal text-muted-foreground">{` (${s.trades - s.discretionary - s.toGrade} rule-following)`}</span> : null}
                  </TableCell>
                  <TableCell className="text-right">
                    {/* No rule-following graded trade yet: "—", never 0.00R (non-negotiable 2). */}
                    {s.figures.trades ? <SignedRText value={s.figures.netR} bySign muted={small} /> : <span className="text-muted-foreground">—</span>}
                  </TableCell>
                  <TableCell className={cn("hidden text-right tabular-nums lg:table-cell", small && "text-muted-foreground")}>{s.figures.trades ? `${s.figures.wins} / ${s.figures.breakevens} / ${s.figures.losses}` : "—"}</TableCell>
                  <TableCell className={cn("text-right tabular-nums", small && "text-muted-foreground")}>{s.figures.trades ? discipline(s.figures.discipline) : "—"}</TableCell>
                  <TableCell className="text-right">
                    {done === null ? (
                      <span className="text-muted-foreground">—</span>
                    ) : (
                      <span className="flex items-center justify-end gap-2 tabular-nums">
                        <span className="h-1.5 w-16 overflow-hidden rounded-full bg-raised" aria-hidden>
                          <span className="block h-full rounded-full bg-moonlight" style={{ width: `${done * 100}%` }} />
                        </span>
                        {`${s.figures.trades} of ${s.goal}`}
                      </span>
                    )}
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
        <p className="type-label text-muted-foreground">Figures count rule-following graded trades. The sample goal counts the same trades.</p>
        <p className="type-label border-t border-border pt-3 text-muted-foreground">
          <span className="font-medium text-foreground">
            {hero || earlier.length ? "Apart from every rule set:" : "Counted apart:"}
          </span>{" "}
          {trades(discretionary.trades)} discretionary <BucketR bucket={discretionary} /> ·{" "}
          {notGradedHref && notGraded > 0 ? (
            <Link href={notGradedHref as Route} className="rounded-sm text-foreground underline underline-offset-4 outline-none focus-visible:ring-2 focus-visible:ring-ring">
              {trades(notGraded)} not graded yet
            </Link>
          ) : (
            `${trades(notGraded)} not graded yet`
          )}
          {noSession && noSession.trades > 0 ? (
            <>
              {" · "}
              {trades(noSession.trades)} with no session, from before sessions <BucketR bucket={noSession} />
            </>
          ) : null}
        </p>
      </section>

      {earlier.length ? (
      <section aria-labelledby="bt-cohorts" className="card-surface flex flex-col gap-3 p-5">
        <h2 id="bt-cohorts" className="type-card-title">
          {earlierTitle}
        </h2>
        <p className="type-label text-muted-foreground">Trades graded on the same rules sit together. Rewording a rule keeps its set; adding, archiving or moving a scored rule starts a new one. Your present rules are above.</p>
        <div className={cn("grid gap-4 3xl:grid-cols-1", earlier.length > 1 ? "lg:grid-cols-2" : "max-w-[640px]")}>
          {earlier.map((c) => (
            <article key={c.key} className="flex flex-col gap-4 rounded-md bg-raised p-4" aria-labelledby={`cohort-${c.hash}`}>
              <h3 id={`cohort-${c.hash}`} className="type-body font-medium">
                {c.label}
              </h3>
              <p className="type-label text-muted-foreground">{c.note}</p>
              <dl className="grid grid-cols-3 gap-x-6 gap-y-3">
                <Fig label="Net R">
                  <SignedRText value={netOf(c.figures)} bySign muted={isSmallSample(c.figures.trades)} />
                </Fig>
                <Fig label="Expectancy">
                  <SignedRText value={c.figures.expectancyR} bySign muted={isSmallSample(c.figures.trades)} />
                </Fig>
                <Fig label="Deepest fall">
                  <SignedRText value={fallOf(c.figures)} muted={isSmallSample(c.figures.trades)} />
                </Fig>
              </dl>
              {c.statsHref || c.compareHref ? (
                <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                  {c.statsHref ? (
                    <Link href={c.statsHref as Route} className={buttonVariants({ variant: "outline", size: "sm" })}>
                      View stats<span className="sr-only">{` for ${c.model ? `${c.model} · ` : ""}${c.label}`}</span>
                    </Link>
                  ) : null}
                  {c.compareHref ? (
                    <Link href={c.compareHref as Route} className={buttonVariants({ variant: "outline", size: "sm" })}>
                      Compare with live<span className="sr-only">{` for ${c.model ? `${c.model} · ` : ""}${c.label}`}</span>
                    </Link>
                  ) : null}
                </div>
              ) : null}
            </article>
          ))}
        </div>
      </section>
      ) : null}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- /backtest/[session]

const dayIn = (timeZone: string) => new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone });
const timeIn = (timeZone: string) => new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone });



/**
 * The session's trades, newest first. `tradeBase` ("/trades") links each trade's page, where it is
 * graded (app); without it the lab says what "Grade #N" will do.
 */
/**
 * The workbench's two panes (Ikram, 8 Dec 2026): from 1680px the ticket sits on the left and the session's
 * trades on the right, so each saved trade lands beside the row it came from. Below that they stack.
 */
export function SessionPanes({ ticket, trades }: { ticket: ReactNode; trades: ReactNode }) {
  if (!ticket) return <>{trades}</>;
  return (
    <div className="grid grid-cols-1 items-start gap-6 min-[1680px]:grid-cols-2 [&>*]:min-w-0">
      {ticket}
      {trades}
    </div>
  );
}

/** Removes a session's trade (true) or brings it back (false): Q192. */
export type RemoveSessionTrade = (id: unknown, removed: unknown) => Promise<{ readonly ok: true; readonly id: string; readonly rev: number } | { readonly ok: false; readonly message: string }>;

/**
 * "Grade again" quiet until you are on its row (audit P2-6): muted text, its underline only on the row's
 * hover or focus, so 20 rows don't shout it. Always visible (AA), and underlined where there is no hover.
 */
const GRADE_AGAIN =
  "type-label rounded-sm text-muted-foreground underline decoration-transparent underline-offset-4 outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring group-hover:decoration-current group-focus-within:decoration-current [@media(hover:none)]:decoration-current";

/** A saved grade as one compact mark (audit P2-6): icon and a word, the full line in the tooltip and for screen readers. */
function GradeMarkView({ g }: { g: ReturnType<typeof gradeText> }) {
  // Rules kept ("9/10", ✕ on a rule break, the A+ laurel; Ikram 11 Dec 2026) once graded; "To grade" or "Not fully graded" before.
  if (g.letter || g.discretionary) return <GradeMark letter={g.letter ?? null} score={g.score} discretionary={g.discretionary} size="sm" align />;
  const icon = g.mark === "open" ? <Minus aria-hidden className="size-4 text-muted-foreground" /> : null;
  return (
    <span className={cn("inline-flex items-center gap-1.5", g.tone)} title={g.text}>
      {icon ? (
        <span aria-hidden className="inline-flex">
          {icon}
        </span>
      ) : null}
      <span aria-hidden>{g.short}</span>
      <span className="sr-only">{g.text}</span>
    </span>
  );
}

export function SessionTrades({
  trades: list,
  tradeBase,
  timeZone = "Europe/London",
  remove,
}: {
  trades: readonly BacktestTrade[];
  tradeBase?: string;
  timeZone?: string;
  /** Remove a trade from the session, after a confirm, with Restore (Q192). Absent: no Remove (an archived session). */
  remove?: RemoveSessionTrade;
}) {
  const router = useRouter();
  // Q192: one row asks to confirm at a time; the last removal can be restored.
  const [confirming, setConfirming] = useState<string | null>(null);
  const [removing, setRemoving] = useState(false);
  const [removed, setRemoved] = useState<{ id: string; n: number } | null>(null);
  const [removeError, setRemoveError] = useState<string | null>(null);
  const restoreRef = useRef<HTMLButtonElement | null>(null);
  const binRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const doRemove = async (t: BacktestTrade) => {
    if (!remove || removing) return;
    setRemoving(true);
    setRemoveError(null);
    const res = await remove(t.id, true);
    setRemoving(false);
    if (!res.ok) {
      setRemoveError(res.message);
      return;
    }
    setConfirming(null);
    setRemoved({ id: t.id, n: t.n });
    router.refresh();
    requestAnimationFrame(() => restoreRef.current?.focus());
  };
  const doRestore = async () => {
    if (!remove || !removed || removing) return;
    setRemoving(true);
    setRemoveError(null);
    const res = await remove(removed.id, false);
    setRemoving(false);
    if (!res.ok) {
      setRemoveError(res.message);
      return;
    }
    setRemoved(null);
    setNote(`Trade #${removed.n} is back in the session.`);
    router.refresh();
  };
  const tradeHref = tradeBase ? (t: BacktestTrade) => `${tradeBase}/${t.id}` : undefined;
  // The session's grading page (any account, not just the header's), which returns here after Save.
  const gradeHref = tradeBase ? (t: BacktestTrade) => (t.session ? `/backtest/${t.session}/grade/${t.id}` : `/grade/${t.id}`) : undefined;
  const DAY = dayIn(timeZone);
  const TIME = timeIn(timeZone);
  const [note, setNote] = useState<string | null>(null);
  // V1.2 P1: on a session page, "Grade #N" opens the grading drawer (the link stays for a new tab).
  const grading = useSessionGrading();
  const maskResults = grading?.resultsHiddenOpen ?? false;
  return (
    <section aria-labelledby="session-trades" className="card-surface flex w-full flex-col gap-3 p-5">
      <h2 id="session-trades" className="type-card-title">
        Trades in this session
      </h2>
      <Table className="text-[13px]">
        <TableHeader>
          <TableRow>
            {["#", "Market date", `Open (${timeZone === "UTC" ? "UTC" : (timeZone.split("/").pop() ?? timeZone).replace(/_/g, " ")})`, "Side", "Exit", "Net R", "Grade"].map((h, i) => (
              <TableHead key={h} className={cn("type-micro text-muted-foreground", i === 5 && "text-right", i === 6 && "pl-6")}>
                {h}
              </TableHead>
            ))}
            {remove ? (
              <TableHead className="w-0">
                <span className="sr-only">Remove</span>
              </TableHead>
            ) : null}
          </TableRow>
        </TableHeader>
        <TableBody>
          {[...list].reverse().map((t) => {
            const g = gradeText(t);
            return (
              <TableRow key={t.id} className="group h-10">
                <TableCell className="tabular-nums text-muted-foreground">
                  {tradeHref ? (
                    <Link href={tradeHref(t) as Route} aria-label={`Trade #${t.n}`} className="rounded-sm underline decoration-muted-foreground/60 underline-offset-4 outline-none focus-visible:ring-2 focus-visible:ring-ring">
                      {t.n}
                    </Link>
                  ) : (
                    t.n
                  )}
                </TableCell>
                <TableCell>{DAY.format(new Date(t.openedAt))}</TableCell>
                <TableCell className="tabular-nums">{TIME.format(new Date(t.openedAt))}</TableCell>
                <TableCell>{t.direction === "long" ? "Long" : "Short"}</TableCell>
                <TableCell className="text-muted-foreground">{maskResults ? "Hidden" : exitText(t)}</TableCell>
                <TableCell className="text-right">
                  {maskResults ? (
                    <span className="type-label text-muted-foreground">Hidden</span>
                  ) : t.r === null ? (
                    <span className="type-label text-muted-foreground">No R (no stop)</span>
                  ) : (
                    <RValue value={t.r} />
                  )}
                </TableCell>
                <TableCell className={cn("whitespace-normal pl-6", g.tone)}>
                  {g.toGrade && grading && !gradeHref ? (
                    <button type="button" onClick={(e) => grading.open(t.id, `#${t.n}`, e.currentTarget)} className="rounded-sm underline underline-offset-4 outline-none focus-visible:ring-2 focus-visible:ring-ring">
                      Grade #{t.n}
                    </button>
                  ) : g.toGrade && gradeHref ? (
                    <Link
                      href={gradeHref(t) as Route}
                      onClick={(e) => {
                        if (!grading || e.ctrlKey || e.metaKey || e.shiftKey || e.button !== 0) return;
                        e.preventDefault();
                        grading.open(t.id, `#${t.n}`, e.currentTarget);
                      }}
                      className="rounded-sm underline underline-offset-4 outline-none focus-visible:ring-2 focus-visible:ring-ring">
                      Grade #{t.n}
                    </Link>
                  ) : g.toGrade ? (
                    <button
                      type="button"
                      onClick={() => setNote(`Lab: in the app, this opens the grading panel for trade #${t.n} and returns here.`)}
                      className="rounded-sm underline underline-offset-4 outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      Grade #{t.n}
                    </button>
                  ) : (
                    <span className="inline-flex flex-wrap items-center gap-x-3">
                      <GradeMarkView g={g} />
                      {/* Q136: grading again replaces the saved grade; the drawer opens on it. */}
                      {grading ? (
                        <button
                          type="button"
                          aria-label={`Grade again #${t.n}`}
                          onClick={(e) => grading.open(t.id, `#${t.n}`, e.currentTarget)}
                          className={GRADE_AGAIN}
                        >
                          Grade again
                        </button>
                      ) : gradeHref ? (
                        <Link href={gradeHref(t) as Route} aria-label={`Grade again #${t.n}`} className={GRADE_AGAIN}>
                          Grade again
                        </Link>
                      ) : null}
                    </span>
                  )}
                </TableCell>
                {remove ? (
                  <TableCell className="whitespace-nowrap text-right">
                    {confirming === t.id ? (
                      <span className="inline-flex items-center gap-2">
                        <span className="type-label">Remove #{t.n}?</span>
                        <Button type="button" variant="outline" size="sm" disabled={removing} onClick={() => void doRemove(t)}>
                          <Trash2 aria-hidden className="size-3.5" />
                          {removing ? "Removing…" : "Remove"}
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          disabled={removing}
                          onClick={() => {
                            setConfirming(null);
                            setRemoveError(null);
                            requestAnimationFrame(() => binRefs.current[t.id]?.focus());
                          }}
                        >
                          Cancel
                        </Button>
                      </span>
                    ) : (
                      <Button
                        ref={(el) => {
                          binRefs.current[t.id] = el;
                        }}
                        type="button"
                        variant="ghost"
                        size="sm"
                        aria-label={`Remove trade #${t.n}`}
                        title={`Remove trade #${t.n}`}
                        className="text-muted-foreground hover:text-foreground"
                        onClick={() => {
                          setConfirming(t.id);
                          setRemoveError(null);
                        }}
                      >
                        <Trash2 aria-hidden className="size-4" />
                      </Button>
                    )}
                  </TableCell>
                ) : null}
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
      {removeError ? (
        <p className="type-label text-warn" role="alert">
          {removeError}
        </p>
      ) : null}
      <div className="flex min-h-6 flex-wrap items-center gap-3">
        <p className="type-label text-muted-foreground" role="status">
          {removed ? `Trade #${removed.n} removed. It's left out of every figure, and the trades after it are numbered again.` : (note ?? "")}
        </p>
        {removed && remove ? (
          <Button ref={restoreRef} type="button" variant="outline" size="sm" disabled={removing} onClick={() => void doRestore()}>
            Restore
          </Button>
        ) : null}
      </div>
    </section>
  );
}

/**
 * "All 34 logged, graded or not: +3.20R · W / BE / L 14 / 6 / 14" (V1.2 P1): every trade logged, discretionary
 * and ungraded too, so the result shows while grading catches up. Quieter than the rule-following figures,
 * which stay the hero; shown only when something is counted apart, greyed under 10 trades.
 */
export function AllLoggedLine({ all, counted, masked = false }: { all: BtFigures; counted: number; masked?: boolean }) {
  if (all.trades === 0 || all.trades === counted) return null;
  if (masked) {
    return <p className="type-label text-muted-foreground">{`All ${all.trades} logged, graded or not: Hidden`}</p>;
  }
  const small = isSmallSample(all.trades);
  return (
    <p className="type-label text-muted-foreground">
      {`All ${all.trades} logged, graded or not: `}
      {all.withR ? <SignedRText value={all.netR} bySign muted={small} className="font-medium" /> : "— no trades with R"}
      {` · W / BE / L ${all.wins} / ${all.breakevens} / ${all.losses}`}
      {all.withR < all.trades ? ` · ${all.trades - all.withR} without R` : ""}
      {small ? <span className="sr-only"> (low sample)</span> : null}
    </p>
  );
}

/** The sample goal as a thin bar under its count: how far the session is toward a sample worth reading. */
function SampleGoalBar({ done, goal }: { done: number; goal: number }) {
  const share = Math.min(1, done / goal);
  return (
    <span aria-hidden className="block h-1.5 w-28 overflow-hidden rounded-full bg-raised">
      <span className={"block h-full rounded-full bg-moonlight transition-[width] duration-300"} style={{ width: `${share * 100}%` }} />
    </span>
  );
}

/**
 * The session's hunt line (V1.2 P2-b): cumulative net R by trade number over the same trades as the
 * figures beside it, so each saved trade visibly moves it. Small and still; it draws in once.
 */
export function SessionSparkline({ curve }: { curve: BtSessionRow["curve"] }) {
  if (curve.length < 2) return null;
  const W = 440;
  const H = 64;
  const pad = 6;
  const values = [0, ...curve.map((p) => p.cumR)];
  const lo = Math.min(...values);
  const hi = Math.max(...values);
  const span = hi - lo || 1;
  const x = (i: number) => pad + (i / (values.length - 1)) * (W - pad * 2);
  const y = (v: number) => pad + (1 - (v - lo) / span) * (H - pad * 2);
  const d = values.map((v, i) => `${i ? "L" : "M"} ${x(i).toFixed(1)} ${y(v).toFixed(1)}`).join(" ");
  const last = values.length - 1;
  const angle = (Math.atan2(y(values[last]!) - y(values[last - 1]!), x(last) - x(last - 1)) * 180) / Math.PI;
  const end = values[last]!;
  return (
    <div className="ml-auto flex min-w-[240px] max-w-[440px] flex-1 flex-col gap-1 max-md:ml-0">
      <dt className="type-label text-muted-foreground">By trade number</dt>
      <dd className="hunt-draw">
        <svg width="100%" height={H} preserveAspectRatio="xMaxYMid meet" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Cumulative net R by trade number: ${formatR(end)} after ${curve.length} trades`} className="overflow-visible">
          <line x1={pad} x2={W - pad} y1={y(0)} y2={y(0)} stroke={chartTheme.colors.cursor} strokeDasharray="2 4" />
          <path className="hunt-line" d={d} fill="none" stroke={chartTheme.colors.cumulative} strokeWidth={chartTheme.huntLine.strokeWidth} strokeLinejoin="round" strokeLinecap="round" />
          <g transform={`translate(${x(last)} ${y(end)}) rotate(${angle})`} aria-hidden>
            <path className="hunt-arrow" d="M 3 0 L -9 -5.5 L -6 0 L -9 5.5 Z" fill={chartTheme.colors.cumulative} stroke={chartTheme.colors.surface} strokeWidth={1.25} strokeLinejoin="round" />
          </g>
        </svg>
      </dd>
    </div>
  );
}

/**
 * A reached sample milestone (audit P2-3): one line with Compare, and one brass sweep across the strip
 * the first time this browser sees it for this session (design-direction §5.5, an earned moment).
 */
function useMilestoneSweep(sessionId: string, at: number | null) {
  const ref = useRef<HTMLElement>(null);
  useEffect(() => {
    if (at === null) return;
    const key = `chartemis:sample-milestone:${sessionId}:${at}`;
    try {
      if (window.localStorage.getItem(key)) return;
      window.localStorage.setItem(key, "1");
      ref.current?.classList.add("moment-sweep");
    } catch {
      // Storage can be unavailable: the line still shows, with no sweep.
    }
  }, [sessionId, at]);
  return ref;
}

export function RunningStrip({
  session,
  description,
  privateDescription,
  gradesRead = true,
  compareHref,
  milestoneTrades,
}: {
  session: BtSessionRow;
  description: string;
  privateDescription?: string;
  gradesRead?: boolean;
  /** Compare with live for this session's model; the milestone line links it. */
  compareHref?: string;
  /** The lab's sample milestone: the count the line reads, in place of the session's own. */
  milestoneTrades?: number;
}) {
  const f = session.figures;
  const privacy = useViewMode((m) => m.mode) === "privacy";
  const maskResults = useSessionGrading()?.resultsHiddenOpen ?? false;
  const small = isSmallSample(f.trades);
  // Trades with R, as Compare counts them (rules-auditor).
  const milestone = sampleMilestone(milestoneTrades ?? f.withR);
  const sweepRef = useMilestoneSweep(session.id, milestone?.at ?? null);
  return (
    <section ref={sweepRef} aria-label="This session so far" className="card-surface relative flex flex-col gap-3 overflow-hidden p-5">
      <dl className="flex flex-wrap items-start gap-x-10 gap-y-3">
        <div className="flex flex-col gap-1">
          <dt className="type-label text-muted-foreground">Net R after costs</dt>
          <dd>
            {/* Nothing graded yet: "—", never 0.00R (Gate D). While results-hidden drawer is open: Hidden (H4 = A). */}
            {maskResults ? (
              <span className="type-kpi text-muted-foreground">Hidden</span>
            ) : f.trades === 0 ? (
              <span className="type-kpi text-muted-foreground">—</span>
            ) : (
              <SignedRText value={f.netR} bySign muted={small} className="type-kpi" />
            )}
          </dd>
        </div>
        <Fig label="Trades">{`${session.trades} (${f.trades} rule-following)`}</Fig>
        <Fig label="W / BE / L" muted={maskResults || small}>
          {maskResults ? "Hidden" : `${f.wins} / ${f.breakevens} / ${f.losses}`}
        </Fig>
        <Fig label="Discipline" muted={small} tip={`Figures count the ${f.trades} rule-following graded trades. Discretionary and ungraded trades are counted apart.`}>
          {discipline(f.discipline)}
        </Fig>
        <div className="flex flex-col gap-1">
          <dt className="type-label text-muted-foreground">Sample goal</dt>
          <dd className="type-body flex flex-col gap-1.5 font-medium tabular-nums">
            {session.goal ? (
              <>
                <span>{f.trades >= session.goal ? `${f.trades} of ${session.goal} · reached` : `${f.trades} of ${session.goal}`}</span>
                <SampleGoalBar done={f.trades} goal={session.goal} />
              </>
            ) : (
              "—"
            )}
          </dd>
        </div>
        {maskResults ? null : <SessionSparkline curve={session.curve} />}
      </dl>
      {/* How the figures are counted is in Discipline's (i); what is apart stays visible (V1.1 P0-5). */}
      <p className="type-label text-muted-foreground">{privacy && privateDescription ? privateDescription : description}</p>
      {milestone ? (
        <p className="type-label flex flex-wrap items-center gap-x-3 gap-y-1 text-foreground" role="status">
          <span className="inline-flex items-center gap-1.5 font-medium">
            <Flag aria-hidden className="size-4 text-bronze" />
            {milestone.text}
          </span>
          {compareHref ? (
            <Link href={compareHref as Route} className="rounded-sm underline underline-offset-4 outline-none focus-visible:ring-2 focus-visible:ring-ring">
              Compare with live
            </Link>
          ) : null}
        </p>
      ) : null}
      {apartChips(session.discretionary, session.toGrade)}
      {/* After the line that says what is apart; with grades unread every trade would look ungraded. */}
      {gradesRead ? <AllLoggedLine all={session.allFigures} counted={f.trades} masked={maskResults} /> : null}
    </section>
  );
}

// ---------------------------------------------------------------- /backtest/compare

function useUrlParam() {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [pending, start] = useTransition();
  const set = (changes: Readonly<Record<string, string | null>>) => {
    const p = new URLSearchParams(params);
    for (const [key, value] of Object.entries(changes)) {
      if (value === null) p.delete(key);
      else p.set(key, value);
    }
    const q = p.toString();
    start(() => router.replace(`${pathname}${q ? `?${q}` : ""}` as Route, { scroll: false }));
  };
  return { set, pending };
}

function SideSelect({ label, items, value, width, onChange }: { label: string; items: readonly { value: string; label: string }[]; value: string; width: string; onChange: (v: string) => void }) {
  return (
    <Select items={items} value={value} onValueChange={(v) => v && v !== value && onChange(v)}>
      <SelectTrigger aria-label={label} className={cn("h-9 max-w-full", width)}>
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {items.map((o) => (
          <SelectItem key={o.value} value={o.value}>
            {o.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

const COPIES_OPTIONS = [
  { value: "each", label: "Each execution" },
  { value: "once", label: "Once per decision" },
] as const;

function CompareControls({ view, liveAccounts }: { view: CompareView; liveAccounts?: CompareLiveAccounts }) {
  const url = useUrlParam();
  const pending = url.pending;
  // Write the sides as shown, so a stale value from an old link is dropped on the next change.
  const set = (changes: Readonly<Record<string, string | null>>) =>
    url.set({ model: view.modelId, cohort: view.cohortValue || null, live: view.liveValue === "same" ? null : view.liveValue, friction: view.frictionR ? String(view.frictionR) : null, ...changes });
  const [friction, setFriction] = useState(view.frictionR ? String(view.frictionR) : "0");
  const [kept, setKept] = useState<string | null>(view.frictionNote ?? null);
  const frictionNum = friction.trim() === "" ? 0 : Number(friction.trim().replace(",", "."));
  const frictionBad = !Number.isFinite(frictionNum) || frictionNum < 0 || frictionNum > 1;
  const commit = () => {
    if (frictionBad) {
      setFriction(String(view.frictionR));
      setKept(`Kept ${view.frictionR}R: friction is between 0 and 1R per trade.`);
      return;
    }
    setKept(null);
    setFriction(String(frictionNum));
    set({ friction: frictionNum > 0 ? String(frictionNum) : null });
  };
  return (
    <section aria-label="Sides" className={cn("card-surface flex flex-wrap items-start gap-4 p-5 transition-opacity *:max-w-full", pending && "opacity-60")} aria-busy={pending || undefined}>
      <div className="flex flex-col gap-1">
        <span className="type-label text-muted-foreground" id="cmp-model">
          Model
        </span>
        {view.modelOptions.length > 1 ? (
          // A new model starts on its own active rule set and same-rules live side.
          <SideSelect label="Model" items={view.modelOptions} value={view.modelId ?? ""} width="w-56" onChange={(v) => set({ model: v, cohort: null, live: null })} />
        ) : (
          <span className="type-body inline-flex h-9 items-center font-medium">{view.modelName}</span>
        )}
      </div>
      <div className="flex flex-col gap-1">
        <span className="type-label text-muted-foreground" id="bt-side">
          Backtest side
        </span>
        <SideSelect label="Backtest side" items={view.cohortOptions} value={view.cohortValue} width="w-96" onChange={(v) => set({ model: view.modelId, cohort: v })} />
      </div>
      <div className="flex flex-col gap-1">
        <span className="type-label text-muted-foreground" id="live-side">
          Live side
        </span>
        <SideSelect label="Live side" items={view.liveOptions} value={view.liveValue} width="w-80" onChange={(v) => set({ model: view.modelId, live: v === "same" ? null : v })} />
      </div>
      {liveAccounts && liveAccounts.choices.length > 1 ? (
        <div className="flex flex-col gap-1">
          <span className="type-label text-muted-foreground">Live accounts</span>
          <AccountSelector
            key={serializeSelection(liveAccounts.value)}
            accounts={liveAccounts.choices}
            value={liveAccounts.value}
            onApply={async (next) => {
              set({ accounts: next === "all" ? null : serializeSelection(next) });
              return { ok: true };
            }}
          />
        </div>
      ) : null}
      {liveAccounts && (liveAccounts.copiesFound > 0 || liveAccounts.copies === "once") ? (
        <div className="flex flex-col gap-1">
          <span className="type-label text-muted-foreground">Copied trades count</span>
          <SideSelect label="Copied trades count" items={COPIES_OPTIONS} value={liveAccounts.copies} width="w-48" onChange={(v) => set({ copies: v === "once" ? "once" : null })} />
        </div>
      ) : null}
      <div className="flex flex-col gap-1">
        <label htmlFor="bt-friction" className="type-label text-muted-foreground">
          Friction per backtest trade
        </label>
        <div className="flex items-center gap-2">
          <Input
            id="bt-friction"
            inputMode="decimal"
            value={friction}
            onChange={(e) => {
              setFriction(e.target.value);
              setKept(null);
            }}
            onBlur={commit}
            onKeyDown={(e) => {
              if (e.key === "Enter") commit();
            }}
            aria-invalid={frictionBad || undefined}
            aria-describedby="bt-friction-help"
            className="h-9 w-24 font-mono"
          />
          <span className="type-label text-muted-foreground">R</span>
        </div>
        <p id="bt-friction-help" className={cn("type-label max-w-64", frictionBad ? "text-warn" : "text-muted-foreground")} role="status">
          {frictionBad ? "Friction is between 0 and 1R per trade." : (kept ?? "Slippage and fills a replay can't show, taken off each backtest trade here only.")}
        </p>
      </div>
    </section>
  );
}

const delta = (live: number | null, bt: number | null, fmt: (v: number) => string) => (live === null || bt === null ? "—" : fmt(live - bt));
const signedPts = (v: number) => {
  const r = Math.round(v * 10) / 10;
  return `${r > 0 ? "+" : r < 0 ? "−" : ""}${Math.abs(r).toFixed(1)} pts`;
};
const signedRatio = (v: number) => `${v > 0.005 ? "+" : v < -0.005 ? "−" : ""}${Math.abs(v).toFixed(2)}`;

function FiguresTable({ view }: { view: CompareView }) {
  const { live, backtest } = view;
  const sl = isSmallSample(live.withR);
  const sb = isSmallSample(backtest.withR);
  const rows: { label: string; l: ReactNode; b: ReactNode; d: ReactNode; allTrades?: boolean }[] = [
    { label: "Trades", allTrades: true, l: live.trades, b: backtest.trades, d: signedRatio(live.trades - backtest.trades).replace(".00", "") },
    { label: "Trades with R", l: live.withR, b: backtest.withR, d: signedRatio(live.withR - backtest.withR).replace(".00", "") },
    { label: "Net R", l: <SignedRText value={netOf(live)} bySign muted={sl} />, b: <SignedRText value={netOf(backtest)} bySign muted={sb} />, d: delta(netOf(live), netOf(backtest), formatR) },
    { label: "Expectancy", l: <SignedRText value={live.expectancyR} bySign muted={sl} />, b: <SignedRText value={backtest.expectancyR} bySign muted={sb} />, d: delta(live.expectancyR, backtest.expectancyR, formatR) },
    { label: "Win %", l: pct(live.winRatePct), b: pct(backtest.winRatePct), d: delta(live.winRatePct, backtest.winRatePct, signedPts) },
    { label: "Profit factor", l: ratio(live.profitFactor), b: ratio(backtest.profitFactor), d: delta(live.profitFactor, backtest.profitFactor, signedRatio) },
    { label: "Average win", l: <SignedRText value={live.avgWinR} muted={sl} />, b: <SignedRText value={backtest.avgWinR} muted={sb} />, d: delta(live.avgWinR, backtest.avgWinR, formatR) },
    { label: "Average loss", l: <SignedRText value={live.avgLossR} muted={sl} />, b: <SignedRText value={backtest.avgLossR} muted={sb} />, d: delta(live.avgLossR, backtest.avgLossR, formatR) },
    { label: "Deepest fall (by trade number)", l: <SignedRText value={fallOf(live)} muted={sl} />, b: <SignedRText value={fallOf(backtest)} muted={sb} />, d: delta(fallOf(live), fallOf(backtest), formatR) },
    { label: "Discipline", allTrades: true, l: discipline(live.discipline), b: discipline(backtest.discipline), d: live.discipline === null || backtest.discipline === null ? "—" : signedPts(Math.round(live.discipline) - Math.round(backtest.discipline)).replace(".0 pts", " pts") },
    // Rules vs results (12 Dec 2026): the share that passed its model, and wins that broke a rule.
    { label: "Passed model", l: pct(view.process.live.withinPct), b: pct(view.process.backtest.withinPct), d: delta(view.process.live.withinPct, view.process.backtest.withinPct, signedPts) },
    { label: "Rule break · won", l: pct(view.process.live.luckyPct), b: pct(view.process.backtest.luckyPct), d: delta(view.process.live.luckyPct, view.process.backtest.luckyPct, signedPts) },
  ];
  return (
    <section aria-labelledby="cmp-figures" className="card-surface flex min-w-0 flex-col gap-3 p-5">
      <div className="flex flex-col gap-1">
        <h2 id="cmp-figures" className="type-card-title">
          Side by side
        </h2>
        <p className="type-label text-muted-foreground">{`${view.liveLabel} · ${view.backtestLabel}`}</p>
      </div>
      <Table className="text-[13px]" scrollLabel="Side by side">
        <TableHeader>
          <TableRow>
            <TableHead className="type-micro text-muted-foreground">Figure</TableHead>
            <TableHead className="type-micro text-right text-muted-foreground">Live</TableHead>
            <TableHead className="type-micro text-right text-muted-foreground">Backtest</TableHead>
            <TableHead className="type-micro text-right text-muted-foreground">Difference</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((r) => (
            <TableRow key={r.label} className="h-10">
              <TableCell className="text-muted-foreground">{r.label}</TableCell>
              <TableCell className={cn("text-right tabular-nums", (r.allTrades ? isSmallSample(live.trades) : sl) && "text-muted-foreground")}>{r.l}</TableCell>
              <TableCell className={cn("text-right tabular-nums", (r.allTrades ? isSmallSample(backtest.trades) : sb) && "text-muted-foreground")}>{r.b}</TableCell>
              <TableCell className="text-right tabular-nums text-muted-foreground">{r.d}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
      <p className="type-label text-muted-foreground">
        {view.frictionR ? `Backtest figures are after ${formatR(view.frictionR).replace("+", "")} of friction per trade. ` : ""}Differences use unrounded figures.
      </p>
    </section>
  );
}

function SequenceChart({ view, kind }: { view: CompareView; kind: "equity" | "drawdown" }) {
  const gid = useId().replace(/:/g, "");
  const data = view.points.map((p) => (kind === "equity" ? { n: p.n, backtest: p.backtest, raw: p.backtestRaw, live: p.live } : { n: p.n, backtest: p.backtestDd, raw: null, live: p.liveDd }));
  const values = data.flatMap((d) => [d.backtest, d.raw, d.live].filter((v): v is number => v !== null));
  const y = rAxis(values);
  const equity = kind === "equity";
  const title = equity ? "Cumulative net R by trade number" : "Drawdown by trade number";
  const showRaw = equity && view.frictionR > 0;
  const titleId = `seq-${kind}`;
  // Decision D6 (P2-5): Live takes the brand brass hunt line (solid), Backtest is the quiet moonlight dashed benchmark.
  const liveColor = colors.cumulative;
  const btColor = colors.info;
  const ticks = data.map((d) => d.n).filter((n) => n === 0 || n % 2 === 1 || n === data.length - 1);
  const anim = { isAnimationActive: false };
  return (
    <section aria-labelledby={titleId} className="card-surface flex flex-col gap-3 p-5">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id={titleId} className="type-card-title">
          {title}
        </h2>
        {equity ? null : (
          <p className="type-label tabular-nums text-muted-foreground">{`Deepest: live ${view.liveCurve.withR ? formatR(view.liveCurve.maxDrawdownR) : "—"} · backtest ${view.backtestCurve.withR ? formatR(view.backtestCurve.maxDrawdownR) : "—"}`}</p>
        )}
      </div>
      <div
        className="h-[260px]"
        role="img"
        aria-label={`${title}: live ${equity ? "ends at" : "deepest"} ${formatR(equity ? view.liveCurve.totalR : view.liveCurve.maxDrawdownR)}, backtest ${formatR(equity ? view.backtestCurve.totalR : view.backtestCurve.maxDrawdownR)}`}
      >
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={data} margin={{ ...chartTheme.margin, right: 16 }} accessibilityLayer={false} tabIndex={-1}>
            <defs>
              <linearGradient id={`${gid}-live`} x1="0" y1={equity ? "0" : "1"} x2="0" y2={equity ? "1" : "0"}>
                <stop offset="0%" stopColor={liveColor} stopOpacity={chartTheme.area.topOpacity} />
                <stop offset="100%" stopColor={liveColor} stopOpacity={chartTheme.area.bottomOpacity} />
              </linearGradient>
            </defs>
            <CartesianGrid vertical={false} stroke={colors.grid} />
            <XAxis dataKey="n" tickLine={false} axisLine={false} tickMargin={axis.tickMargin} tick={tick} ticks={ticks} interval={0} tickFormatter={(n: number) => (n === 0 ? "Start" : `#${n}`)} />
            <YAxis width={56} interval={0} tickLine={false} axisLine={false} tick={tick} domain={y.domain} ticks={y.ticks} tickFormatter={(v: number) => R.tick(v, stepOf(y.ticks))} />
            <ReferenceLine y={0} stroke={colors.cursor} strokeDasharray="2 4" />
            <Tooltip
              cursor={{ stroke: colors.cursor }}
              content={({ active, payload }) => {
                const p = payload?.[0]?.payload as (typeof data)[number] | undefined;
                if (!active || !p) return null;
                return (
                  <div className="flex flex-col gap-1 rounded-md bg-popover px-3 py-2 text-popover-foreground shadow-pop">
                    <p className="type-micro text-muted-foreground">{p.n === 0 ? "Start" : `Trade #${p.n}`}</p>
                    {p.live !== null ? <p className="type-label tabular-nums">Live: {formatR(p.live)}</p> : null}
                    {p.backtest !== null ? <p className="type-label tabular-nums">Backtest: {formatR(p.backtest)}</p> : null}
                    {showRaw && p.raw !== null ? <p className="type-label tabular-nums text-muted-foreground">Before friction: {formatR(p.raw)}</p> : null}
                  </div>
                );
              }}
            />
            {showRaw ? <Line type="linear" dataKey="raw" stroke={btColor} strokeOpacity={0.45} strokeWidth={1.5} strokeDasharray="3 4" dot={false} connectNulls={false} {...anim} /> : null}
            {equity ? (
              <>
                <Line type="linear" dataKey="backtest" stroke={btColor} strokeWidth={chartTheme.line.strokeWidth} strokeDasharray="6 3" dot={false} connectNulls={false} {...anim} />
                <Area type="linear" dataKey="live" baseValue={0} stroke={liveColor} strokeWidth={chartTheme.line.strokeWidth} fill={`url(#${gid}-live)`} dot={false} connectNulls={false} {...anim} />
              </>
            ) : (
              <>
                <Line type="monotone" dataKey="backtest" stroke={btColor} strokeWidth={chartTheme.line.strokeWidth} strokeDasharray="6 3" dot={false} connectNulls={false} {...anim} />
                <Area type="monotone" dataKey="live" baseValue={0} stroke={liveColor} strokeWidth={chartTheme.line.strokeWidth} fill={`url(#${gid}-live)`} dot={false} connectNulls={false} {...anim} />
              </>
            )}
          </ComposedChart>
        </ResponsiveContainer>
      </div>
      <ul className="type-label flex flex-wrap justify-center gap-5 text-muted-foreground" aria-hidden>
        <li className="flex items-center gap-1.5">
          <span className="h-0.5 w-4 rounded-full" style={{ background: liveColor }} /> Live
        </li>
        <li className="flex items-center gap-1.5">
          <span className="w-4 border-t-2 border-dashed" style={{ borderColor: btColor }} /> Backtest{view.frictionR ? " (after friction)" : ""}
        </li>
        {showRaw ? (
          <li className="flex items-center gap-1.5">
            <span className="w-4 border-t-2 border-dashed opacity-45" style={{ borderColor: btColor }} /> Backtest before friction
          </li>
        ) : null}
      </ul>
    </section>
  );
}

const isLevel = (r: DriftRow) => r.deltaPts !== null && Math.round(r.deltaPts * 10) === 0;

function DriftRowView({ r, rate }: { r: DriftRow; rate: (x: DriftRow["live"]) => string }) {
  const wide = !r.lowSample && r.deltaPts !== null && Math.abs(r.deltaPts) >= 5;
  // Only a rule kept less often live is a warning; one kept more often live is marked plainly (from #92).
  const worse = wide && r.deltaPts! < 0;
  return (
    <TableRow className={cn("h-10", r.lowSample && "text-muted-foreground")}>
      <TableCell className="max-w-[560px] whitespace-normal">
        {r.text}
        {r.retired ? <span className="type-label ml-2 text-muted-foreground">· no longer in the model</span> : null}
      </TableCell>
      <TableCell className="text-right tabular-nums">
        {rate(r.live)} <span className="type-label text-muted-foreground">{`n = ${r.live.decided}`}</span>
      </TableCell>
      <TableCell className="text-right tabular-nums">
        {rate(r.backtest)} <span className="type-label text-muted-foreground">{`n = ${r.backtest.decided}`}</span>
      </TableCell>
      <TableCell className={cn("text-right tabular-nums", worse && "text-warn", wide && "font-semibold")}>
        {worse ? <TriangleAlert aria-hidden strokeWidth={1.5} className="mr-1 inline size-3 align-[-1px]" /> : null}
        {r.deltaPts === null ? "—" : signedPts(r.deltaPts)}
        {wide ? <span className="sr-only">{worse ? " (marked: kept 5 points or more less often live)" : " (kept 5 points or more often live)"}</span> : null}
      </TableCell>
    </TableRow>
  );
}

function DriftTable({ rows: all }: { rows: readonly DriftRow[] }) {
  const rate = (x: DriftRow["live"]) => (x.ratePct === null ? "—" : `${Math.round(x.ratePct)}%`);
  const ordered = [...all.filter((r) => !r.lowSample), ...all.filter((r) => r.lowSample)];
  const rows = ordered.filter((r) => !isLevel(r));
  const level = ordered.filter(isLevel);
  const [showLevel, setShowLevel] = useState(false);
  return (
    <section aria-labelledby="cmp-drift" className="card-surface flex flex-col gap-3 p-5">
      <div className="flex flex-col gap-1">
        <h2 id="cmp-drift" className="type-card-title">
          Rule by rule
        </h2>
        <p className="type-label text-muted-foreground">How often each rule was kept live and in backtest, over graded trades with R. Biggest gaps first; a rule kept 5 points or more less often live is marked; under 10 graded trades on a side is greyed and listed last.</p>
      </div>
      {/* Capped on ultrawide, so a rule and its rates stay close enough to read across. */}
      <Table className="text-[13px] 3xl:max-w-[1400px]">
        <TableHeader>
          <TableRow>
            <TableHead className="type-micro text-muted-foreground">Rule</TableHead>
            <TableHead className="type-micro text-right text-muted-foreground">Live kept</TableHead>
            <TableHead className="type-micro text-right text-muted-foreground">Backtest kept</TableHead>
            <TableHead className="type-micro text-right text-muted-foreground">Live − backtest</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((r) => (
            <DriftRowView key={r.ruleId} r={r} rate={rate} />
          ))}
          {showLevel ? level.map((r) => <DriftRowView key={r.ruleId} r={r} rate={rate} />) : null}
        </TableBody>
      </Table>
      {level.length ? (
        <button
          type="button"
          aria-expanded={showLevel}
          onClick={() => setShowLevel(!showLevel)}
          className="type-label self-start rounded-sm text-foreground underline underline-offset-4 outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          {showLevel ? "Hide the rules kept equally" : `${level.length} rules kept equally on both sides`}
        </button>
      ) : null}
    </section>
  );
}

/**
 * The gap breakdown (audit P1-1): a waterfall in R per trade from backtest to live expectancy. Rows,
 * not a chart, so each step's text, figure and bar read together and a screen reader hears the list.
 */
function GapWaterfall({ view }: { view: CompareView }) {
  const g = view.gap;
  if (!g) return null;
  const rows = g.steps.map((s, i) => {
    const from = g.startR + g.steps.slice(0, i).reduce((a, x) => a + x.r, 0);
    return { ...s, from, to: from + s.r };
  });
  const ends = [0, g.startR, g.endR, ...rows.flatMap((r) => [r.from, r.to])];
  const lo = Math.min(...ends);
  const hi = Math.max(...ends);
  const span = hi - lo || 1;
  const x = (v: number) => ((v - lo) / span) * 100;
  const bar = (a: number, b: number, tone: string, thin = false) => (
    <div className="relative h-3" aria-hidden>
      <span className="absolute inset-x-0 top-0.5 h-2 rounded-sm bg-raised" />
      <span className={cn("absolute inset-y-0 rounded-sm", thin ? "top-1 h-1" : "top-0 h-3", tone)} style={{ left: `${x(Math.min(a, b))}%`, width: `max(2px, ${Math.abs(x(b) - x(a))}%)` }} />
      <span className="absolute -inset-y-0.5 w-0.5 bg-foreground/50" style={{ left: `calc(${x(0)}% - 1px)` }} />
    </div>
  );
  const small = view.smallSample;
  const fig = (v: number, strong: boolean, muted: boolean) => <span className={cn("text-right text-[13px] tabular-nums", strong && "font-semibold", muted && "text-muted-foreground")}>{formatR(v)}</span>;
  // Below md each row stacks: the label, then the bar and its figure.
  const rowCls = "grid grid-cols-[minmax(0,1fr)_5.5rem] items-center gap-x-3 gap-y-1 md:grid-cols-[minmax(0,1.2fr)_minmax(120px,1.5fr)_5.5rem]";
  const labelCls = "type-label col-span-2 min-w-0 md:col-span-1";
  const startLabel = view.frictionR ? "Backtest expectancy, before friction" : "Backtest expectancy";
  return (
    <section aria-labelledby="cmp-gap-steps" className="card-surface flex flex-col gap-3 p-5">
      <h2 id="cmp-gap-steps" className="type-card-title flex items-center gap-1.5">
        Where the gap comes from
        <InfoTip
          label="About where the gap comes from"
          text="In R per trade, from backtest expectancy before friction, less the friction you set, to live expectancy. Each rule: the extra share of live trades that missed it, times how a miss did in your backtest (missed average R − kept average R). Rules with no kept or no missed backtest trade fall into the remainder, as does overlap when one trade missed several rules. The steps add up exactly."
        />
      </h2>
      <ol role="list" className="flex flex-col gap-3">
        <li className={rowCls}>
          <span className={cn(labelCls, "font-medium text-foreground")}>
            {startLabel}
            <span className="sr-only">: starting point</span>
          </span>
          {bar(0, g.startR, "bg-foreground/70", true)}
          {fig(g.startR, true, small)}
        </li>
        {rows.map((r) => (
          <li key={r.key} className={rowCls}>
            <span className={cn(labelCls, r.lowSample ? "text-muted-foreground" : "text-foreground")}>
              <span className="line-clamp-2 break-words">{r.label}</span>
              {r.rule ? (
                <span className="block text-muted-foreground tabular-nums">
                  {`Missed ${Math.round(r.rule.liveMissPct)}% live vs ${Math.round(r.rule.backtestMissPct)}% backtest · missing it averaged ${formatR(Math.abs(r.rule.perMissR)).replace("+", "")} ${r.rule.perMissR < 0 ? "worse" : "better"}`}
                  {r.rule.retired ? " · no longer in the model" : ""}
                </span>
              ) : null}
              <span className="sr-only">{`: step, running total ${formatR(r.to)}`}</span>
            </span>
            {bar(r.from, r.to, cn(r.r >= 0 ? "bg-laurel" : "bg-terracotta", r.lowSample && "opacity-50"))}
            <span className={cn("text-right text-[13px] tabular-nums", r.lowSample || small ? "text-muted-foreground" : "font-medium")}>
              {formatR(r.r)}
              {r.lowSample ? <span className="sr-only"> (low sample)</span> : null}
            </span>
          </li>
        ))}
        <li className={cn(rowCls, "border-t border-border pt-3")}>
          <span className={cn(labelCls, "font-medium text-foreground")}>
            Live expectancy
            <span className="sr-only">: end point</span>
          </span>
          {bar(0, g.endR, "bg-foreground/70", true)}
          {fig(g.endR, true, small)}
        </li>
      </ol>
      <p className="type-label flex flex-wrap items-center gap-2 tabular-nums text-muted-foreground">
        {`Gap ${formatR(g.endR - g.startR)} per trade before friction${view.frictionR ? `, ${formatR(g.endR - g.startR + view.frictionR)} after it` : ""}.`}
        {rows.some((r) => r.lowSample) ? <LowSamplePill text="Rules with fewer than 10 graded trades on a side are greyed." /> : null}
      </p>
    </section>
  );
}

const GAP_RANGE_TIP = "If you kept trading these rules, the true difference between live and backtest expectancy is likely in this range (95%). Shown from 10 trades with R on each side.";

/**
 * Audit P1-4: a judgement on the gap in place of "may be noise". A range that crosses 0 can't tell live
 * from backtest yet; one wholly below or above 0 says the gap is real at this sample.
 */
export function gapVerdict(range: { readonly lo: number; readonly hi: number } | null, smallSample = false): string {
  if (!range) return "Fewer than 10 trades with R on a side: too few to judge the gap yet.";
  if (range.lo <= 0 && range.hi >= 0) return "The likely range includes 0, so this gap could still be noise. More trades will narrow it.";
  const side = range.hi < 0 ? "Live likely trails the backtest: the whole range is below 0" : "Live likely beats the backtest: the whole range is above 0";
  return smallSample ? `${side}, though at least one side has fewer than 30 trades with R.` : `${side}.`;
}

function CompareExpectancy({ label, figures: f }: { label: string; figures: BtFigures }) {
  const excluded = f.trades - f.withR;
  const range = f.expectancyRange;
  return (
    <Fig
      label={label}
      tip={range ? RANGE_TIP : undefined}
      sub={
        <>
          {range ? <span className="block">{`likely ${rangeR(range.lo)} to ${rangeR(range.hi)}`}</span> : null}
          <span className="block whitespace-normal">{`${f.trades} total · ${f.withR} with R${excluded ? ` · ${excluded} excluded` : ""}`}</span>
        </>
      }
    >
      <SignedRText value={f.expectancyR} bySign muted={isSmallSample(f.withR)} />
    </Fig>
  );
}

function GapHero({ view }: { view: CompareView }) {
  const { live, backtest } = view;
  const gap = live.expectancyR === null || backtest.expectancyR === null ? null : live.expectancyR - backtest.expectancyR;
  const small = isSmallSample(Math.min(live.withR, backtest.withR));
  return (
    <section aria-labelledby="cmp-gap" className="card-surface flex flex-wrap items-end justify-between gap-6 p-5">
      <div className="flex flex-col gap-1">
        <h2 id="cmp-gap" className="type-label text-muted-foreground">
          Live − backtest, expectancy per trade
        </h2>
        <span className={cn("type-kpi-hero tabular-nums", small && "text-muted-foreground")}>{gap === null ? "—" : formatR(gap)}</span>
        {view.gapRange ? (
          <p className="type-body inline-flex items-center gap-1 font-medium tabular-nums text-foreground">
            {`likely ${rangeR(view.gapRange.lo)} to ${rangeR(view.gapRange.hi)}`}
            <InfoTip label="About the likely range" text={GAP_RANGE_TIP} />
          </p>
        ) : null}
        {view.frictionR ? <p className="type-label tabular-nums text-muted-foreground">{`Backtest after ${formatR(view.frictionR).replace("+", "")} of friction per trade`}</p> : null}
      </div>
      <dl className="flex flex-wrap gap-x-10 gap-y-3">
        {view.firstN ? (
          <Fig label={live.withR === backtest.withR ? "Net R, live − backtest" : `Net R over the first ${trades(view.firstN.n)} with R each side, live − backtest`} muted={small}>
            {formatR(view.firstN.deltaR)}
          </Fig>
        ) : null}
        <CompareExpectancy label="Expectancy, live" figures={live} />
        <CompareExpectancy label="Expectancy, backtest" figures={backtest} />
      </dl>
      {live.withR < live.trades || backtest.withR < backtest.trades ? (
        <p className="type-label basis-full text-muted-foreground">Expectancy excludes trades without R, such as trades with no usable stop.</p>
      ) : null}
      {gap !== null ? (
        <p className="type-label flex basis-full flex-wrap items-center gap-2 text-muted-foreground" role="note">
          {gapVerdict(view.gapRange, view.smallSample)}
          {small ? <LowSamplePill text="Expectancy is greyed below 10 trades with R. The gap is greyed if either side falls below 10." /> : null}
        </p>
      ) : null}
    </section>
  );
}

/** Compare's live accounts (Codex review W4): the picker's accounts, the applied value and how copies count. */
export interface CompareLiveAccounts {
  readonly choices: readonly SelectorAccount[];
  readonly value: SelectionValue;
  readonly copies: CopiesMode;
  readonly copiesFound: number;
}

export function BacktestCompare({ view, liveAccounts }: { view: CompareView; /** Absent in the lab: no account picker. */ liveAccounts?: CompareLiveAccounts }) {
  return (
    <div className="flex flex-col gap-6">
      {view.missingNote ? (
        <p className="type-label text-warn" role="status">
          {view.missingNote}
        </p>
      ) : null}
      <CompareControls view={view} liveAccounts={liveAccounts} />
      <GapHero view={view} />
      <GapWaterfall view={view} />
      {/* The verdict, then the most actionable part: which rules you keep less often live than in backtest. */}
      <DriftTable rows={view.drift} />
      <div className="grid items-start gap-6 min-[1600px]:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
        <FiguresTable view={view} />
        <div className="grid gap-6 3xl:grid-cols-2">
          <SequenceChart view={view} kind="equity" />
          <SequenceChart view={view} kind="drawdown" />
        </div>
      </div>
    </div>
  );
}

/** "Not in these figures: 2 discretionary · 1 to grade", or nothing when both are 0. */
function apartChips(discretionary: number, toGrade: number): ReactNode {
  const parts = [discretionary ? `${discretionary} discretionary` : null, toGrade ? `${toGrade} to grade` : null].filter(Boolean);
  return parts.length ? (
    <p className="type-label text-muted-foreground">
      Not in these figures: <span className="font-medium text-foreground">{parts.join(" · ")}</span>
    </p>
  ) : null;
}

