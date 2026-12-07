"use client";

import { useViewMode } from "@/lib/view-mode";
import type { DriftRow } from "@chartemis/core";
import { EXIT_REASON_WORDS } from "@/lib/backtest/exit-words";
import type { Route } from "next";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useId, useRef, useState, useTransition, type ReactNode } from "react";
import { Ellipsis, Trash2, TriangleAlert } from "lucide-react";
import { Area, CartesianGrid, ComposedChart, Line, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { chartTheme, rAxis, stepOf } from "@/components/charts/chart-theme";
import { InfoTip } from "@/components/info-tip";
import { RValue } from "@/components/r-value";
import { pct, ratio, SignedRText } from "@/components/reports/stat-parts";
import { isSmallSample } from "@/components/sample-size";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { formatR } from "@/lib/format";
import { useReducedMotion } from "@/lib/use-reduced-motion";
import { cn } from "@/lib/utils";
import { unitFor } from "@/lib/view-mode";
import type { BacktestTrade, BtCohortCard, BtFigures, BtSessionRow } from "@/lib/backtest/figures";
import type { CompareView } from "@/lib/backtest/compare";
import type { QuickTradeResult } from "@/lib/backtest/actions";
import { useSessionGrading } from "./session-grading";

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
      <Fig label="W / BE / L" muted={small} sub={f.longestWins || f.longestLosses ? `runs up to ${f.longestWins} W · ${f.longestLosses} L` : null}>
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

      <div className={cn("grid grid-cols-[minmax(0,1fr)] gap-6", earlier.length > 0 && "min-[2200px]:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]")}>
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
        <div className={cn("grid gap-4 min-[2200px]:grid-cols-1", earlier.length > 1 ? "lg:grid-cols-2" : "max-w-[640px]")}>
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

function gradeText(t: BacktestTrade): { text: string; tone?: string; toGrade?: boolean } {
  const s = t.snapshot;
  if (!s) return { text: "To grade", tone: "text-ochre", toGrade: true };
  if (s.discretionary) return { text: "Discretionary" };
  const score = `${s.score.passed} of ${s.score.total} ${s.score.basis === "sections" ? "sections" : "rules"}`;
  return s.verdict === "rule-break" ? { text: `${score} · Rule break`, tone: "text-crimson" } : { text: score };
}

/** Remove and its Undo (Q192). Without them (the lab) a remove happens on the page only. */
export interface SessionTradeRemoval {
  readonly remove: (id: string) => Promise<QuickTradeResult>;
  readonly restore: (id: string, rev: number) => Promise<QuickTradeResult>;
}

const labRemoval: SessionTradeRemoval = {
  remove: async (id) => ({ ok: true, id, rev: 2 }),
  restore: async (id, rev) => ({ ok: true, id, rev: rev + 1 }),
};

/**
 * The session's trades, newest first. `tradeBase` ("/trades") links each trade's page, where it is
 * graded (app); without it the lab says what "Grade #N" will do. Each row's ⋯ menu removes the trade
 * (Q192): it asks first, the trades after it renumber (numbers follow the replay order), and Undo
 * brings it back. `removal` is absent on an archived session.
 */
export function SessionTrades({
  trades: list,
  tradeBase,
  timeZone = "Europe/London",
  removal = labRemoval,
}: {
  trades: readonly BacktestTrade[];
  tradeBase?: string;
  timeZone?: string;
  removal?: SessionTradeRemoval | null;
}) {
  const router = useRouter();
  const tradeHref = tradeBase ? (t: BacktestTrade) => `${tradeBase}/${t.id}` : undefined;
  // The session's grading page (any account, not just the header's), which returns here after Save.
  const gradeHref = tradeBase ? (t: BacktestTrade) => (t.session ? `/backtest/${t.session}/grade/${t.id}` : `/grade/${t.id}`) : undefined;
  const DAY = dayIn(timeZone);
  const TIME = timeIn(timeZone);
  const [note, setNote] = useState<string | null>(null);
  // V1.2 P1: on a session page, "Grade #N" opens the grading drawer (the link stays for a new tab).
  const grading = useSessionGrading();
  // Removed here, waiting for the page to read again (the app) or for good (the lab); renumbered at once.
  const [removed, setRemoved] = useState<ReadonlySet<string>>(new Set());
  const [asking, setAsking] = useState<{ trade: BacktestTrade; label: string } | null>(null);
  const [undo, setUndo] = useState<{ id: string; rev: number; label: string } | null>(null);
  const [busy, startBusy] = useTransition();
  const [failed, setFailed] = useState<string | null>(null);
  const menus = useRef(new Map<string, HTMLButtonElement | null>());
  const undoButton = useRef<HTMLButtonElement>(null);
  const kept = list.filter((t) => !removed.has(t.id));
  const shown = removed.size ? kept.map((t, i) => ({ ...t, n: i + 1 })) : kept;
  const closeAsk = () => {
    if (busy) return;
    const id = asking?.trade.id;
    setAsking(null);
    setFailed(null);
    if (id) requestAnimationFrame(() => menus.current.get(id)?.focus());
  };
  const describe = (t: BacktestTrade) => `#${t.n} · ${DAY.format(new Date(t.openedAt))} · ${t.symbol} ${t.direction}`;
  const confirmRemove = () => {
    if (!asking || !removal) return;
    const { trade, label } = asking;
    // Newest first on screen: the row under it (older), else the one above, else the entry row.
    const order = [...shown].reverse();
    const at = order.findIndex((t) => t.id === trade.id);
    const next = order[at + 1] ?? order[at - 1];
    startBusy(async () => {
      const res = await removal.remove(trade.id);
      if (!res.ok) {
        setFailed(res.message);
        return;
      }
      setAsking(null);
      setFailed(null);
      setRemoved((r) => new Set(r).add(trade.id));
      setUndo({ id: trade.id, rev: res.rev, label });
      if (tradeBase) router.refresh();
      requestAnimationFrame(() => {
        const target = next ? menus.current.get(next.id) : null;
        (target ?? document.querySelector<HTMLElement>("[data-row-open]") ?? undoButton.current)?.focus();
      });
    });
  };
  const runUndo = () => {
    if (!undo || !removal) return;
    const u = undo;
    startBusy(async () => {
      const res = await removal.restore(u.id, u.rev);
      if (!res.ok) {
        // A retry would fail the same way: the message says what to do instead.
        setUndo(null);
        setNote(res.message);
        return;
      }
      setUndo(null);
      setRemoved((r) => {
        const n = new Set(r);
        n.delete(u.id);
        return n;
      });
      setNote(`${u.label} is back.`);
      if (tradeBase) router.refresh();
      requestAnimationFrame(() => menus.current.get(u.id)?.focus());
    });
  };
  return (
    <section aria-labelledby="session-trades" className="card-surface flex w-full flex-col gap-3 p-5">
      <h2 id="session-trades" className="type-card-title">
        Trades in this session
      </h2>
      <Table className="text-[13px]">
        <TableHeader>
          <TableRow>
            {["#", "Market date", "Open", "Side", "Exit", "Net R", "Grade"].map((h, i) => (
              <TableHead key={h} className={cn("type-micro text-muted-foreground", i === 5 && "text-right", i === 6 && "pl-6")}>
                {h}
              </TableHead>
            ))}
            {removal ? (
              <TableHead className="w-10">
                <span className="sr-only">Actions</span>
              </TableHead>
            ) : null}
          </TableRow>
        </TableHeader>
        <TableBody>
          {[...shown].reverse().map((t) => {
            const g = gradeText(t);
            return (
              <TableRow key={t.id} className="h-10">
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
                <TableCell className="text-muted-foreground">{t.exitReason && t.exitReason !== "manual" ? EXIT_REASON_WORDS[t.exitReason] : "—"}</TableCell>
                <TableCell className="text-right">
                  {t.r === null ? <span className="type-label text-muted-foreground">No R (no stop)</span> : <RValue value={t.r} />}
                </TableCell>
                <TableCell className={cn("pl-6", g.tone)}>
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
                    g.text
                  )}
                </TableCell>
                {removal ? (
                  <TableCell className="w-10 text-right">
                    <DropdownMenu>
                      <DropdownMenuTrigger
                        ref={(el: HTMLButtonElement | null) => {
                          menus.current.set(t.id, el);
                        }}
                        aria-label={`Actions for trade #${t.n}`}
                        className={buttonVariants({ size: "icon-sm", variant: "ghost" })}
                      >
                        <Ellipsis aria-hidden strokeWidth={1.5} />
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end" className="w-44">
                        <DropdownMenuItem
                          onClick={() => {
                            setFailed(null);
                            setAsking({ trade: t, label: `#${t.n}` });
                          }}
                        >
                          <Trash2 aria-hidden strokeWidth={1.5} />
                          Remove trade
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </TableCell>
                ) : null}
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
      {/* The message is announced; Undo sits beside it, outside the live region (ui-review V1.2 P2). */}
      <div className="flex flex-wrap items-center gap-2">
        <p className={cn("type-label", undo ? "text-foreground" : "text-muted-foreground")} role="status">
          {undo ? `${undo.label} removed. Later trades are renumbered. Undo is below the list until you remove another.` : (note ?? "")}
        </p>
        {undo ? (
          <Button ref={undoButton} type="button" size="sm" variant="outline" onClick={runUndo} disabled={busy}>
            Undo
          </Button>
        ) : null}
      </div>
      <Dialog
        open={!!asking}
        onOpenChange={(open) => {
          if (!open) closeAsk();
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Remove trade {asking?.label}?</DialogTitle>
            <DialogDescription>
              {asking ? describe(asking.trade) : ""}. It leaves every figure in this session, and the trades after it are renumbered.
              {asking?.trade.snapshot ? " Its grade is kept with it." : ""} You can undo this straight after.
            </DialogDescription>
          </DialogHeader>
          {failed ? (
            <p className="type-label text-ochre" role="alert">
              {failed}
            </p>
          ) : null}
          <DialogFooter>
            <Button type="button" variant="ghost" autoFocus onClick={closeAsk} disabled={busy}>
              Keep it
            </Button>
            <Button type="button" variant="outline" onClick={confirmRemove} disabled={busy}>
              <Trash2 aria-hidden strokeWidth={1.5} />
              {busy ? "Removing…" : "Remove"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </section>
  );
}

/**
 * "All 34 logged, graded or not: +3.20R · W / BE / L 14 / 6 / 14" (V1.2 P1): every trade logged, discretionary
 * and ungraded too, so the result shows while grading catches up. Quieter than the rule-following figures,
 * which stay the hero; shown only when something is counted apart, greyed under 10 trades.
 */
export function AllLoggedLine({ all, counted }: { all: BtFigures; counted: number }) {
  if (all.trades === 0 || all.trades === counted) return null;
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

export function RunningStrip({ session, description, privateDescription, gradesRead = true }: { session: BtSessionRow; description: string; privateDescription?: string; gradesRead?: boolean }) {
  const f = session.figures;
  const privacy = useViewMode((m) => m.mode) === "privacy";
  const small = isSmallSample(f.trades);
  return (
    <section aria-label="This session so far" className="card-surface flex flex-col gap-3 p-5">
      <dl className="flex flex-wrap items-start gap-x-10 gap-y-3">
        <div className="flex flex-col gap-1">
          <dt className="type-label text-muted-foreground">Net R after costs</dt>
          <dd>
            {/* Nothing graded yet: "—", never 0.00R (Gate D). */}
            {f.trades === 0 ? <span className="type-kpi text-muted-foreground">—</span> : <SignedRText value={f.netR} bySign muted={small} className="type-kpi" />}
          </dd>
        </div>
        <Fig label="Trades">{`${session.trades} (${f.trades} rule-following)`}</Fig>
        <Fig label="W / BE / L" muted={small}>
          {`${f.wins} / ${f.breakevens} / ${f.losses}`}
        </Fig>
        <Fig label="Discipline" muted={small} tip={`Figures count the ${f.trades} rule-following graded trades. Discretionary and ungraded trades are counted apart.`}>
          {discipline(f.discipline)}
        </Fig>
        <Fig label="Sample goal">{session.goal ? `${f.trades} of ${session.goal}` : "—"}</Fig>
      </dl>
      {/* How the figures are counted is in Discipline's (i); what is apart stays visible (V1.1 P0-5). */}
      <p className="type-label text-muted-foreground">{privacy && privateDescription ? privateDescription : description}</p>
      {apartChips(session.discretionary, session.toGrade)}
      {/* After the line that says what is apart; with grades unread every trade would look ungraded. */}
      {gradesRead ? <AllLoggedLine all={session.allFigures} counted={f.trades} /> : null}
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
      <SelectTrigger aria-label={label} className={cn("h-9", width)}>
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

function CompareControls({ view }: { view: CompareView }) {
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
    <section aria-label="Sides" className={cn("card-surface flex flex-wrap items-start gap-4 p-5 transition-opacity", pending && "opacity-60")} aria-busy={pending || undefined}>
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
        <p id="bt-friction-help" className={cn("type-label max-w-64", frictionBad ? "text-ochre" : "text-muted-foreground")} role="status">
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
  const sl = isSmallSample(live.trades);
  const sb = isSmallSample(backtest.trades);
  const rows: { label: string; l: ReactNode; b: ReactNode; d: ReactNode }[] = [
    { label: "Trades", l: live.trades, b: backtest.trades, d: signedRatio(live.trades - backtest.trades).replace(".00", "") },
    { label: "Net R", l: <SignedRText value={netOf(live)} bySign muted={sl} />, b: <SignedRText value={netOf(backtest)} bySign muted={sb} />, d: delta(netOf(live), netOf(backtest), formatR) },
    { label: "Expectancy", l: <SignedRText value={live.expectancyR} bySign muted={sl} />, b: <SignedRText value={backtest.expectancyR} bySign muted={sb} />, d: delta(live.expectancyR, backtest.expectancyR, formatR) },
    { label: "Win %", l: pct(live.winRatePct), b: pct(backtest.winRatePct), d: delta(live.winRatePct, backtest.winRatePct, signedPts) },
    { label: "Profit factor", l: ratio(live.profitFactor), b: ratio(backtest.profitFactor), d: delta(live.profitFactor, backtest.profitFactor, signedRatio) },
    { label: "Average win", l: <SignedRText value={live.avgWinR} muted={sl} />, b: <SignedRText value={backtest.avgWinR} muted={sb} />, d: delta(live.avgWinR, backtest.avgWinR, formatR) },
    { label: "Average loss", l: <SignedRText value={live.avgLossR} muted={sl} />, b: <SignedRText value={backtest.avgLossR} muted={sb} />, d: delta(live.avgLossR, backtest.avgLossR, formatR) },
    { label: "Deepest fall (by trade number)", l: <SignedRText value={fallOf(live)} muted={sl} />, b: <SignedRText value={fallOf(backtest)} muted={sb} />, d: delta(fallOf(live), fallOf(backtest), formatR) },
    { label: "Discipline", l: discipline(live.discipline), b: discipline(backtest.discipline), d: live.discipline === null || backtest.discipline === null ? "—" : signedPts(Math.round(live.discipline) - Math.round(backtest.discipline)).replace(".0 pts", " pts") },
  ];
  return (
    <section aria-labelledby="cmp-figures" className="card-surface flex flex-col gap-3 p-5">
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
              <TableCell className={cn("text-right tabular-nums", sl && "text-muted-foreground")}>{r.l}</TableCell>
              <TableCell className={cn("text-right tabular-nums", sb && "text-muted-foreground")}>{r.b}</TableCell>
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
  const reducedMotion = useReducedMotion();
  const gid = useId().replace(/:/g, "");
  const data = view.points.map((p) => (kind === "equity" ? { n: p.n, backtest: p.backtest, raw: p.backtestRaw, live: p.live } : { n: p.n, backtest: p.backtestDd, raw: null, live: p.liveDd }));
  const values = data.flatMap((d) => [d.backtest, d.raw, d.live].filter((v): v is number => v !== null));
  const y = rAxis(values);
  const equity = kind === "equity";
  const title = equity ? "Cumulative net R by trade number" : "Drawdown by trade number";
  const showRaw = equity && view.frictionR > 0;
  const titleId = `seq-${kind}`;
  // One colour per side in both charts (ui-reviewer, 4 Dec): backtest gold, live moonlight, live dashed in the drawdown.
  const btColor = colors.cumulative;
  const liveColor = colors.info;
  const ticks = data.map((d) => d.n).filter((n) => n === 0 || n % 2 === 1 || n === data.length - 1);
  const anim = { isAnimationActive: !reducedMotion, animationDuration: chartTheme.drawInMs, animationEasing: "ease-out" as const };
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
              <linearGradient id={`${gid}-bt`} x1="0" y1={equity ? "0" : "1"} x2="0" y2={equity ? "1" : "0"}>
                <stop offset="0%" stopColor={btColor} stopOpacity={chartTheme.area.topOpacity} />
                <stop offset="100%" stopColor={btColor} stopOpacity={chartTheme.area.bottomOpacity} />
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
            {showRaw ? <Line type="linear" dataKey="raw" stroke={colors.cumulative} strokeOpacity={0.5} strokeWidth={1.5} strokeDasharray="4 4" dot={false} connectNulls={false} {...anim} /> : null}
            {equity ? (
              <>
                <Area type="linear" dataKey="backtest" baseValue={0} stroke={btColor} strokeWidth={chartTheme.line.strokeWidth} fill={`url(#${gid}-bt)`} dot={false} connectNulls={false} {...anim} />
                <Line type="linear" dataKey="live" stroke={liveColor} strokeWidth={chartTheme.line.strokeWidth} dot={false} connectNulls={false} {...anim} />
              </>
            ) : (
              <>
                <Area type="stepAfter" dataKey="backtest" baseValue={0} stroke={btColor} strokeWidth={chartTheme.line.strokeWidth} fill={`url(#${gid}-bt)`} dot={false} connectNulls={false} {...anim} />
                <Line type="stepAfter" dataKey="live" stroke={liveColor} strokeWidth={chartTheme.line.strokeWidth} strokeDasharray="6 3" dot={false} connectNulls={false} {...anim} />
              </>
            )}
          </ComposedChart>
        </ResponsiveContainer>
      </div>
      <ul className="type-label flex flex-wrap justify-center gap-5 text-muted-foreground" aria-hidden>
        <li className="flex items-center gap-1.5">
          {equity ? <span className="h-0.5 w-4 rounded-full" style={{ background: liveColor }} /> : <span className="w-4 border-t-2 border-dashed" style={{ borderColor: liveColor }} />} Live
        </li>
        <li className="flex items-center gap-1.5">
          <span className="h-0.5 w-4 rounded-full" style={{ background: btColor }} /> Backtest{view.frictionR ? " (after friction)" : ""}
        </li>
        {showRaw ? (
          <li className="flex items-center gap-1.5">
            <span className="w-4 border-t-2 border-dashed opacity-50" style={{ borderColor: colors.cumulative }} /> Backtest before friction
          </li>
        ) : null}
      </ul>
    </section>
  );
}

const isLevel = (r: DriftRow) => r.deltaPts !== null && Math.round(r.deltaPts * 10) === 0;

function DriftRowView({ r, rate }: { r: DriftRow; rate: (x: DriftRow["live"]) => string }) {
  const wide = !r.lowSample && r.deltaPts !== null && Math.abs(r.deltaPts) >= 5;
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
      <TableCell className={cn("text-right tabular-nums", wide && "text-ochre")}>
        {wide ? <TriangleAlert aria-hidden strokeWidth={1.5} className="mr-1 inline size-3 align-[-1px]" /> : null}
        {r.deltaPts === null ? "—" : signedPts(r.deltaPts)}
        {wide ? <span className="sr-only"> (marked: a gap of 5 points or more)</span> : null}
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
        <p className="type-label text-muted-foreground">How often each rule was kept live and in backtest, over graded trades with R. Biggest gaps first; a gap of 5 points or more is marked; under 10 graded trades on a side is greyed and listed last.</p>
      </div>
      <Table className="text-[13px]">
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

function GapHero({ view }: { view: CompareView }) {
  const { live, backtest } = view;
  const gap = live.expectancyR === null || backtest.expectancyR === null ? null : live.expectancyR - backtest.expectancyR;
  const small = isSmallSample(Math.min(live.trades, backtest.trades));
  return (
    <section aria-labelledby="cmp-gap" className="card-surface flex flex-wrap items-end justify-between gap-6 p-5">
      <div className="flex flex-col gap-1">
        <h2 id="cmp-gap" className="type-label text-muted-foreground">
          Live − backtest, expectancy per trade
        </h2>
        <span className={cn("type-kpi-hero tabular-nums", small && "text-muted-foreground")}>{gap === null ? "—" : formatR(gap)}</span>
        <p className="type-label tabular-nums text-muted-foreground">{`${trades(live.trades)} live · ${trades(backtest.trades)} backtest${view.frictionR ? ` · backtest after ${formatR(view.frictionR).replace("+", "")} of friction per trade` : ""}`}</p>
      </div>
      <dl className="flex flex-wrap gap-x-10 gap-y-3">
        {view.firstN ? (
          <Fig label={live.withR === backtest.withR ? "Net R, live − backtest" : `Net R over the first ${view.firstN.n} trades each side, live − backtest`} muted={small}>
            {formatR(view.firstN.deltaR)}
          </Fig>
        ) : null}
        <Fig label="Expectancy, live">
          <SignedRText value={live.expectancyR} bySign muted={isSmallSample(live.trades)} />
        </Fig>
        <Fig label="Expectancy, backtest">
          <SignedRText value={backtest.expectancyR} bySign muted={isSmallSample(backtest.trades)} />
        </Fig>
      </dl>
      {view.smallSample ? (
        <p className="type-label basis-full text-muted-foreground" role="note">
          Fewer than 30 trades a side: differences may be noise. Figures under 10 trades are greyed.
        </p>
      ) : null}
    </section>
  );
}

export function BacktestCompare({ view }: { view: CompareView }) {
  return (
    <div className="flex flex-col gap-6">
      {view.missingNote ? (
        <p className="type-label text-ochre" role="status">
          {view.missingNote}
        </p>
      ) : null}
      <CompareControls view={view} />
      <GapHero view={view} />
      <div className="grid items-start gap-6 min-[1600px]:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
        <FiguresTable view={view} />
        <div className="grid gap-6 min-[2200px]:grid-cols-2">
          <SequenceChart view={view} kind="equity" />
          <SequenceChart view={view} kind="drawdown" />
        </div>
      </div>
      <DriftTable rows={view.drift} />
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

