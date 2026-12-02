"use client";

import { deriveEntry, quickEntryForm, type DriftRow, type Instrument, type QuickEntryRow, type TradingSettings } from "@chartemis/core";
import type { Route } from "next";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useId, useState, useTransition, type ReactNode } from "react";
import { Area, CartesianGrid, ComposedChart, Line, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { chartTheme, rAxis, stepOf } from "@/components/charts/chart-theme";
import { RValue } from "@/components/r-value";
import { pct, ratio, SignedRText } from "@/components/reports/stat-parts";
import { isSmallSample } from "@/components/sample-size";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { formatR } from "@/lib/format";
import { useReducedMotion } from "@/lib/use-reduced-motion";
import { cn } from "@/lib/utils";
import { unitFor } from "@/lib/view-mode";
import type { BtCohortCard, BtFigures, BtSessionRow, BtTrade, CompareView } from "@/lab/backtest-data";

const R = unitFor("r");
const { colors, axis } = chartTheme;
const tick = { fill: colors.axis, fontSize: axis.fontSize };
const trades = (n: number) => `${n} ${n === 1 ? "trade" : "trades"}`;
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
export function BacktestNav({ active }: { active: "sessions" | "compare" }) {
  const item = (id: "sessions" | "compare", href: string, label: string) => (
    <Link
      href={href as Route}
      aria-current={active === id ? "page" : undefined}
      className={cn(
        "type-label inline-flex h-8 items-center rounded-md px-3 outline-none focus-visible:ring-2 focus-visible:ring-ring",
        active === id ? "bg-raised font-medium text-foreground" : "text-muted-foreground hover:text-foreground",
      )}
    >
      {label}
    </Link>
  );
  return (
    <nav aria-label="Backtesting" className="flex items-center gap-1">
      {item("sessions", "/lab/backtest", "Sessions")}
      {item("compare", "/lab/backtest/compare", "Live vs Backtest")}
    </nav>
  );
}

/** One labelled figure in R. */
function Fig({ label, children, muted }: { label: string; children: ReactNode; muted?: boolean }) {
  return (
    <div className="flex flex-col gap-1">
      <dt className="type-label text-muted-foreground">{label}</dt>
      <dd className={cn("text-base font-semibold tabular-nums", muted && "text-muted-foreground")}>{children}</dd>
    </div>
  );
}

function FigureRow({ f }: { f: BtFigures }) {
  const small = isSmallSample(f.trades);
  return (
    <dl className="grid grid-cols-2 gap-x-8 gap-y-3 sm:grid-cols-3 xl:grid-cols-6">
      <Fig label={`Expectancy (of ${f.trades})`}>
        <SignedRText value={f.expectancyR} bySign muted={small} />
      </Fig>
      <Fig label="Win %" muted={small}>
        {pct(f.winRatePct)}
      </Fig>
      <Fig label="Profit factor" muted={small}>
        {f.profitFactor === null ? "— no losses" : ratio(f.profitFactor)}
      </Fig>
      <Fig label="W / BE / L" muted={small}>
        {`${f.wins} / ${f.breakevens} / ${f.losses}`}
      </Fig>
      <Fig label="Deepest fall">
        <SignedRText value={f.maxDrawdownR} muted={small} />
      </Fig>
      <Fig label="Discipline" muted={small}>
        {discipline(f.discipline)}
      </Fig>
    </dl>
  );
}

// ---------------------------------------------------------------- /backtest

export function BacktestHome({ sessions, cohorts, discretionary, notGraded }: { sessions: readonly BtSessionRow[]; cohorts: readonly BtCohortCard[]; discretionary: { trades: number; netR: number }; notGraded: number }) {
  const current = cohorts.find((c) => c.current)!;
  const earlier = cohorts.filter((c) => !c.current).reverse();
  return (
    <div className="flex flex-col gap-6">
      <section aria-labelledby="bt-current" className="card-surface flex flex-col gap-5 p-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex flex-col gap-1">
            <h2 id="bt-current" className="type-label text-muted-foreground">
              {`SLQ · current rules (since ${current.since}) · ${trades(current.figures.trades)}`}
            </h2>
            <SignedRText value={current.figures.netR} bySign className="type-kpi-hero" muted={isSmallSample(current.figures.trades)} />
            <p className="type-label text-muted-foreground">Net R after costs, backtest only. Discretionary trades are counted apart.</p>
          </div>
          <Link href={"/lab/backtest/compare" as Route} className={buttonVariants({ variant: "secondary" })}>
            Compare with live
          </Link>
        </div>
        <FigureRow f={current.figures} />
      </section>

      <div className="grid gap-6 min-[2200px]:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
      <section aria-labelledby="bt-sessions" className="card-surface flex flex-col gap-3 p-5">
        <div className="flex items-center justify-between gap-4">
          <h2 id="bt-sessions" className="type-card-title">
            Your sessions
          </h2>
          <Button disabled title="Built in 6B">
            New session
          </Button>
        </div>
        <Table className="text-[13px]">
          <TableHeader>
            <TableRow>
              {["Session", "Model", "Studied on", "Market range", "Trades", "Net R", "W / BE / L", "Discipline", "Sample goal"].map((h, i) => (
                <TableHead key={h} className={cn("type-micro text-muted-foreground", i >= 4 && "text-right")}>
                  {h}
                </TableHead>
              ))}
            </TableRow>
          </TableHeader>
          <TableBody>
            {sessions.map((s) => {
              const small = isSmallSample(s.figures.trades);
              const done = Math.min(1, s.figures.trades / s.goal);
              return (
                <TableRow key={s.id} className="h-10">
                  <TableCell className="font-medium">
                    {s.id === "mar" ? (
                      <Link href={"/lab/backtest/session" as Route} className="rounded-sm underline decoration-muted-foreground/60 underline-offset-4 outline-none hover:decoration-foreground focus-visible:ring-2 focus-visible:ring-ring">
                        {s.name}
                      </Link>
                    ) : (
                      s.name
                    )}
                  </TableCell>
                  <TableCell>{s.model}</TableCell>
                  <TableCell className="text-muted-foreground">{s.studiedOn}</TableCell>
                  <TableCell className="text-muted-foreground">{s.range}</TableCell>
                  <TableCell className="text-right tabular-nums">
                    {s.trades}
                    {s.discretionary || s.toGrade ? <span className="type-label font-normal text-muted-foreground">{` (${s.trades - s.discretionary - s.toGrade} rule-following)`}</span> : null}
                  </TableCell>
                  <TableCell className="text-right">
                    <SignedRText value={s.figures.netR} bySign muted={small} />
                  </TableCell>
                  <TableCell className={cn("text-right tabular-nums", small && "text-muted-foreground")}>{`${s.figures.wins} / ${s.figures.breakevens} / ${s.figures.losses}`}</TableCell>
                  <TableCell className={cn("text-right tabular-nums", small && "text-muted-foreground")}>{discipline(s.figures.discipline)}</TableCell>
                  <TableCell className="text-right">
                    <span className="flex items-center justify-end gap-2 tabular-nums">
                      <span className="h-1.5 w-16 overflow-hidden rounded-full bg-raised" aria-hidden>
                        <span className="block h-full rounded-full bg-moonlight" style={{ width: `${done * 100}%` }} />
                      </span>
                      {`${s.figures.trades} of ${s.goal}`}
                    </span>
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
        <p className="type-label text-muted-foreground">Figures count rule-following graded trades. The sample goal counts the same trades.</p>
        <p className="type-label border-t border-border pt-3 text-muted-foreground">
          <span className="font-medium text-foreground">
            Apart from every rule set:
          </span>{" "}
          {trades(discretionary.trades)} discretionary (<SignedRText value={discretionary.netR} bySign muted={isSmallSample(discretionary.trades)} />) · {trades(notGraded)} not graded yet
        </p>
      </section>

      <section aria-labelledby="bt-cohorts" className="card-surface flex flex-col gap-3 p-5">
        <h2 id="bt-cohorts" className="type-card-title">
          Earlier SLQ rule sets
        </h2>
        <p className="type-label text-muted-foreground">Trades graded on the same rules sit together. Rewording a rule keeps its set; adding, archiving or moving a scored rule starts a new one. The current set is above.</p>
        <div className="grid gap-4 lg:grid-cols-2 min-[2200px]:grid-cols-1">
          {earlier.map((c) => (
            <article key={c.key} className="flex flex-col gap-4 rounded-md bg-raised p-4" aria-labelledby={`cohort-${c.hash}`}>
              <h3 id={`cohort-${c.hash}`} className="type-body font-medium">
                {c.label}
              </h3>
              <p className="type-label text-muted-foreground">{c.note}</p>
              <dl className="grid grid-cols-3 gap-x-6 gap-y-3">
                <Fig label="Net R">
                  <SignedRText value={c.figures.netR} bySign muted={isSmallSample(c.figures.trades)} />
                </Fig>
                <Fig label="Expectancy">
                  <SignedRText value={c.figures.expectancyR} bySign muted={isSmallSample(c.figures.trades)} />
                </Fig>
                <Fig label="Deepest fall">
                  <SignedRText value={c.figures.maxDrawdownR} muted={isSmallSample(c.figures.trades)} />
                </Fig>
              </dl>
              <Link href={"/lab/backtest/compare?bt=earlier" as Route} className="type-label self-start rounded-sm text-foreground underline underline-offset-4 outline-none focus-visible:ring-2 focus-visible:ring-ring">
                Compare this set with live
              </Link>
            </article>
          ))}
        </div>
      </section>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- /backtest/[session]

const KIND_TEXT = {
  risk: "sized on the account's balance",
  notional: "sized on a notional 10,000 (no balance)",
  fixed: "1.00 lot (no risk % set)",
  minimum: "0.01 lot, the smallest size",
} as const;

const PROBLEM_TEXT = {
  times: "The close is before the open, or a time doesn't read as day and time.",
  prices: "Type the entry and exit prices.",
  stop: "The stop must sit on the loss side of entry.",
  "pip-value": "This instrument has no pip value in the account's currency.",
  cost: "The session's cost per lot can't be below 0.",
} as const;

const num = (s: string): number | null => (s.trim() === "" ? null : Number(s));
/** EUR/USD prices to five decimals, as a platform shows them. */
const price = (v: number | null | undefined) => (v === null || v === undefined ? "" : v.toFixed(5));

/** The instrument and settings come from the caller (the lab passes its fixtures; 6B, the user's own). */
export function EntryRow({ start, session, balance, riskCapPct, instrument, settings }: { start: QuickEntryRow; session: { riskPct: number; commissionPerLot: number }; balance: number; riskCapPct: number; instrument: Instrument; settings: TradingSettings }) {
  const [row, setRow] = useState({
    open: start.openTime,
    close: start.closeTime,
    direction: start.direction,
    entry: price(start.entry),
    stop: price(start.stop),
    target: price(start.target),
    exit: price(start.exit),
  });
  const [status, setStatus] = useState<string | null>(null);
  const id = useId();
  const input: QuickEntryRow = { openTime: row.open, closeTime: row.close, direction: row.direction, entry: num(row.entry), stop: num(row.stop), target: num(row.target), exit: num(row.exit) };
  const q = quickEntryForm(input, session, { instrument, accountCurrency: "USD", balance });
  const d = q.form ? deriveEntry(q.form, { accountCurrency: "USD", settings }) : null;
  const overCap = q.sizing ? q.sizing.riskPct > riskCapPct : false;
  const field = (key: "entry" | "stop" | "target" | "exit", label: string) => (
    <label className="flex flex-col gap-1">
      <span className="type-label text-muted-foreground">{label}</span>
      <Input inputMode="decimal" value={row[key]} onChange={(e) => setRow({ ...row, [key]: e.target.value })} onBlur={() => { const v = num(row[key]); if (v !== null && Number.isFinite(v)) setRow((r) => ({ ...r, [key]: price(v) })); }} className="h-9 w-28 font-mono" aria-invalid={q.problem === (key === "stop" ? "stop" : "prices") && key !== "target" ? true : undefined} />
    </label>
  );
  return (
    <section aria-labelledby={`${id}-title`} className="card-surface flex flex-col gap-4 p-5">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id={`${id}-title`} className="type-card-title">
          Next trade · EUR/USD
        </h2>
        <p className="type-label text-muted-foreground">
          <kbd className="font-mono">Enter</kbd> saves and opens grading · <kbd className="font-mono">Esc</kbd> skips grading
        </p>
      </div>
      <form
        className="flex flex-wrap items-end gap-3"
        onSubmit={(e) => {
          e.preventDefault();
          setStatus(q.problem ? PROBLEM_TEXT[q.problem] : "Lab: nothing is saved. In 6B, Enter saves the trade and opens the grading panel here.");
        }}
      >
        <label className="flex flex-col gap-1">
          <span className="type-label text-muted-foreground">Open (market time)</span>
          <Input type="datetime-local" value={row.open} onChange={(e) => setRow({ ...row, open: e.target.value })} className="h-9 w-52" aria-invalid={q.problem === "times" ? true : undefined} />
        </label>
        <label className="flex flex-col gap-1">
          <span className="type-label text-muted-foreground">Close</span>
          <Input type="datetime-local" value={row.close} onChange={(e) => setRow({ ...row, close: e.target.value })} className="h-9 w-52" aria-invalid={q.problem === "times" ? true : undefined} />
        </label>
        <fieldset className="flex flex-col gap-1">
          <legend className="type-label mb-1 text-muted-foreground">Side</legend>
          <div className="flex gap-1">
            {(["long", "short"] as const).map((dir) => (
              <Button
                key={dir}
                type="button"
                variant="secondary"
                size="sm"
                aria-pressed={row.direction === dir}
                onClick={() => setRow({ ...row, direction: dir })}
                className={cn(row.direction === dir ? "bg-raised font-medium text-foreground ring-1 ring-control-border" : "text-muted-foreground")}
              >
                {dir === "long" ? "Long" : "Short"}
              </Button>
            ))}
          </div>
        </fieldset>
        {field("entry", "Entry")}
        {field("stop", "Stop")}
        {field("target", "Target")}
        {field("exit", "Exit")}
        <Button type="submit">Save</Button>
      </form>

      <div className="flex flex-wrap items-start gap-x-10 gap-y-3 rounded-md bg-raised px-4 py-3">
        {q.problem || !q.sizing || !d ? (
          <p className="type-label text-ochre" role="status">
            {PROBLEM_TEXT[q.problem ?? "prices"]}
          </p>
        ) : (
          <>
            <Fig label="R after costs">
              {d.r ? <RValue value={d.r} /> : "—"}
            </Fig>
            <Fig label="Lots">
              <span className="font-mono">{q.sizing.lots.toFixed(2)}</span>
              <span className="type-label block font-normal text-muted-foreground">{KIND_TEXT[q.sizing.kind]}</span>
            </Fig>
            <Fig label="Risk">
              {`${q.sizing.riskPct.toFixed(2)}%`}
              <span className="type-label block font-normal text-muted-foreground">of ${q.sizing.balanceUsed.toLocaleString("en-GB")}</span>
            </Fig>
            <Fig label="Commission">{`$${q.sizing.commission.toFixed(2)}`}</Fig>
            <Fig label="Session · window">{`${d.session ? d.session.replace(/^\w/, (c) => c.toUpperCase()) : "Outside every session"} · ${d.window ?? "no window"}`}</Fig>
            {q.sizing.aboveSessionRisk || overCap ? (
              <p className="type-label basis-full text-ochre" role="status">
                {q.sizing.aboveSessionRisk
                  ? `Even 0.01 lot risks ${q.sizing.riskPct.toFixed(2)}%, above the session's ${session.riskPct}%.`
                  : `This size risks ${q.sizing.riskPct.toFixed(2)}%, above your ${riskCapPct}% cap.`}{" "}
                It saves, and its grade will read Rule break.
              </p>
            ) : null}
          </>
        )}
      </div>
      {status ? (
        <p className="type-label text-muted-foreground" role="status">
          {status}
        </p>
      ) : null}
    </section>
  );
}

const DAY = new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "Europe/London" });
const TIME = new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/London" });

function gradeText(t: BtTrade): { text: string; tone?: string } {
  const s = t.snapshot;
  if (!s) return { text: "To grade", tone: "text-ochre" };
  if (s.discretionary) return { text: "Discretionary" };
  const score = `${s.score.passed} of ${s.score.total} sections`;
  return s.verdict === "rule-break" ? { text: `${score} · Rule break`, tone: "text-crimson" } : { text: score };
}

export function SessionTrades({ trades: list }: { trades: readonly BtTrade[] }) {
  return (
    <section aria-labelledby="session-trades" className="card-surface flex flex-col gap-3 p-5">
      <h2 id="session-trades" className="type-card-title">
        Trades in this session
      </h2>
      <Table className="text-[13px]">
        <TableHeader>
          <TableRow>
            {["#", "Market date", "Open", "Side", "Net R", "Grade"].map((h, i) => (
              <TableHead key={h} className={cn("type-micro text-muted-foreground", i === 4 && "text-right")}>
                {h}
              </TableHead>
            ))}
          </TableRow>
        </TableHeader>
        <TableBody>
          {[...list].reverse().map((t) => {
            const g = gradeText(t);
            return (
              <TableRow key={t.id} className="h-10">
                <TableCell className="tabular-nums text-muted-foreground">{t.n}</TableCell>
                <TableCell>{DAY.format(new Date(t.openedAt))}</TableCell>
                <TableCell className="tabular-nums">{TIME.format(new Date(t.openedAt))}</TableCell>
                <TableCell>{t.direction === "long" ? "Long" : "Short"}</TableCell>
                <TableCell className="text-right">
                  <RValue value={t.r} />
                </TableCell>
                <TableCell className={g.tone}>{g.text}</TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
    </section>
  );
}

export function RunningStrip({ session, description }: { session: BtSessionRow; description: string }) {
  const f = session.figures;
  const small = isSmallSample(f.trades);
  return (
    <section aria-label="This session so far" className="card-surface flex flex-col gap-3 p-5">
      <div className="flex flex-wrap items-start gap-x-10 gap-y-3">
      <div className="flex flex-col gap-1">
        <span className="type-label text-muted-foreground">Net R after costs</span>
        <SignedRText value={f.netR} bySign muted={small} className="type-kpi" />
      </div>
      <Fig label="Trades">{session.trades}</Fig>
      <Fig label="W / BE / L" muted={small}>
        {`${f.wins} / ${f.breakevens} / ${f.losses}`}
      </Fig>
      <Fig label="Discipline" muted={small}>
        {discipline(f.discipline)}
      </Fig>
      <Fig label="Sample goal">{`${f.trades} of ${session.goal}`}</Fig>
      </div>
      <p className="type-label text-muted-foreground">{`${description} Figures count the ${f.trades} rule-following graded trades; ${session.discretionary} discretionary and ${session.toGrade} to grade are apart.`}</p>
    </section>
  );
}

// ---------------------------------------------------------------- /backtest/compare

function useUrlParam() {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [pending, start] = useTransition();
  const set = (key: string, value: string | null) => {
    const p = new URLSearchParams(params);
    if (value === null) p.delete(key);
    else p.set(key, value);
    const q = p.toString();
    start(() => router.replace(`${pathname}${q ? `?${q}` : ""}` as Route, { scroll: false }));
  };
  return { set, pending };
}

function CompareControls({ view }: { view: CompareView }) {
  const { set, pending } = useUrlParam();
  const [friction, setFriction] = useState(view.frictionR ? String(view.frictionR) : "0");
  const liveItems = [
    { value: "same", label: "Live trades on the same rules" },
    { value: "all", label: "All live trades on SLQ" },
  ];
  const btValue = view.cohortOptions.find((o) => view.backtestLabel.endsWith(o.label.replace(" · current", "")))?.value ?? "current";
  const liveValue = view.liveLabel.startsWith("Live · all") ? "all" : "same";
  const frictionNum = friction.trim() === "" ? 0 : Number(friction);
  const frictionBad = !Number.isFinite(frictionNum) || frictionNum < 0 || frictionNum > 1;
  const commit = () => {
    if (frictionBad) return;
    set("friction", frictionNum > 0 ? String(frictionNum) : null);
  };
  return (
    <section aria-label="Sides" className={cn("card-surface flex flex-wrap items-end gap-4 p-5 transition-opacity", pending && "opacity-60")} aria-busy={pending || undefined}>
      <div className="flex flex-col gap-1">
        <span className="type-label text-muted-foreground">Model</span>
        <span className="type-body inline-flex h-9 items-center font-medium">SLQ</span>
      </div>
      <div className="flex flex-col gap-1">
        <span className="type-label text-muted-foreground" id="bt-side">
          Backtest side
        </span>
        <Select items={view.cohortOptions} value={btValue} onValueChange={(v) => v && set("bt", v === "current" ? null : v)}>
          <SelectTrigger aria-label="Backtest side" className="h-9 w-96">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {view.cohortOptions.map((o) => (
              <SelectItem key={o.value} value={o.value}>
                {o.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <div className="flex flex-col gap-1">
        <span className="type-label text-muted-foreground" id="live-side">
          Live side
        </span>
        <Select items={liveItems} value={liveValue} onValueChange={(v) => v && set("live", v === "same" ? null : v)}>
          <SelectTrigger aria-label="Live side" className="h-9 w-64">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {liveItems.map((o) => (
              <SelectItem key={o.value} value={o.value}>
                {o.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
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
            onChange={(e) => setFriction(e.target.value)}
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
      </div>
      <p id="bt-friction-help" className={cn("type-label max-w-96 pb-2", frictionBad ? "text-ochre" : "text-muted-foreground")} role={frictionBad ? "status" : undefined}>
        {frictionBad ? "Friction is between 0 and 1R per trade." : "Slippage and fills a replay can't show, taken off each backtest trade here only."}
      </p>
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
    { label: "Net R", l: <SignedRText value={live.netR} bySign muted={sl} />, b: <SignedRText value={backtest.netR} bySign muted={sb} />, d: delta(live.netR, backtest.netR, formatR) },
    { label: "Expectancy", l: <SignedRText value={live.expectancyR} bySign muted={sl} />, b: <SignedRText value={backtest.expectancyR} bySign muted={sb} />, d: delta(live.expectancyR, backtest.expectancyR, formatR) },
    { label: "Win %", l: pct(live.winRatePct), b: pct(backtest.winRatePct), d: delta(live.winRatePct, backtest.winRatePct, signedPts) },
    { label: "Profit factor", l: ratio(live.profitFactor), b: ratio(backtest.profitFactor), d: delta(live.profitFactor, backtest.profitFactor, signedRatio) },
    { label: "Average win", l: <SignedRText value={live.avgWinR} muted={sl} />, b: <SignedRText value={backtest.avgWinR} muted={sb} />, d: delta(live.avgWinR, backtest.avgWinR, formatR) },
    { label: "Average loss", l: <SignedRText value={live.avgLossR} muted={sl} />, b: <SignedRText value={backtest.avgLossR} muted={sb} />, d: delta(live.avgLossR, backtest.avgLossR, formatR) },
    { label: "Deepest fall (by trade number)", l: <SignedRText value={live.maxDrawdownR} muted={sl} />, b: <SignedRText value={backtest.maxDrawdownR} muted={sb} />, d: delta(live.maxDrawdownR, backtest.maxDrawdownR, formatR) },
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
  const btColor = equity ? colors.cumulative : "var(--color-bronze)";
  const liveColor = equity ? colors.info : colors.loss;
  const ticks = data.map((d) => d.n).filter((n) => n === 0 || n % 2 === 1 || n === data.length - 1);
  const anim = { isAnimationActive: !reducedMotion, animationDuration: chartTheme.drawInMs, animationEasing: "ease-out" as const };
  return (
    <section aria-labelledby={titleId} className="card-surface flex flex-col gap-3 p-5">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id={titleId} className="type-card-title">
          {title}
        </h2>
        {equity ? null : (
          <p className="type-label tabular-nums text-muted-foreground">{`Deepest: live ${formatR(view.liveCurve.maxDrawdownR)} · backtest ${formatR(view.backtestCurve.maxDrawdownR)}`}</p>
        )}
      </div>
      <div
        className="h-[260px]"
        role="img"
        aria-label={`${title}: live ${equity ? "ends at" : "deepest"} ${formatR(equity ? view.liveCurve.totalR : view.liveCurve.maxDrawdownR)}, backtest ${formatR(equity ? view.backtestCurve.totalR : view.backtestCurve.maxDrawdownR)}`}
      >
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={data} margin={{ ...chartTheme.margin, right: 16 }}>
            <defs>
              <linearGradient id={`${gid}-bt`} x1="0" y1={equity ? "0" : "1"} x2="0" y2={equity ? "1" : "0"}>
                <stop offset="0%" stopColor={btColor} stopOpacity={chartTheme.area.topOpacity} />
                <stop offset="100%" stopColor={btColor} stopOpacity={chartTheme.area.bottomOpacity} />
              </linearGradient>
              <linearGradient id={`${gid}-live`} x1="0" y1="1" x2="0" y2="0">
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
            {showRaw ? <Line type="linear" dataKey="raw" stroke={colors.cumulative} strokeOpacity={0.5} strokeWidth={1.5} strokeDasharray="4 4" dot={false} connectNulls={false} {...anim} /> : null}
            {equity ? (
              <>
                <Area type="linear" dataKey="backtest" baseValue={0} stroke={btColor} strokeWidth={chartTheme.line.strokeWidth} fill={`url(#${gid}-bt)`} dot={false} connectNulls={false} {...anim} />
                <Line type="linear" dataKey="live" stroke={liveColor} strokeWidth={chartTheme.line.strokeWidth} dot={false} connectNulls={false} {...anim} />
              </>
            ) : (
              <>
                <Area type="stepAfter" dataKey="backtest" baseValue={0} stroke={btColor} strokeWidth={chartTheme.line.strokeWidth} fill={`url(#${gid}-bt)`} dot={false} connectNulls={false} {...anim} />
                <Area type="stepAfter" dataKey="live" baseValue={0} stroke={liveColor} strokeWidth={chartTheme.line.strokeWidth} fill={`url(#${gid}-live)`} dot={false} connectNulls={false} {...anim} />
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
      <TableCell className={cn("text-right tabular-nums", wide && "text-ochre")}>{r.deltaPts === null ? "—" : signedPts(r.deltaPts)}</TableCell>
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
        <SignedRText value={gap} bySign muted={small} className="type-kpi-hero" />
        <p className="type-label tabular-nums text-muted-foreground">{`${trades(live.trades)} live · ${trades(backtest.trades)} backtest`}</p>
      </div>
      <dl className="flex flex-wrap gap-x-10 gap-y-3">
        <Fig label="Net R, live − backtest">{delta(live.netR, backtest.netR, formatR)}</Fig>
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
      <CompareControls view={view} />
      <GapHero view={view} />
      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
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
