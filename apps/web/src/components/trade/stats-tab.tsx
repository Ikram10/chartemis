"use client";

import { hasUnresolvedDataFlag } from "@/lab/notebook-data";
import { ChevronDown } from "lucide-react";
import Link from "next/link";
import { useState, type ReactNode } from "react";
import { RunningPnlSparkline } from "@/components/charts/running-pnl-chart";
import { NoStopFlag, RuleBreakBadge } from "@/components/flags";
import { ResultBadge, resultOf } from "@/components/result-badge";
import { RValue } from "@/components/r-value";
import { StarRating } from "@/components/star-rating";
import { FixtureTagChip as TagChip } from "@/lab/fixture-tag-chip";
import { formatR, roundTo } from "@/lib/format";
import { cn } from "@/lib/utils";
import { unitFor, useLots, useViewMode } from "@/lib/view-mode";
import { slugOfModel } from "@/lab/models-data";
import { appliesTo, FIXTURE_TAG_CATEGORIES } from "@/lab/fixture-tags";
import { netRoiPct, riskOf, type TradePageData } from "@/lab/trade-page-data";
import { ExcursionField, type Excursion, type SaveExcursion } from "./excursion-field";
import { formatPips, formatPrice, netIn, useMoney } from "./trade-format";

/** design-direction §2.4 order; Execution Window and Session are derived, so not picked by hand. */
const ORDER = ["trend", "setups", "executionWindow", "news", "poi", "premiumDiscount", "session", "mistakes"];
const DERIVED = new Set(["executionWindow", "session"]);
const signTone = (v: number) => (v > 0 ? "text-laurel" : v < 0 ? "text-terracotta" : "");

const TONE = { win: "text-laurel", loss: "text-terracotta", breakeven: "text-muted-foreground" } as const;

function Row({ label, children, alignStart = false }: { label: string; children: ReactNode; alignStart?: boolean }) {
  return (
    <div className={cn("grid grid-cols-[164px_1fr] gap-3 py-1.5", alignStart ? "items-start" : "items-center")}>
      {/* Lined up with the inputs under their 12px labels when a form is open. */}
      <dt className={cn("type-label text-muted-foreground", alignStart && "pt-8")}>{label}</dt>
      <dd className="type-body min-w-0 tabular-nums">{children}</dd>
    </div>
  );
}

const Mono = ({ children }: { children: ReactNode }) => <span className="font-mono text-[13px] tabular-nums">{children}</span>;

/** A read-only price + lots field, the shape of TradeZella's Profit target / Stop loss inputs. */
function LevelField({ label, price, lots, flag }: { label: string; price: number | null; lots: string; flag?: ReactNode }) {
  return (
    <div className="flex flex-col gap-1.5">
      <p className="type-label text-muted-foreground">{label}</p>
      <div className="grid grid-cols-[1fr_88px] gap-2">
        <div className={cn("flex h-9 items-center rounded-md border bg-surface px-3", flag ? "border-ochre" : "border-input")}>
          {price === null ? <span className="type-label text-muted-foreground">Not set</span> : <Mono>{formatPrice(price)}</Mono>}
        </div>
        <div className="flex h-9 items-center justify-end rounded-md border border-input bg-surface px-3">
          <Mono>{lots}</Mono>
        </div>
      </div>
      {flag}
    </div>
  );
}

/** Tag categories for the trade's model: Trend, POI and Premium/Discount are SMC only (playbook §3). */
function TagCategories({ trade }: { trade: TradePageData }) {
  const categories = FIXTURE_TAG_CATEGORIES.filter((c) => appliesTo(c, trade.model)).sort(
    (a, b) => ORDER.indexOf(a.id) - ORDER.indexOf(b.id),
  );
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-col gap-1.5">
        <p className="type-label text-muted-foreground">Model</p>
        <div className="flex min-h-9 items-center justify-between rounded-md border border-input bg-surface px-3">
          <span className="type-body">{trade.model}</span>
          <ChevronDown aria-hidden strokeWidth={1.5} className="size-4 shrink-0 text-muted-foreground" />
        </div>
      </div>
      {categories.map((category) => {
        const values = trade.tags.filter((t) => t.category === category.id).map((t) => t.value);
        if (DERIVED.has(category.id)) {
          // Derived from the open time, not tagged by hand (design-direction §4).
          return (
            <div key={category.id} className="flex flex-col gap-1.5">
              <p className="type-label text-muted-foreground">{category.label}</p>
              <div className="flex min-h-9 flex-wrap items-center gap-2 rounded-md bg-raised px-1.5 py-1">
                {values.map((value) => (
                  <TagChip key={value} category={category.id} value={value} className="bg-surface" />
                ))}
                <span className="type-label text-muted-foreground">from the {trade.openTime} open</span>
              </div>
            </div>
          );
        }
        return (
          <div key={category.id} className="flex flex-col gap-1.5">
            <p className="type-label text-muted-foreground">{category.label}</p>
            <div className="flex min-h-9 items-center justify-between gap-2 rounded-md border border-input bg-surface py-1 pr-2 pl-1.5">
              <div className="flex flex-wrap gap-1">
                {values.length ? (
                  values.map((value) => <TagChip key={value} category={category.id} value={value} />)
                ) : (
                  <span className="type-label px-1.5 text-muted-foreground">None</span>
                )}
              </div>
              <ChevronDown aria-hidden strokeWidth={1.5} className="size-4 shrink-0 text-muted-foreground" />
            </div>
          </div>
        );
      })}
    </div>
  );
}

/**
 * Stats tab (design-direction §2.4): the net result is the screen's one hero, then the trade's
 * figures, the stop and target fields, risk and R, and the tag categories.
 */
export interface ExcursionOptions {
  /** Saves to the trade; without it the lab keeps the value on the page. */
  readonly save?: SaveExcursion;
  /** Lab states: the form open with these typed values. */
  readonly initialDraft?: { readonly mae: string; readonly mfe: string };
}

/** The MAE / MFE row: the stored values, and the form to add, edit or clear them. */
function ExcursionRow({ trade, options }: { trade: TradePageData; options?: ExcursionOptions }) {
  const [value, setValue] = useState<Excursion | null>(trade.excursion ? { mae: trade.excursion.mae, mfe: trade.excursion.mfe } : null);
  const [editing, setEditing] = useState(Boolean(options?.initialDraft));
  const entries = trade.executions.filter((e) => e.gross === null).map((e) => e.price);
  const exits = trade.executions.filter((e) => e.gross !== null).map((e) => e.price);
  const save: SaveExcursion = async (next) => {
    const res = options?.save ? await options.save(next) : ({ ok: true } as const);
    if (res.ok) setValue(next);
    return res;
  };
  return (
    <Row label="MAE / MFE" alignStart={editing}>
      <ExcursionField
        direction={trade.direction === "Long" ? "long" : "short"}
        entries={entries}
        exits={exits}
        stop={trade.stopField}
        value={value}
        onSave={save}
        initialDraft={options?.initialDraft}
        onEditingChange={setEditing}
      />
    </Row>
  );
}

export function StatsTab({ trade, excursion }: { trade: TradePageData; excursion?: ExcursionOptions }) {
  const mode = useViewMode((s) => s.mode);
  const money = useMoney();
  const lots = useLots();
  const net = netIn(trade, mode);
  const ok = trade.rResult.kind === "ok" ? trade.rResult : null;
  const tone = ok ? TONE[resultOf(ok.r)] : "text-foreground";
  // In pips mode the hero is gross, so it follows the sign of the pips, not the net result.
  const heroTone = mode === "pips" ? signTone(roundTo(trade.pips, 1)) : tone;
  const risk = riskOf(trade);
  const roi = netRoiPct(trade);
  const running = trade.running.map((p) => ({ time: p.time, label: p.label, value: p.usd }));
  const stopFlag = ok ? undefined : (
    <div className="flex flex-col gap-1">
      <NoStopFlag reason={trade.rResult.kind === "invalid-stop" ? trade.rResult.reason : "no-stop"} className="self-start" />
      {trade.noteLevels ? (
        <p className="type-label text-muted-foreground">
          The review note gives <Mono>{formatPrice(trade.noteLevels.stop)}</Mono>. Enter it as the stop to get R.
        </p>
      ) : null}
    </div>
  );

  return (
    <div className="flex flex-col gap-5">
      <section aria-labelledby="trade-net" className="card-surface flex flex-col gap-1 p-5">
        <h2 id="trade-net" className="type-label text-muted-foreground">
          {mode === "pips" ? "Gross pips" : "Net result"}
          {mode === "percent" && !net.missing ? " · % of starting balance" : ""}
        </h2>
        {net.missing === "r" ? (
          <div className="flex flex-col items-start gap-1.5">
            <p className="type-kpi-hero tabular-nums">{money(trade.net)}</p>
            <NoStopFlag reason={trade.rResult.kind === "invalid-stop" ? trade.rResult.reason : "no-stop"} />
            <p className="type-label text-muted-foreground">No R without a stop; shown in $ after costs.</p>
          </div>
        ) : net.missing === "balance" ? (
          <div className="flex flex-col items-start gap-1 py-1">
            <p className="type-card-title">No % for this trade</p>
            <p className="type-label text-muted-foreground">Outside the fixture account, so there is no starting balance. Net {money(trade.net)}.</p>
          </div>
        ) : (
          <div className="flex flex-wrap items-center gap-3">
            <p className={cn("type-kpi-hero tabular-nums", heroTone)}>{net.text}</p>
            {ok && resultOf(ok.r) === "breakeven" ? <ResultBadge r={ok.r} showR={false} fullLabel /> : null}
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
          <Row label="Account">{trade.outsideMonth ? "FTMO" : "FTMO 100k · Challenge"}</Row>
          <Row label="Lots traded">
            <Mono>{lots(trade.lots)}</Mono>
          </Row>
          <Row label="Gross pips">
            <span className={signTone(roundTo(trade.pips, 1))}>
              <Mono>{formatPips(trade.pips)}</Mono>
            </span>
          </Row>
          <Row label="Pip value">{money(trade.lots * trade.pipValuePerLot, { signed: false })}</Row>
          <Row label="Commissions">{money(trade.commission, { signed: false })}</Row>
          <Row label="Total swap">{money(trade.swap, { signed: false })}</Row>
          <Row label="Net ROI (of balance before)">{roi === null ? <span className="text-muted-foreground">No account balance</span> : mode === "privacy" ? "•••" : <span className={ok ? tone : signTone(roi)}>{unitFor("percent").full(roi)}</span>}</Row>
          <Row label="Gross P&L">
            <span className={mode === "privacy" ? undefined : signTone(trade.gross)}>{money(trade.gross)}</span>
          </Row>
          {/* Model and strategy are one field (Ikram, 21 Nov 2026). */}
          <Row label="Model">
            <Link href={`/lab/models/${slugOfModel(trade.model)}`} className="rounded-sm underline-offset-4 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring">
              {trade.model}
            </Link>
          </Row>
          {/* Keyed by trade, so prev / next never carries a draft or saved value across. */}
          <ExcursionRow key={trade.slug} trade={trade} options={excursion} />
          <Row label="Running P&L">
            <RunningPnlSparkline points={running} />
          </Row>
          <Row label="Rubric">
            <span className="flex flex-wrap items-center gap-2">
              <StarRating grades={trade.grades} passMark={trade.passMark} automaticFail={trade.autoFail !== null} dataFlag={hasUnresolvedDataFlag(trade)} celebrateId={trade.slug} />
              {trade.ruleBreak ? <RuleBreakBadge /> : null}
            </span>
          </Row>
        </dl>
      </section>

      <section aria-labelledby="trade-levels" className="card-surface flex flex-col gap-4 p-5">
        <h2 id="trade-levels" className="type-card-title">
          Stop, target and R
        </h2>
        <LevelField label="Profit target" price={trade.targetField} lots={lots(trade.lots)} />
        <LevelField label="Stop loss" price={trade.stopField} lots={lots(trade.lots)} flag={stopFlag} />
        <dl className="flex flex-col">
          <Row label="Trade risk">{risk === null ? <span className="text-muted-foreground">No stop</span> : money(-risk)}</Row>
          <Row label="Planned R">{trade.plannedR === null ? <span className="text-muted-foreground">No stop</span> : formatR(trade.plannedR)}</Row>
          <Row label="Realized R (net)">
            <RValue value={trade.rResult} />
          </Row>
          <Row label="Average entry">
            <Mono>{formatPrice(trade.entry)}</Mono>
          </Row>
          <Row label="Average exit">
            <Mono>{formatPrice(trade.avgExit)}</Mono>
          </Row>
          <Row label="Entry time">{trade.openTime}</Row>
          <Row label="Exit time">{trade.closeTime}</Row>
        </dl>
      </section>

      <section aria-labelledby="trade-tags" className="card-surface flex flex-col gap-4 p-5">
        <h2 id="trade-tags" className="type-card-title">
          Tags
        </h2>
        <TagCategories trade={trade} />
      </section>
    </div>
  );
}
