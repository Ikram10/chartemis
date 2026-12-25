"use client";

import type { Route } from "next";
import Link from "@/components/ui/link";
import { useId } from "react";
import { usePrivacy } from "@/components/settings/form-parts";
import { OpenPnl, type OpenPnlActions } from "@/components/accounts/open-pnl";
import { rLeftText, type ChallengeView, type FloorState } from "@/lib/accounts/challenge";
import { CURRENCY_SYMBOL, type Currency } from "@/lib/accounts/model";
import { BINDING_WORDS, leftToday, pct } from "@/lib/today/today";
import { cn } from "@/lib/utils";
import { formatMoney, MASK, useViewMode } from "@/lib/view-mode";

const dayLabel = (key: string) => new Date(`${key}T12:00:00Z`).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });

/** A floor's state as a chip. Crimson only for a limit hit (Q19); a warning is ochre; info is moonlight; clear is neutral. */
function StateChip({ state, asksOpen = false }: { state: FloorState; asksOpen?: boolean }) {
  const styles: Record<FloorState, { text: string; className: string }> = {
    clear: { text: "Clear", className: "bg-raised text-muted-foreground" },
    hit: { text: "Limit hit", className: "bg-crimson/15 text-crimson" },
    "needs-equity": { text: asksOpen ? "Needs open P&L" : "Needs live equity", className: "bg-moonlight/15 text-moonlight" },
    "limit-above-base": { text: "Limit above the base balance", className: "chip-warn" },
  };
  const s = styles[state];
  // Clear is the usual state, so it carries no chip: only an exception is marked (quiet UI, PR 4).
  if (state === "clear") return <span className="sr-only">Clear</span>;
  return <span className={cn("type-label inline-flex h-6 items-center rounded-sm px-2 font-medium", s.className)}>{s.text}</span>;
}

/**
 * One account's firm limits (feature-parity #35; Q94): what can still be lost today, the profit
 * target, today's daily-loss floor, the max-loss floor and trading days. Money is in the account's
 * currency and hidden in privacy (Q49); R stays visible. "Can still lose today" is the card's lead
 * figure: the page's hero on the account page (`hero="page"`), a KPI on the Dashboard.
 */
export function ChallengeCard({
  name,
  subtitle,
  currency,
  view,
  sample = false,
  noTrades = false,
  hero = "card",
  showHeader = true,
  href,
  riskHref,
  riskNotSet = false,
  hideToday = false,
  dailyStopPct = null,
  accountId,
  timeZone,
  openActions,
  openNowMs,
}: {
  name: string;
  subtitle: string;
  currency: Currency;
  view: ChallengeView;
  sample?: boolean;
  noTrades?: boolean;
  /** "page" on the account page, where this figure is the one hero (design-direction §1). */
  hero?: "page" | "card";
  /** Off where the page title already names the account. */
  showHeader?: boolean;
  /** The account's own page, where the name links to (the Dashboard). */
  href?: Route;
  /** Settings → Risk, linked when Risk per trade is off or not set yet. */
  riskHref?: Route;
  /** No trading settings saved yet (C3): Risk per trade was never set, not turned off. */
  riskNotSet?: boolean;
  /**
   * On the Dashboard the Today card shows what each account can still lose today and every limit's
   * room under All limits (3R-iv, V1.1 P0-7), so this card leaves out the room lines; it keeps the floors,
   * the target bar, trading days and the firm's day.
   */
  hideToday?: boolean;
  /** Your own daily stop % (Settings → Risk), so "Can still lose today" is the figure Today shows; null when it is off. */
  dailyStopPct?: number | null;
  /** Account id for entering open P&L directly on equity-limit cards (P1-2). */
  accountId?: string;
  /** User's wall-clock timezone for formatting the open P&L timestamp; falls back to the firm reset zone. */
  timeZone?: string;
  /** Server actions to save/clear open P&L; omit in the lab so nothing persists. */
  openActions?: OpenPnlActions;
  /** Fixed timestamp in the lab so entry age stays stable in captures. */
  openNowMs?: number;
}) {
  const hidden = usePrivacy();
  const mode = useViewMode((s) => s.mode);
  const money = (v: number) => (hidden ? MASK : formatMoney(v, CURRENCY_SYMBOL[currency], { signed: false }));
  const headingId = useId();
  const { target, daily, maxLoss, tradingDays, oneR, riskPct } = view;
  const left = leftToday(view, dailyStopPct);
  const today = left?.state === "known" ? left : null;
  const limitName = today ? BINDING_WORDS[today.binding] : "";
  // Your own stop names its size, since the firm's larger room is listed below; "comes first" only when there is another limit.
  const limitWords = today?.binding === "own" && dailyStopPct !== null ? `your ${pct(Math.abs(dailyStopPct))} daily stop` : limitName;
  const limitCount = today ? [today.limits.daily, today.limits.max, today.limits.own].filter(Boolean).length : 0;
  /** Room left above a floor, or how far past it the balance is. R is rounded down (`rLeftText`). */
  const roomText = (room: number, roomR: number | null, estimate = false) =>
    room >= 0 ? `Room ${estimate ? "up to " : ""}${money(room)}${roomR === null ? "" : ` · ${rLeftText(roomR)}`}` : `Over by ${money(-room)}`;
  // R leads in R mode (R is the default, §4) and in privacy, where money is hidden; otherwise money leads.
  const leadR = today !== null && today.r !== null && (mode === "r" || hidden);
  const showToday = today && riskPct !== undefined;
  const none = today ? today.money <= 0 : false;
  const label = name || "Account";
  const openControl =
    accountId && view.openAsks.length > 0 ? (
      <OpenPnl
        accountId={accountId}
        accountName={label}
        currency={currency}
        zone={timeZone ?? daily?.resetZone ?? "UTC"}
        asks={view.openAsks}
        entry={view.open?.entry ?? null}
        actions={openActions}
        nowMs={openNowMs}
      />
    ) : null;

  return (
    <section aria-labelledby={headingId} className="card-surface @container flex flex-col gap-4 p-5">
      {showHeader ? (
        <header className="flex flex-wrap items-baseline justify-between gap-2">
          <div className="flex flex-col gap-0.5">
            <h2 id={headingId} className="type-card-title">
              {href ? (
                <Link href={href} className="underline-offset-4 hover:underline">
                  {label}
                </Link>
              ) : (
                label
              )}
            </h2>
            <p className="type-label text-muted-foreground">{subtitle}</p>
          </div>
          {sample ? <span className="type-label rounded-sm bg-raised px-2 py-0.5 text-muted-foreground">Sample</span> : null}
        </header>
      ) : (
        <h2 id={headingId} className="sr-only">
          {label}: limits
        </h2>
      )}
      <dl className={cn("grid grid-cols-1 gap-x-6 gap-y-4 @md:grid-cols-2", hideToday && "@3xl:grid-cols-3 @5xl:grid-cols-5")}>
        {/* Only where your Risk per trade is known (on or off), so the line can say what R is, or why there is none (D3). */}
        {hideToday ? null : showToday && today ? (
          <div className="flex flex-col gap-1.5 @md:col-span-2">
            <dt className="type-label text-muted-foreground">Can still lose today</dt>
            <dd className="flex flex-col gap-1">
              {none ? (
                <span className={cn("font-semibold text-crimson", hero === "page" ? "type-kpi" : "type-card-title")}>
                  None today · {limitName} is hit
                </span>
              ) : (
                <span className="flex flex-wrap items-baseline gap-x-2 tabular-nums">
                  <span className={hero === "page" ? "type-kpi-hero" : "type-kpi"}>{leadR ? rLeftText(today.r!) : money(today.money)}</span>
                  {today.r === null ? null : (
                    <span className="type-body text-muted-foreground">
                      {leadR ? money(today.money) : `≈ ${rLeftText(today.r)}`}
                      {riskPct ? ` at ${riskPct}% risk` : null}
                    </span>
                  )}
                </span>
              )}
              <span className="type-label text-muted-foreground tabular-nums">
                {limitCount > 1 ? `${limitWords[0]!.toUpperCase()}${limitWords.slice(1)} comes first.` : `Before ${limitWords}.`}
                {today.estimate ? " Up to this: its highest equity isn't entered." : null}
                {oneR !== null && riskPct ? ` 1R = ${money(oneR)}, your ${riskPct}% Risk per trade.` : null}
                {riskPct === null ? (
                  <>
                    {riskNotSet ? " In money only until you set your Risk per trade" : " In money only: Risk per trade is off"}
                    {" ("}
                    {riskHref ? (
                      <Link href={riskHref} className="text-foreground underline underline-offset-4">
                        Settings → Risk
                      </Link>
                    ) : (
                      "Settings → Risk"
                    )}
                    {")."}
                  </>
                ) : null}
              </span>
            </dd>
          </div>
        ) : riskPct !== undefined && left?.state === "needs-equity" ? (
          <div className="flex flex-col gap-1.5 @md:col-span-2">
            <dt className="type-label text-muted-foreground">Can still lose today</dt>
            <dd className="type-body text-muted-foreground">
              {view.openAsks.length ? "Needs your open P&L to measure equity limits." : "Needs live equity (open-position prices), not tracked yet."}
            </dd>
          </div>
        ) : null}
        <div className={cn("flex flex-col gap-1.5", !hideToday && "@md:col-span-2", !hideToday && (showToday || riskPct !== undefined) && "border-t border-border pt-3")}>
          <dt className="type-label text-muted-foreground">Balance now</dt>
          <dd className="flex flex-col gap-1.5 tabular-nums">
            <span className="type-figure">{money(view.balance)}</span>
            <span className="type-label text-muted-foreground">{noTrades ? "No trades yet: the base balance." : view.empty ? "From your closed trades, payouts and resets." : "% limits are of the base balance."}</span>
          </dd>
          {view.open ? (
            <dd className="type-label tabular-nums text-muted-foreground">
              Equity {money(view.open.equity)}, with the open P&amp;L you typed ({hidden ? MASK : formatMoney(view.open.entry.pnl, CURRENCY_SYMBOL[currency])}).
            </dd>
          ) : null}
        </div>
        {target ? (
          <div className="flex flex-col gap-1.5">
            <dt className="type-label text-muted-foreground">Profit target</dt>
            <dd className="flex flex-col gap-1.5">
              <span className="type-figure tabular-nums">{money(target.balance)}</span>
              <span aria-hidden className="h-1.5 w-full overflow-hidden rounded-full bg-raised ring-1 ring-[var(--control-border)] ring-inset">
                {hidden ? null : <span className={cn("block h-full rounded-full", target.reached ? "bg-laurel" : "bg-moonlight")} style={{ width: `${Math.min(100, Math.max(0, target.progress * 100))}%` }} />}
              </span>
              <span className="type-label text-muted-foreground tabular-nums">
                {target.reached ? "Reached" : hidden ? "In progress" : `${Math.max(0, Math.round(target.progress * 100))}% of the way from ${money(target.start)}`}
              </span>
            </dd>
          </div>
        ) : null}
        {daily ? (
          <div className="flex flex-col gap-1.5">
            <dt className="type-label text-muted-foreground">Daily loss floor</dt>
            <dd className="flex flex-col gap-1.5">
              <span className="flex flex-wrap items-center gap-2">
                <span className="type-figure tabular-nums">{daily.floor === null ? "—" : money(daily.floor)}</span>
                <StateChip state={daily.state} asksOpen={view.openAsks.length > 0} />
              </span>
              <span className="type-label text-muted-foreground tabular-nums">
                {daily.room === null || hideToday ? "" : roomText(daily.room, daily.roomR, daily.estimate)}
                {/* The firm's day only means something once the account is trading. */}
                {noTrades ? null : `${daily.room === null || hideToday ? "" : " · "}Firm's trading day began ${dayLabel(daily.firmDay)}, ${daily.resetTime} ${daily.resetZone.replaceAll("_", " ")}`}
              </span>
            </dd>
          </div>
        ) : null}
        {maxLoss ? (
          <div className="flex flex-col gap-1.5">
            <dt className="type-label text-muted-foreground">Max loss floor</dt>
            <dd className="flex flex-col gap-1.5">
              <span className="flex flex-wrap items-center gap-2">
                <span className="type-figure tabular-nums">{maxLoss.floor === null ? "—" : money(maxLoss.floor)}</span>
                <StateChip state={maxLoss.state} asksOpen={view.openAsks.length > 0} />
              </span>
              <span className="type-label text-muted-foreground tabular-nums">
                {maxLoss.room === null || hideToday ? "" : `${roomText(maxLoss.room, maxLoss.roomR, maxLoss.estimate)} · `}
                {maxLoss.kind === "static" ? "Fixed floor" : "Trailing floor"}
              </span>
            </dd>
          </div>
        ) : null}
        {tradingDays ? (
          <div className="flex flex-col gap-1.5">
            <dt className="type-label text-muted-foreground">Trading days</dt>
            <dd className="flex flex-col gap-1.5">
              <span className="type-figure tabular-nums">
                {tradingDays.done} {tradingDays.done === 1 ? "day" : "days"} · minimum {tradingDays.minimum}
              </span>
              <span className="type-label text-muted-foreground">{tradingDays.met ? "Minimum met" : `${tradingDays.minimum - tradingDays.done} more to go`}</span>
            </dd>
          </div>
        ) : null}
      </dl>
      {openControl ? <div className="border-t border-border pt-3">{openControl}</div> : null}
    </section>
  );
}
