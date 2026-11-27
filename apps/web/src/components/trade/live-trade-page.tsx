"use client";

import type { Route } from "next";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { useMemo, useState } from "react";
import { RunningPnlChart, RunningPnlSparkline } from "@/components/charts/running-pnl-chart";
import { NoStopFlag } from "@/components/flags";
import { ResultBadge } from "@/components/result-badge";
import { AppShell } from "@/components/shell/app-shell";
import { Button, buttonVariants } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { CURRENCY_SYMBOL } from "@/lib/accounts/model";
import { formatR, roundTo } from "@/lib/format";
import type { SaveExcursionResult } from "@/lib/trades/actions";
import type { LiveTrade } from "@/lib/trades/trade-page";
import { cn } from "@/lib/utils";
import { formatMoney, MASK, MONEY_HIDDEN, unitFor, useLots, useViewMode, type Unit, type ViewMode } from "@/lib/view-mode";
import { ExcursionField, type Excursion } from "./excursion-field";
import { formatPips, formatPrice } from "./price-format";
import { LevelField, Mono, Row } from "./stat-rows";

const TONE = { win: "text-laurel", loss: "text-terracotta", breakeven: "text-muted-foreground" } as const;
const signTone = (v: number) => (v > 0 ? "text-laurel" : v < 0 ? "text-terracotta" : "");

/** Money in the account's currency, the shape `unitFor` gives for $. */
function moneyUnit(symbol: string): Unit {
  const base = unitFor("currency");
  return { ...base, name: symbol, netName: `net ${symbol}`, full: (v) => formatMoney(v, symbol), tick: (v) => formatMoney(v, symbol, { digits: 0 }) };
}

/** Why a trade has no R, for the No stop flag and the hero. */
const NO_R: Record<Exclude<LiveTrade["rStatus"], "ok">, string> = {
  "no-stop": "No stop, so no R. Shown in money after costs.",
  "invalid-stop": "The stop isn't on the loss side of the entry, so no R. Shown in money after costs.",
  "no-pip-value": "This pair's pip value is in another currency than the account's, so no R yet. Shown in money after costs.",
  missed: "A missed trade was never taken.",
};

/**
 * The real trade page (Phase 4B-iii-b, design-direction §2.4), built from the lab's parts: Stats and
 * Executions on the left, Running P&L on the right. Grading (Strategy, 4C), Attachments and Notes
 * (4E) and the price chart (Phase 5 or V2) come with their data and aren't shown before then.
 */
type SaveAction = (id: string, rev: number, value: Excursion | null) => Promise<SaveExcursionResult>;

export function LiveTradePage({ trade, saveExcursion }: { trade: LiveTrade; saveExcursion: SaveAction }) {
  return (
    <AppShell active="trades" variant="app" collapsed>
      <LiveTradeBody trade={trade} saveExcursion={saveExcursion} />
    </AppShell>
  );
}

/** What streams in behind the trade page's frame. */
export function LiveTradeSkeleton() {
  return (
    <div aria-busy className="flex flex-col gap-5">
      <span className="sr-only">Loading the trade</span>
      <div aria-hidden className="h-8 w-64 rounded-md bg-raised" />
      <div aria-hidden className="grid items-start gap-6 xl:grid-cols-[minmax(360px,420px)_minmax(0,1fr)]">
        <div className="card-surface h-[520px]" />
        <div className="card-surface h-[440px]" />
      </div>
    </div>
  );
}

export function LiveTradeBody({ trade, saveExcursion }: { trade: LiveTrade; saveExcursion: SaveAction }) {
  const router = useRouter();
  const mode = useViewMode((s) => s.mode);
  const lots = useLots();
  const [rev, setRev] = useState(trade.rev);
  const symbol = CURRENCY_SYMBOL[trade.currency];
  const money = (v: number, options?: { signed?: boolean }) => (mode === "privacy" ? MASK : formatMoney(v, symbol, options));
  const missed = trade.tradeType === "missed";
  const hasR = trade.rStatus === "ok" && trade.r !== null;
  const result = hasR ? (Math.abs(trade.r!) <= trade.breakevenR ? "breakeven" : trade.r! > 0 ? "win" : "loss") : null;
  const lotsText = trade.lots === null ? "—" : lots(trade.lots);

  // The hero in the view mode: R needs a stop; % is net ÷ the account's base balance; pips are gross.
  const hero = (() => {
    if (missed || trade.net === null) return null;
    if (mode === "pips") return trade.pips === null ? null : { text: formatPips(trade.pips), tone: signTone(roundTo(trade.pips, 1)), label: "Gross pips" };
    if (mode === "currency") return { text: formatMoney(trade.net, symbol), tone: result ? TONE[result] : signTone(trade.net), label: "Net result" };
    if (mode === "percent") return { text: unitFor("percent").full((trade.net / trade.baseBalance) * 100), tone: result ? TONE[result] : signTone(trade.net), label: "Net result · % of starting balance" };
    return hasR ? { text: formatR(trade.r!), tone: TONE[result!], label: "Net result" } : null;
  })();

  const entries = trade.fills.filter((f) => f.opening).map((f) => f.price);
  const exits = trade.fills.filter((f) => !f.opening).map((f) => f.price);
  const save = async (value: Excursion | null) => {
    const res = await saveExcursion(trade.id, rev, value);
    if (!res.ok) return res;
    setRev(res.rev);
    // Everything else on the page reads the stored trade again.
    router.refresh();
    return { ok: true as const };
  };

  const flag = trade.rStatus === "no-stop" || trade.rStatus === "invalid-stop" ? (
    <NoStopFlag reason={trade.rStatus === "no-stop" ? "no-stop" : trade.stop !== null && Math.abs(trade.stop - trade.entry) < 1e-9 ? "stop-equals-entry" : "stop-on-profit-side"} className="self-start" />
  ) : undefined;

  return (
      <div className="flex flex-col gap-5">
        <Header trade={trade} />
        <div className="grid items-start gap-6 xl:grid-cols-[minmax(360px,420px)_minmax(0,1fr)]">
          <Tabs defaultValue="stats" className="gap-4">
            <TabsList>
              <TabsTrigger value="stats">Stats</TabsTrigger>
              <TabsTrigger value="executions">Executions</TabsTrigger>
            </TabsList>
            <TabsContent value="stats">
              <div className="flex flex-col gap-5">
                <section aria-labelledby="trade-net" className="card-surface flex flex-col gap-1 p-5">
                  <h2 id="trade-net" className="type-label text-muted-foreground">
                    {hero?.label ?? (missed ? "Missed trade" : "Net result")}
                  </h2>
                  {hero ? (
                    <div className="flex flex-wrap items-center gap-3">
                      <p className={cn("type-kpi-hero tabular-nums", hero.tone)}>{hero.text}</p>
                      {result === "breakeven" && (mode === "r" || mode === "privacy") ? <ResultBadge r={trade.r!} breakevenR={trade.breakevenR} showR={false} fullLabel /> : null}
                    </div>
                  ) : missed ? (
                    <p className="type-body text-muted-foreground">{NO_R.missed} Planned entry {formatPrice(trade.entry)}.</p>
                  ) : (
                    <div className="flex flex-col items-start gap-1.5">
                      <p className="type-kpi-hero tabular-nums">{trade.net === null ? "—" : money(trade.net)}</p>
                      {flag}
                      <p className="type-label text-muted-foreground">
                        {trade.rStatus === "invalid-stop" && trade.stop !== null && Math.abs(trade.stop - trade.entry) < 1e-9
                          ? "The stop equals the entry, so no R. Shown in money after costs."
                          : NO_R[trade.rStatus as Exclude<LiveTrade["rStatus"], "ok">]}
                      </p>
                    </div>
                  )}
                </section>

                <section aria-labelledby="trade-figures" className="card-surface flex flex-col gap-4 p-5">
                  <h2 id="trade-figures" className="sr-only">
                    Trade figures
                  </h2>
                  <dl className="flex flex-col">
                    <Row label="Side">
                      <span className="font-semibold uppercase">{trade.direction}</span>
                    </Row>
                    <Row label="Account">{trade.accountName}</Row>
                    <Row label="Model">
                      {trade.modelName ?? <span className="text-muted-foreground">{trade.source === "ctrader" ? "Not set yet (chosen when graded)" : "No model"}</span>}
                      {trade.discretionary ? <span className="type-label ml-1.5 text-muted-foreground">· Discretionary</span> : null}
                    </Row>
                    {missed ? null : (
                      <>
                        <Row label="Lots traded">
                          <Mono>{lotsText}</Mono>
                        </Row>
                        <Row label="Gross pips">{trade.pips === null ? "—" : <span className={signTone(roundTo(trade.pips, 1))}><Mono>{formatPips(trade.pips)}</Mono></span>}</Row>
                        <Row label="Pip value">{trade.pipValuePerLot === null || trade.lots === null ? <span className="text-muted-foreground">Not known</span> : money(trade.lots * trade.pipValuePerLot, { signed: false })}</Row>
                        <Row label="Commissions">{money(trade.commission, { signed: false })}</Row>
                        <Row label="Total swap">{money(trade.swap, { signed: false })}</Row>
                        <Row label="Gross P&L">{trade.gross === null ? "—" : <span className={mode === "privacy" ? undefined : signTone(trade.gross)}>{money(trade.gross)}</span>}</Row>
                        <ExcursionRowLive key={trade.id} trade={trade} entries={entries} exits={exits} onSave={save} />
                        <Row label="Running P&L">
                          {trade.running ? (
                            <RunningPnlSparkline points={trade.running.map((p) => ({ time: p.time, label: p.label, value: p.money }))} />
                          ) : (
                            <span className="type-label text-muted-foreground">Needs every close of the position</span>
                          )}
                        </Row>
                      </>
                    )}
                  </dl>
                </section>

                <section aria-labelledby="trade-levels" className="card-surface flex flex-col gap-4 p-5">
                  <h2 id="trade-levels" className="type-card-title">
                    Stop, target and R
                  </h2>
                  <LevelField label="Profit target" price={trade.target} lots={lotsText} />
                  <LevelField label="Stop loss" price={trade.stop} lots={lotsText} flag={hasR || missed ? undefined : flag} />
                  <dl className="flex flex-col">
                    <Row label="Trade risk">{trade.risk === null ? <span className="text-muted-foreground">No R</span> : money(-trade.risk)}</Row>
                    <Row label="Planned R">{trade.plannedR === null ? <span className="text-muted-foreground">{hasR || missed ? "No target" : "No usable stop"}</span> : formatR(trade.plannedR)}</Row>
                    <Row label="Realized R (net)">{hasR ? <span className={cn("font-medium", TONE[result!])}>{formatR(trade.r!)}</span> : <span className="text-muted-foreground">No R</span>}</Row>
                    <Row label={missed ? "Planned entry" : "Average entry"}>
                      <Mono>{formatPrice(trade.entry)}</Mono>
                    </Row>
                    {trade.exit !== null ? (
                      <Row label="Average exit">
                        <Mono>{formatPrice(trade.exit)}</Mono>
                      </Row>
                    ) : null}
                    <Row label="Entry time">{trade.openTime}</Row>
                    {trade.closeTime ? <Row label="Exit time">{trade.closeTime}</Row> : null}
                    <Row label="Window · session">
                      {[trade.window, trade.session].filter(Boolean).join(" · ") || <span className="text-muted-foreground">Outside your windows</span>}
                    </Row>
                  </dl>
                </section>
              </div>
            </TabsContent>
            <TabsContent value="executions">
              <Executions trade={trade} money={money} />
            </TabsContent>
          </Tabs>
          <section aria-label="Running P&L" className="card-surface p-5 xl:sticky xl:top-4">
            <RunningPane trade={trade} mode={mode} symbol={symbol} />
          </section>
        </div>
      </div>
  );
}

function ExcursionRowLive({ trade, entries, exits, onSave }: { trade: LiveTrade; entries: number[]; exits: number[]; onSave: (v: Excursion | null) => Promise<{ ok: true } | { ok: false; message: string }> }) {
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState<Excursion | null>(trade.mae !== null && trade.mfe !== null ? { mae: trade.mae, mfe: trade.mfe } : null);
  return (
    <Row label="MAE / MFE" alignStart={editing}>
      <ExcursionField
        direction={trade.direction}
        entries={entries}
        exits={exits}
        stop={trade.stop}
        value={value}
        onEditingChange={setEditing}
        onSave={async (next) => {
          const res = await onSave(next);
          if (res.ok) setValue(next);
          return res;
        }}
      />
    </Row>
  );
}

function Header({ trade }: { trade: LiveTrade }) {
  const nav = (id: string | null, label: string, Icon: typeof ChevronLeft) =>
    id ? (
      <Link href={`/trades/${id}` as Route} className={buttonVariants({ variant: "secondary", size: "icon-sm" })} aria-label={label}>
        <Icon aria-hidden strokeWidth={1.5} />
      </Link>
    ) : (
      <Button variant="secondary" size="icon-sm" aria-label={`No ${label.toLowerCase()}`} disabled>
        <Icon aria-hidden strokeWidth={1.5} />
      </Button>
    );
  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <nav aria-label="Trade navigation" className="flex gap-1">
          {nav(trade.prevId, "Previous trade", ChevronLeft)}
          {nav(trade.nextId, "Next trade", ChevronRight)}
        </nav>
        <h1 className="type-section-title">{trade.symbol}</h1>
        <p className="type-label text-muted-foreground">
          {trade.dateLabel} · {trade.timeZone}
          {trade.tradeType === "missed" ? " · Missed" : ""}
        </p>
      </div>
      <Link href={"/trades" as Route} className={buttonVariants({ variant: "ghost" })}>
        All trades
      </Link>
    </div>
  );
}

function Executions({ trade, money }: { trade: LiveTrade; money: (v: number, o?: { signed?: boolean }) => string }) {
  const lots = useLots();
  if (!trade.fills.length) return <p className="card-surface type-body p-5 text-muted-foreground">A missed trade has no fills.</p>;
  return (
    <section aria-labelledby="trade-fills" className="card-surface flex flex-col gap-3 p-5">
      <h2 id="trade-fills" className="type-card-title">
        Executions
      </h2>
      <div className="overflow-x-auto">
        <Table className="text-[13px]">
          <caption className="sr-only">The trade&apos;s fills, in {trade.timeZone}</caption>
          <TableHeader>
            <TableRow>
              <TableHead className="type-micro text-muted-foreground">Date and time</TableHead>
              <TableHead className="type-micro text-muted-foreground">Side</TableHead>
              <TableHead className="type-micro text-right text-muted-foreground">Price</TableHead>
              <TableHead className="type-micro text-right text-muted-foreground">Lots</TableHead>
              <TableHead className="type-micro text-right text-muted-foreground">Commission</TableHead>
              <TableHead className="type-micro text-right text-muted-foreground">Swap</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {trade.fills.map((f, i) => (
              <TableRow key={i} className="h-10">
                <TableCell className="tabular-nums">{f.when}</TableCell>
                <TableCell>{f.side === "buy" ? "Buy" : "Sell"}</TableCell>
                <TableCell className="text-right">
                  <Mono>{formatPrice(f.price)}</Mono>
                </TableCell>
                <TableCell className="text-right">
                  <Mono>{lots(f.lots)}</Mono>
                </TableCell>
                <TableCell className="text-right tabular-nums">{money(f.commission, { signed: false })}</TableCell>
                <TableCell className="text-right tabular-nums">{money(f.swap, { signed: false })}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </section>
  );
}

function RunningPane({ trade, mode, symbol }: { trade: LiveTrade; mode: ViewMode; symbol: string }) {
  const risk = trade.rStatus === "ok" ? trade.risk : null;
  // R needs a stop and % a balance; without them the curve is shown in money and says so.
  const shown: ViewMode = (mode === "r" || mode === "privacy") && risk === null ? "currency" : mode;
  const unit = useMemo(() => (shown === "currency" ? (mode === "privacy" ? MONEY_HIDDEN : moneyUnit(symbol)) : unitFor(shown)), [shown, mode, symbol]);
  if (!trade.running) {
    return (
      <div className="flex flex-col gap-2">
        <h2 className="type-card-title">Running P&L</h2>
        <p className="type-body text-muted-foreground">
          {trade.tradeType === "missed" ? "A missed trade was never taken." : "This position's closes don't add up to its lots yet, so the fills can't be valued. A later import adds the rest."}
        </p>
      </div>
    );
  }
  const points = trade.running.map((p) => ({
    time: p.time,
    label: p.label,
    value: shown === "pips" ? p.pips : shown === "percent" ? (p.money / trade.baseBalance) * 100 : (shown === "r" || shown === "privacy") && risk ? p.money / risk : p.money,
  }));
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="type-card-title">
          Running P&L <span className="type-label text-muted-foreground">({unit.netName === "gross pips" ? "gross pips" : unit.name})</span>
        </h2>
        <p className="type-label text-muted-foreground">
          Entry {unit.full(points[0]!.value)} · close {unit.full(points.at(-1)!.value)}
        </p>
      </div>
      {shown !== mode ? <p className="type-label text-muted-foreground">Shown in money: no R without a stop.</p> : null}
      <RunningPnlChart points={points} unit={unit} className="h-[360px]" />
      <p className="type-label text-muted-foreground">Only the fill points are known. The minute-by-minute path needs price data; the dashed line joins the fills.</p>
    </div>
  );
}
