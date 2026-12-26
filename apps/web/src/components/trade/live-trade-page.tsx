"use client";

import { PanelSkeleton } from "@/components/states";
import { EXIT_REASON_WORDS } from "@/lib/backtest/exit-words";
import type { Route } from "next";
import Link from "@/components/ui/link";
import { InfoTip } from "@/components/info-tip";
import { useRouter } from "next/navigation";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { TradeRemovedContext } from "./trade-removed";
import dynamic from "next/dynamic";
import { NoStopFlag } from "@/components/flags";
import { AppShell } from "@/components/shell/app-shell";
import { PageToolbar } from "@/components/shell/page-toolbar";
import { Button, buttonVariants } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { CURRENCY_SYMBOL } from "@/lib/accounts/model";
import { formatPlannedR, formatR, pairLabel, rangeLabel, roundTo, sideLabel } from "@/lib/format";
import type { SaveExcursionResult } from "@/lib/trades/actions";
import { noStopReason } from "@/lib/trades/mapping";
import type { LiveTrade, NoRunning } from "@/lib/trades/trade-page";
import { cn } from "@/lib/utils";
import { formatMoney, MASK, MONEY_HIDDEN, stepsUnit, unitFor, useLots, useViewMode, type Unit, type ViewMode } from "@/lib/view-mode";
import { ExcursionField, type Excursion } from "./excursion-field";
import { stopPreviewOf } from "@/lib/trades/moved-stop-rows";
import { SetInitialStop, StopSourceLine, type StopActions, type StopPreviewInput } from "./stop-source";
import { formatPips, formatPrice } from "./price-format";
import { sizeLabels } from "./size-labels";
import { Mono, Row } from "./stat-rows";
import { StarRating } from "@/components/star-rating";
import { useMediaQuery, XL } from "@/lib/use-media-query";
import { gradeDataFlag, LiveStrategyTab } from "./live-strategy";
import { TradePackButton, type PackNote } from "./trade-pack-button";

const RUNNING_HEIGHT = "h-[clamp(360px,40vh,520px)]";
/** The chart library loads with its tab, not with every trade (readiness plan 3.5). */
const RunningPnlChart = dynamic(() => import("@/components/charts/running-pnl-chart").then((m) => m.RunningPnlChart), {
  ssr: false,
  loading: () => <PanelSkeleton shape="chart" className={RUNNING_HEIGHT} />,
});

const TONE = { win: "text-laurel", loss: "text-terracotta", breakeven: "text-muted-foreground" } as const;
const signTone = (v: number) => (v > 0 ? "text-laurel" : v < 0 ? "text-terracotta" : "");

/** Money in the account's currency, the shape `unitFor` gives for $. */
function moneyUnit(symbol: string): Unit {
  const base = unitFor("currency");
  return { ...base, name: symbol, netName: `net ${symbol}`, full: (v) => formatMoney(v, symbol), tick: (v) => formatMoney(v, symbol, { digits: 0 }) };
}

/** Why a trade has no R, in one line, shown under the hero in every view mode. */
function noRReason(trade: LiveTrade): string {
  switch (trade.rStatus) {
    case "no-stop":
      return "No stop, so no R. Shown in money after costs.";
    case "invalid-stop":
      return noStopReason(trade.rStatus, trade.stop, trade.entry) === "stop-equals-entry"
        ? "The stop equals the entry, so no R. Shown in money after costs."
        : "The stop is on the profit side of the entry, so no R. Shown in money after costs.";
    case "no-pip-value":
      return `This pair's pip value isn't in ${trade.currency}, the account's currency, so no R yet. Shown in money after costs.`;
    default:
      return "";
  }
}

const NO_RUNNING: Record<NoRunning, string> = {
  missed: "A missed trade was never taken.",
  "lots-mismatch": "This position's closes don't add up to its lots, so the fills can't be valued. If it is still partly open, its next import adds the rest.",
  "no-instrument": "This pair isn't in your instruments any more, so its pip size is unknown.",
  "no-pip-value": "This pair's pip value isn't in the account's currency, so the fills can't be valued in money.",
};

type SaveAction = (id: string, rev: number, value: Excursion | null) => Promise<SaveExcursionResult>;

export interface LiveTradeLinks {
  readonly trade: (id: string) => string;
  readonly all: string;
  /** The grading panel for this trade. */
  readonly grade: (id: string) => string;
  /** A backtest session trade's grading page, which returns to the session (app only). */
  readonly gradeInSession?: (session: string, id: string) => string;
  /** A backtest session's page: a session trade's way back (app only; V1.2 P0-1). */
  readonly session?: (session: string) => string;
  /** The model's page, by slug. */
  readonly model: (slug: string) => string;
}

const APP_LINKS: LiveTradeLinks = { trade: (id) => `/trades/${id}`, all: "/trades", grade: (id) => `/grade/${id}`, gradeInSession: (session, id) => `/backtest/${session}/grade/${id}`, session: (session) => `/backtest/${session}`, model: (slug) => `/models/${slug}` };

export function LiveTradePage({
  trade,
  saveExcursion,
  viewMode,
  links,
  defaultTab,
  notes,
  attachments,
  insights,
  manage,
  executionStars,
  stopActions,
  packNote,
}: {
  trade: LiveTrade;
  saveExcursion: SaveAction;
  stopActions?: StopActions;
  viewMode: ReactNode;
  links?: LiveTradeLinks;
  defaultTab?: "stats" | "strategy" | "notes" | "attachments" | "running";
  notes?: ReactNode;
  attachments?: ReactNode;
  insights?: ReactNode;
  manage?: ReactNode;
  executionStars?: number | null;
  packNote?: PackNote;
}) {
  return (
    <AppShell active="trades" variant="app" collapsed>
      <LiveTradeBody trade={trade} saveExcursion={saveExcursion} viewMode={viewMode} links={links} defaultTab={defaultTab} notes={notes} attachments={attachments} insights={insights} manage={manage} executionStars={executionStars} stopActions={stopActions} packNote={packNote} />
    </AppShell>
  );
}

/** What streams in behind the trade page's frame, in its shape (design-direction §5.5). */
export function LiveTradeSkeleton() {
  return (
    <div aria-busy className="flex flex-col gap-5">
      <span className="sr-only">Loading the trade</span>
      <div aria-hidden className="flex items-center gap-2">
        <div className="size-7 rounded-md bg-raised" />
        <div className="size-7 rounded-md bg-raised" />
        <div className="h-7 w-40 rounded-md bg-raised" />
      </div>
      <div aria-hidden className="grid grid-cols-1 items-start gap-6 xl:grid-cols-[minmax(360px,420px)_minmax(0,1fr)] 2xl:grid-cols-[minmax(420px,480px)_minmax(0,1fr)]">
        <div className="flex flex-col gap-4">
          <div className="h-9 w-48 rounded-md bg-raised" />
          <PanelSkeleton shape="line" className="h-24" />
          <PanelSkeleton className="h-[420px]" />
        </div>
        <PanelSkeleton className="h-[440px]" />
      </div>
    </div>
  );
}

/**
 * The real trade page (Phase 4B-iii-b, design-direction §2.4), built from the lab's parts: Stats
 * (and Executions below the wide breakpoint) on the left, Running P&L and the fills on the right.
 * Strategy shows the stored grade (4C-ii); Notes holds the trade's note (4E-i). Attachments (4E-ii)
 * and the price chart (Phase 5 or V2) come with their data and aren't shown before then.
 */
export function LiveTradeBody({
  trade,
  saveExcursion,
  viewMode,
  links = APP_LINKS,
  defaultTab = "stats",
  notes,
  attachments,
  insights,
  manage,
  executionStars,
  stopActions,
  packNote = null,
}: {
  trade: LiveTrade;
  saveExcursion: SaveAction;
  /** Confirm or correct an imported stop (0037); none where the trade can't change. */
  stopActions?: StopActions;
  viewMode: ReactNode;
  links?: LiveTradeLinks;
  /** Edit and Remove (app only, audit P0-1); none on a backtest or sample trade. */
  manage?: ReactNode;
  /** The tab it opens on (the lab captures Strategy, Notes, Attachments, or Running P&L). */
  defaultTab?: "stats" | "strategy" | "notes" | "attachments" | "running";
  /** The trade's note editor (4E-i); no tab without it. */
  notes?: ReactNode;
  /** The trade's screenshots (4E-ii); no tab without it. */
  attachments?: ReactNode;
  /** The header's Insights button (5E-ii), streamed in; none for a missed trade. */
  insights?: ReactNode;
  /** Overrides the stored grade's 1–5 execution rating (0036); the lab passes its samples. */
  executionStars?: number | null;
  /** The note as loaded, for Copy summary; "unread" when it couldn't be read. */
  packNote?: PackNote;
}) {
  // The stored grade's rating (0036) unless the caller passes one; none on an ungraded trade.
  const stars = executionStars !== undefined ? executionStars : trade.grade ? trade.grade.executionStars : undefined;
  const router = useRouter();
  const mode = useViewMode((s) => s.mode);
  const lots = useLots(sizeLabels(trade.sizeSpec).sizeNumber);
  // The newest rev: a save here raises it; a reload after a change elsewhere brings a newer one.
  const [savedRev, setSavedRev] = useState(trade.rev);
  // Removed on this page (audit P0-1): Grade and Insights hide, the rest dims, until Restore.
  const [removed, setRemoved] = useState(false);
  const rev = Math.max(savedRev, trade.rev);
  const symbol = CURRENCY_SYMBOL[trade.currency];
  const money = (v: number, options?: { signed?: boolean }) => (mode === "privacy" ? MASK : formatMoney(v, symbol, options));
  const price = (p: number) => formatPrice(p, trade.priceDigits);
  const missed = trade.tradeType === "missed";
  // From `xl` the executions table sits in the right pane under Screenshots & notes.
  const wide = useMediaQuery(XL);
  type LeftTab = "stats" | "strategy" | "executions";
  const [tab, setTab] = useState<LeftTab>(() => (defaultTab === "strategy" ? "strategy" : "stats"));
  // Controlled fallback across the `xl` breakpoint (P0-7): resizing never remounts Tabs or wipes unsaved edits.
  const activeTab: LeftTab =
    wide && tab === "executions"
      ? "stats"
      : tab === "executions" && !trade.fills.length
        ? "stats"
        : tab;
  // Decision D3 (P1-3): default right pane to Screenshots + Notes; auto-show Running P&L first only
  // when fills.length > 2 (multi-partial trades) or when explicitly requested via defaultTab.
  const hasReviewPane = Boolean(attachments || notes);
  // Both evidence targets share one tab. On phones the whole pane starts below Stats.
  const target = useRef<HTMLElement>(null);
  useEffect(() => {
    target.current?.focus({ preventScroll: true });
    target.current?.scrollIntoView({ block: "nearest" });
  }, [defaultTab]);
  const reviewTabLabel = attachments && notes ? "Screenshots & notes" : attachments ? "Screenshots" : "Notes";
  const initialRightTab: "review" | "running" =
    !hasReviewPane
      ? "running"
      : defaultTab === "notes" || defaultTab === "attachments"
        ? "review"
        : defaultTab === "running" || trade.fills.length > 2
          ? "running"
          : "review";
  const hasR = trade.rStatus === "ok" && trade.r !== null;
  const result = hasR ? (Math.abs(trade.r!) <= trade.breakevenR ? "breakeven" : trade.r! > 0 ? "win" : "loss") : null;
  // Win and loss are decided on R: a trade with no R keeps a neutral net in every mode (Q78).
  const resultTone = result ? TONE[result] : "";
  const lotsText = trade.lots === null ? "—" : lots(trade.lots);
  const words = sizeLabels(trade.sizeSpec);

  // The hero in the view mode: R needs a stop; % is net ÷ the account's base balance; pips are gross.
  const hero = (() => {
    if (missed || trade.net === null) return null;
    if (mode === "pips") return trade.pips === null ? null : { text: formatPips(trade.pips), tone: signTone(roundTo(trade.pips, 1)), label: `Gross ${words.steps}` };
    if (mode === "currency") return { text: formatMoney(trade.net, symbol), tone: resultTone, label: "Net result" };
    if (mode === "percent") return { text: unitFor("percent").full((trade.net / trade.baseBalance) * 100), tone: resultTone, label: "Net result · % of base balance" };
    if (hasR) return { text: formatR(trade.r!), tone: TONE[result!], label: "Net result" };
    return { text: money(trade.net), tone: "", label: "Net result" };
  })();

  const entries = trade.fills.filter((f) => f.opening).map((f) => f.price);
  const exits = trade.fills.filter((f) => !f.opening).map((f) => f.price);
  // A single fill's price is in Executions beside these figures from xl; only an average adds something there.
  const once = (fills: readonly number[]) => (fills.length === 1 ? "xl:hidden" : undefined);
  const lastExit = trade.exitReason && trade.exitReason !== "manual" ? EXIT_REASON_WORDS[trade.exitReason] : null;
  const save = async (value: Excursion | null) => {
    const res = await saveExcursion(trade.id, rev, value);
    if (!res.ok) return { ok: false as const, message: res.message, conflict: res.conflict };
    // The action revalidates this page, so everything else on it reads the stored trade again.
    setSavedRev(res.rev);
    return { ok: true as const };
  };

  // The corrected stop's new R before saving (premium plan D4), worked out as the save will.
  const stopPreview: StopPreviewInput | undefined = stopPreviewOf(trade);
  const stopFlag = trade.rStatus === "no-stop" || trade.rStatus === "invalid-stop" ? <NoStopFlag reason={noStopReason(trade.rStatus, trade.stop, trade.entry)} /> : null;

  return (
    <div className="flex flex-col gap-5">
      <TradeRemovedContext value={setRemoved}>
        <Header
          trade={trade}
          viewMode={viewMode}
          links={links}
          insights={insights}
          copyPack={<TradePackButton trade={trade} note={packNote} stars={stars ?? null} />}
          manage={manage}
          removed={removed}
        />
        <ResultBand
          hero={hero}
          result={missed ? "missed" : result}
          second={
            missed || trade.net === null
              ? null
              : (mode === "r" || mode === "privacy") && hasR
                ? { label: "Net P&L", text: mode === "privacy" ? MASK : money(trade.net), tone: mode === "privacy" ? "" : resultTone }
                : hasR
                  ? { label: "Realised R", text: formatR(trade.r!), tone: resultTone }
                  : null
          }
          planned={trade.plannedR === null ? null : formatPlannedR(trade.plannedR)}
          held={missed ? null : trade.held}
          note={missed ? `Not taken. Planned entry ${price(trade.entry)}.` : !hasR ? noRReason(trade) : null}
          rating={missed ? null : trade.grade?.view ? (
                  <StarRating
                    grades={trade.grade.view.grades}
                    passMark={trade.grade.view.passMark}
                    sectionCount={trade.grade.view.sectionCount}
                    automaticFail={trade.grade.view.automaticFail}
                    discretionary={trade.grade.view.discretionary}
                    overRiskCap={trade.grade.view.overRiskCap}
                    dataFlag={gradeDataFlag(trade)}
                    stored={trade.grade.view.stored}
                  />
                ) : trade.grade ? (
                  <span className="type-label">Discretionary</span>
                ) : trade.gradeUnread ? (
                  <span className="type-label text-muted-foreground">Grade couldn&apos;t be read</span>
                ) : (
                  <span className="type-label text-muted-foreground">Not graded</span>
                )}
          removed={removed}
        />
      </TradeRemovedContext>
      {/* A removed trade stays on screen until Restore or leaving, dimmed so it doesn't read as live (ui-reviewer). */}
      <div inert={removed || undefined} className={cn("grid grid-cols-1 items-start gap-6 xl:grid-cols-[minmax(360px,420px)_minmax(0,1fr)] 2xl:grid-cols-[minmax(420px,480px)_minmax(0,1fr)]", removed && "opacity-50")}>
        <Tabs value={activeTab} onValueChange={(v) => setTab(v as LeftTab)} className="gap-4">
          <TabsList className={missed ? "hidden" : undefined}>
            <TabsTrigger value="stats">Stats</TabsTrigger>
            <TabsTrigger value="strategy">Strategy</TabsTrigger>
            {/* On wide screens the fills sit under the right pane instead (ui-reviewer, 27 Nov). */}
            {trade.fills.length ? (
              <TabsTrigger value="executions" className="xl:hidden">
                Executions
              </TabsTrigger>
            ) : null}
          </TabsList>
          <TabsContent value="stats">
            {/* UI upgrade PR 3 (Ikram, 10 Dec 2026): the net result and the grade sit in the header; the
                figures fall into three short groups, Result · Risk · Timing, in place of one long list. */}
            <div className="flex flex-col gap-5">
              {missed ? null : (
                <section aria-labelledby="trade-result" className="card-surface flex flex-col gap-3 p-5">
                  <h2 id="trade-result" className="type-card-title">
                    Result
                  </h2>
                  <dl className="flex flex-col">
                    <Row label="Gross P&L">{trade.gross === null ? "—" : <span className={mode === "privacy" ? undefined : signTone(trade.gross)}>{money(trade.gross)}</span>}</Row>
                    <Row label="Commissions">{money(trade.commission, { signed: false })}</Row>
                    <Row label="Total swap">{money(trade.swap, { signed: false })}</Row>
                    <Row label={`Gross ${words.steps}`}>{trade.pips === null ? "—" : <span className={signTone(roundTo(trade.pips, 1))}><Mono>{formatPips(trade.pips)}</Mono></span>}</Row>
                    {trade.exit !== null ? (
                      <Row label={exits.length === 1 ? "Exit" : "Average exit"} className={once(exits)}>
                        <Mono>{price(trade.exit)}</Mono>
                      </Row>
                    ) : null}
                    <ExcursionRowLive
                      key={trade.id}
                      trade={trade}
                      entries={entries}
                      exits={exits}
                      onSave={trade.accountActive ? save : undefined}
                      onReload={() => router.refresh()}
                    />
                  </dl>
                </section>
              )}

              <section aria-labelledby="trade-risk" className="card-surface flex flex-col gap-3 p-5">
                <h2 id="trade-risk" className="type-card-title">
                  Risk
                </h2>
                {/* Plain rows; only an unconfirmed imported stop offers Confirm and Correct (0037). */}
                <dl className="flex flex-col">
                  {missed ? null : (
                    <>
                      <Row label={`${words.Units} traded`}>
                        <Mono>{lotsText}</Mono>
                        {trade.instrumentKnown ? null : (
                          <span className="type-label block text-warn">
                            {pairLabel(trade.symbol)} isn&apos;t in your instruments, so its size and steps read as lots and pips.
                          </span>
                        )}
                      </Row>
                      <Row label={`${words.Step} value`}>{trade.pipValuePerLot === null || trade.lots === null ? <span className="text-muted-foreground">Not known</span> : money(trade.lots * trade.pipValuePerLot, { signed: false })}</Row>
                      {trade.fx ? (
                        <Row label="Converted at">
                          <Mono>
                            1 {trade.fx.from} = {trade.fx.rate} {trade.currency}
                          </Mono>
                          <span className="type-label block text-muted-foreground">ECB reference rate, {fxDay(trade.fx.date)}</span>
                        </Row>
                      ) : null}
                    </>
                  )}
                  <Row label={missed ? "Planned entry" : entries.length === 1 ? "Entry" : "Average entry"} className={missed ? undefined : once(entries)}>
                    <Mono>{price(trade.entry)}</Mono>
                  </Row>
                  <Row label="Stop loss">
                    <span className="flex flex-wrap items-center gap-2">
                      {trade.stop === null ? <span className="text-muted-foreground">Not set</span> : <Mono>{price(trade.stop)}</Mono>}
                      {stopFlag}
                    </span>
                    {/* A stop typed on Add trade needs no line; an imported one says where it came from. */}
                    {trade.stopSource && !missed && (trade.source !== "manual" || trade.stopSource === "inferred") ? (
                      <StopSourceLine
                        key={`${trade.id}:${trade.rev}:${trade.stop}`}
                        id={trade.id}
                        rev={rev}
                        source={trade.stopSource}
                        actions={trade.accountActive && !removed && trade.source !== "manual" ? stopActions : undefined}
                        graded={Boolean(trade.grade)}
                        preview={stopPreview}
                        onSaved={(next) => {
                          if (next !== undefined) setSavedRev(next);
                          router.refresh();
                        }}
                        onReload={() => router.refresh()}
                      />
                    ) : null}
                    {/* An imported trade with no usable stop can be given the stop it opened with (G2). */}
                    {trade.rStatus === "no-stop" || trade.rStatus === "invalid-stop" ? (
                      !missed && trade.source !== "manual" && trade.accountActive && !removed && stopActions ? (
                        <SetInitialStop
                          key={`set:${trade.id}:${trade.rev}`}
                          id={trade.id}
                          rev={rev}
                          actions={stopActions}
                          graded={Boolean(trade.grade)}
                          preview={stopPreview}
                          onSaved={(next) => {
                            if (next !== undefined) setSavedRev(next);
                            router.refresh();
                          }}
                          onReload={() => router.refresh()}
                        />
                      ) : null
                    ) : null}
                  </Row>
                  <Row label="Profit target">{trade.target === null ? <span className="text-muted-foreground">Not set</span> : <Mono>{price(trade.target)}</Mono>}</Row>
                  <Row label="Trade risk">{trade.risk === null ? <span className="text-muted-foreground">{missed ? "Not taken" : "No R"}</span> : mode === "privacy" ? MASK : formatMoney(Math.abs(trade.risk), symbol, { signed: false })}</Row>
                  {/* The band above shows planned R; the row says why when there is none. */}
                  {trade.plannedR === null ? (
                    <Row label="Planned R">
                      <span className="text-muted-foreground">{trade.rStatus === "no-pip-value" || hasR || missed ? "No target" : "No usable stop"}</span>
                    </Row>
                  ) : null}
                </dl>
              </section>

              <section aria-labelledby="trade-timing" className="card-surface flex flex-col gap-3 p-5">
                <h2 id="trade-timing" className="type-card-title">
                  Timing
                </h2>
                <dl className="flex flex-col">
                  <Row label={missed ? "Planned time" : "Entry time"}>{trade.openTime}</Row>
                  {trade.closeTime ? (
                    <Row label="Exit time">
                      {trade.closeTime}
                      {lastExit ? <span className="text-muted-foreground">{` · ${exits.length > 1 ? "last exit " : ""}${lastExit}`}</span> : null}
                    </Row>
                  ) : null}
                  {missed && trade.held ? <Row label="Held">{trade.held}</Row> : null}
                  <Row label="Window · session">{[trade.window && rangeLabel(trade.window), trade.sessionLabel].filter(Boolean).join(" · ") || <span className="text-muted-foreground">Outside your windows</span>}</Row>
                </dl>
              </section>
            </div>
          </TabsContent>
          {missed ? null : (
            <TabsContent value="strategy">
              <LiveStrategyTab trade={trade} gradeHref={gradeHref(trade, links)} modelHref={trade.modelSlug ? links.model(trade.modelSlug) : null} executionStars={stars} />
            </TabsContent>
          )}
          {trade.fills.length ? (
            <TabsContent value="executions" className="xl:hidden">
              <Executions trade={trade} money={money} price={price} />
            </TabsContent>
          ) : null}
        </Tabs>
        {missed ? null : (
          <div className="flex flex-col gap-6 xl:sticky xl:top-4">
            {hasReviewPane ? (
              // Decision D3 (P1-3): lead with Screenshots (click-to-zoom lightbox) + Notes; Running P&L moves
              // to a secondary tab and auto-selects first only when fills.length > 2 (multi-partial trades).
              <Tabs defaultValue={initialRightTab} className="gap-4">
                <TabsList>
                  <TabsTrigger value="review">{reviewTabLabel}</TabsTrigger>
                  <TabsTrigger value="running">Running P&amp;L</TabsTrigger>
                </TabsList>
                <TabsContent value="review" className="flex flex-col gap-5">
                  {attachments ? (
                    <section ref={defaultTab === "attachments" ? target : undefined} tabIndex={-1} aria-label="Trade screenshots" className="card-surface flex scroll-mt-16 flex-col gap-3 p-5">
                      {attachments}
                    </section>
                  ) : null}
                  {notes ? (
                    <section ref={defaultTab === "notes" ? target : undefined} tabIndex={-1} aria-label="Trade note" className="card-surface flex scroll-mt-16 flex-col gap-3 p-5">
                      {notes}
                    </section>
                  ) : null}
                </TabsContent>
                <TabsContent value="running">
                  <section aria-label="Running P&L" className="card-surface p-5">
                    <RunningPane trade={trade} mode={mode} symbol={symbol} />
                  </section>
                </TabsContent>
              </Tabs>
            ) : (
              <section aria-label="Running P&L" className="card-surface p-5">
                <RunningPane trade={trade} mode={mode} symbol={symbol} />
              </section>
            )}
            <div className="hidden xl:block">
              <Executions trade={trade} money={money} price={price} />
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function ExcursionRowLive({
  trade,
  entries,
  exits,
  onSave,
  onReload,
}: {
  trade: LiveTrade;
  entries: number[];
  exits: number[];
  onSave?: (v: Excursion | null) => Promise<{ ok: true } | { ok: false; message: string; conflict?: boolean }>;
  onReload: () => void;
}) {
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState<Excursion | null>(trade.mae !== null && trade.mfe !== null ? { mae: trade.mae, mfe: trade.mfe } : null);
  return (
    <Row label="MAE / MFE" alignStart={editing}>
      <ExcursionField
        direction={trade.direction}
        entries={entries}
        exits={exits}
        stop={trade.stop}
        digits={trade.priceDigits}
        value={value}
        onEditingChange={setEditing}
        onReload={onReload}
        note={trade.undoableImport ? `Saving ends Undo for the ${trade.undoableImport} import.` : undefined}
        onSave={
          onSave
            ? async (next) => {
                const res = await onSave(next);
                if (res.ok) setValue(next);
                return res;
              }
            : undefined
        }
      />
    </Row>
  );
}

/** Where Grade goes: a backtest session trade grades in its session, so Save returns there. */
const gradeHref = (trade: LiveTrade, links: LiveTradeLinks) =>
  trade.backtestSessionId && links.gradeInSession ? links.gradeInSession(trade.backtestSessionId, trade.id) : links.grade(trade.id);

const RESULT_WORD = { win: "Win", loss: "Loss", breakeven: "Breakeven", missed: "Missed trade" } as const;
const RESULT_EDGE = { win: "bg-laurel", loss: "bg-terracotta", breakeven: "bg-muted-foreground/40", missed: "bg-muted-foreground/40" } as const;

/**
 * The result band (Ikram, 10 Dec 2026): the trade's net result in its own card, first under the title,
 * at the screen's hero size, labelled and with its outcome word, so it never reads as part of the title.
 * Beside it, quieter: the other unit (money under R, R under money), planned R, time held and the grade.
 * A thin edge on the left carries the outcome; win and loss are decided on R, so no R keeps it neutral (Q78).
 */
function ResultBand({
  hero,
  result,
  second,
  planned,
  held,
  note,
  rating,
  removed,
}: {
  hero: { text: string; tone: string; label: string } | null;
  result: "win" | "loss" | "breakeven" | "missed" | null;
  second: { label: string; text: string; tone: string } | null;
  planned: string | null;
  held: string | null;
  note: string | null;
  rating: ReactNode;
  removed: boolean;
}) {
  const figure = (label: string, value: ReactNode) => (
    <div className="flex flex-col gap-1">
      <dt className="type-label text-muted-foreground">{label}</dt>
      <dd className="type-figure tabular-nums">{value}</dd>
    </div>
  );
  return (
    <section aria-labelledby="trade-net-label" data-trade-net className={cn("card-surface relative flex flex-wrap items-baseline gap-x-10 gap-y-4 overflow-hidden p-5 pl-7", removed && "opacity-50")}>
      <span aria-hidden className={cn("absolute inset-y-0 left-0 w-1", result ? RESULT_EDGE[result] : "bg-muted-foreground/40")} />
      <div className="flex flex-col gap-1">
        <h2 id="trade-net-label" className="type-label text-muted-foreground">
          {hero?.label ?? "Net result"}
          {result ? <span className="text-foreground"> · {RESULT_WORD[result]}</span> : hero ? <span> · No R</span> : null}
        </h2>
        <p className={cn("type-kpi-hero tabular-nums", hero ? hero.tone : "text-muted-foreground")}>{hero ? hero.text : "—"}</p>
      </div>
      <dl className="flex flex-wrap items-baseline gap-x-10 gap-y-4">
        {second ? figure(second.label, <span className={second.tone}>{second.text}</span>) : null}
        {planned ? figure("Planned", planned) : null}
        {held ? figure("Held", held) : null}
      </dl>
      {rating ? (
        <div className="flex flex-col gap-1 sm:ml-auto">
          <span className="type-label text-muted-foreground">Grade</span>
          <span className="flex min-h-8 items-center">{rating}</span>
        </div>
      ) : null}
      {note ? <p className="type-label basis-full text-muted-foreground">{note}</p> : null}
    </section>
  );
}

function Header({ trade, viewMode, links, insights, copyPack, manage, removed = false }: { trade: LiveTrade; viewMode: ReactNode; links: LiveTradeLinks; insights?: ReactNode; copyPack: ReactNode; manage?: ReactNode; removed?: boolean }) {
  // Older is "previous" and newer "next", by open time; the labels say which (ux-reviewer, 27 Nov).
  const nav = (id: string | null, label: string, Icon: typeof ChevronLeft, shortcut: "older" | "newer") =>
    id ? (
      <Tooltip>
        <TooltipTrigger render={<Link href={links.trade(id) as Route} className={buttonVariants({ variant: "secondary", size: "icon-sm" })} aria-label={label} />} aria-keyshortcuts={shortcut === "older" ? "J" : "K"} data-shortcut={shortcut}>
          <Icon aria-hidden strokeWidth={1.5} />
        </TooltipTrigger>
        <TooltipContent>
          {label}
        </TooltipContent>
      </Tooltip>
    ) : (
      <Button variant="secondary" size="icon-sm" aria-label={`No ${label.toLowerCase()}`} disabled>
        <Icon aria-hidden strokeWidth={1.5} />
      </Button>
    );
  return (
    <div className="flex flex-col gap-1.5">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <nav aria-label="Trade navigation" className="flex gap-1 max-sm:gap-4 sm:pointer-coarse:gap-5">
          {/* A session's trade steps within its session only (V1.2 P0-1), and says so. */}
          {nav(trade.prevId, trade.backtestSessionId ? "Older in this session" : "Older trade", ChevronLeft, "older")}
          {nav(trade.nextId, trade.backtestSessionId ? "Newer in this session" : "Newer trade", ChevronRight, "newer")}
        </nav>
        <h1 className="type-section-title">{pairLabel(trade.symbol)}</h1>
        <span className="type-label rounded-sm bg-raised px-1.5 py-0.5">{sideLabel(trade.direction)}</span>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {/* A backtest trade isn't in Trades (V1.2 P0-1): its way back is its session. */}
        <Link href={(trade.backtestSessionId && links.session ? links.session(trade.backtestSessionId) : links.all) as Route} className={buttonVariants({ variant: "ghost" })}>
          {trade.backtestSessionId && links.session ? "Back to the session" : "All trades"}
        </Link>
        {manage}
        {/* The page's one primary action while the trade is ungraded (V1.1 P0-3). */}
        {removed || trade.tradeType !== "live" || trade.gradeUnread || !trade.accountActive ? null : (
          <Link href={gradeHref(trade, links) as Route} className={buttonVariants({ variant: trade.grade ? "outline" : "default" })}>
            {trade.grade ? "Grade again" : "Grade"}
            <span className="sr-only"> this trade</span>
          </Link>
        )}
        {removed ? null : insights}
        <PageToolbar>
          {viewMode}
          {removed ? null : (
            <>
              <span aria-hidden className="toolbar-divider" />
              {copyPack}
            </>
          )}
        </PageToolbar>
      </div>
    </div>
      {/* Where the trade sits: its day, account, model and source, in one quiet line (UI upgrade PR 3). */}
      <p className="type-label text-muted-foreground">
        {trade.dateLabel}
        {trade.tradeType === "missed" ? " · Missed" : ""}
        {` · ${trade.accountName}`}
        {trade.accountActive ? "" : " (archived)"}
        {" · "}
        {trade.modelName ?? (trade.source === "ctrader" ? "Model not set yet" : "No model")}
        {trade.discretionary ? " · Discretionary" : ""}
        {trade.source === "ctrader" ? ` · cTrader import${trade.closeImports > 1 ? `, closes from ${trade.closeImports} imports` : ""}` : ""}
      </p>
    </div>
  );
}

function Executions({ trade, money, price }: { trade: LiveTrade; money: (v: number, o?: { signed?: boolean }) => string; price: (p: number) => string }) {
  const lots = useLots(sizeLabels(trade.sizeSpec).sizeNumber);
  const mode = useViewMode((s) => s.mode);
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
              <TableHead className="type-micro text-right text-muted-foreground">{sizeLabels(trade.sizeSpec).Units}</TableHead>
              <TableHead className="type-micro text-right text-muted-foreground">Gross P&L</TableHead>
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
                  <Mono>{price(f.price)}</Mono>
                </TableCell>
                <TableCell className="text-right">
                  <Mono>{lots(f.lots)}</Mono>
                </TableCell>
                <TableCell className={cn("text-right tabular-nums", f.gross !== null && mode !== "privacy" && signTone(f.gross))}>{f.gross === null ? <span className="text-muted-foreground">—</span> : money(f.gross)}</TableCell>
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
  // R needs a stop (or a pip value); without one the curve is shown in money and says why.
  const shown: ViewMode = (mode === "r" || mode === "privacy") && risk === null ? "currency" : mode;
  const steps = sizeLabels(trade.sizeSpec).steps;
  const unit = useMemo(() => (shown === "currency" ? (mode === "privacy" ? MONEY_HIDDEN : moneyUnit(symbol)) : shown === "pips" ? stepsUnit(steps) : unitFor(shown)), [shown, mode, symbol, steps]);
  if (!trade.running) {
    return (
      <div className="flex flex-col gap-2">
        <h2 className="type-card-title">Running P&L</h2>
        <p className="type-body text-muted-foreground">{NO_RUNNING[trade.noRunning ?? "lots-mismatch"]}</p>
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
        <div className="flex items-center gap-1.5">
          <h2 className="type-card-title">
            Running P&L <span className="type-label text-muted-foreground">({unit.name})</span>
          </h2>
          <InfoTip label="About this chart" text="Only the fill points are known. The minute-by-minute path needs price data; the dashed line joins the fills." />
        </div>
        <p className="type-label text-muted-foreground">
          Entry {unit.full(points[0]!.value)} · close {unit.full(points.at(-1)!.value)}
        </p>
      </div>
      {shown !== mode ? <p className="type-label text-muted-foreground">Shown in money: {trade.rStatus === "no-pip-value" ? "no R without a pip value in the account's currency" : "no R without a usable stop"}.</p> : null}
      <RunningPnlChart points={points} unit={unit} className={RUNNING_HEIGHT} />
      <p className="type-label flex items-center gap-2 text-muted-foreground">
        <svg aria-hidden width="20" height="2" className="text-muted-foreground"><line x1="0" y1="1" x2="20" y2="1" stroke="currentColor" strokeWidth="2" strokeDasharray="4 3" /></svg>
        Straight line between fills (not the price path)
      </p>
    </div>
  );
}

/** An ECB reference day ("2026-12-11") as "Fri 11 Dec 2026". */
function fxDay(date: string): string {
  return new Date(`${date}T12:00:00Z`).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
}
