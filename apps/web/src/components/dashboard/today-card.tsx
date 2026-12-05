"use client";

import { wallTime, type TradingSettings } from "@chartemis/core";
import { ArrowRight } from "lucide-react";
import Link from "next/link";
import type { Route } from "next";
import { useSyncExternalStore } from "react";
import { DashboardCard } from "@/components/dashboard/dashboard-card";
import { usePrivacy } from "@/components/settings/form-parts";
import type { SessionNow } from "@/components/shell/session-indicator";
import { rLeftText, rToGoText } from "@/lib/accounts/challenge";
import type { NewsLine } from "@/lib/calendar/events";
import { CURRENCY_SYMBOL, type Currency } from "@/lib/accounts/model";
import { pct, todayView, type TodayAccount, type TodayBinding, type TodayLimits } from "@/lib/today/today";
import { formatMoney, MASK, useViewMode } from "@/lib/view-mode";

function subscribe(listener: () => void) {
  const timer = setInterval(listener, 15_000);
  return () => clearInterval(timer);
}
const currentMinute = () => Math.floor(Date.now() / 60_000);

/** The live wall clock in a zone, a minute at a time; null until the browser knows the time. */
function useWallClock(zone: string, fixed?: SessionNow): SessionNow | null {
  const minute = useSyncExternalStore(subscribe, currentMinute, () => null);
  if (fixed) return fixed;
  return minute === null ? null : wallTime(new Date(minute * 60_000), zone);
}

const LIMIT_LABEL = { daily: "Daily loss", max: "Max loss", own: "Your daily stop" } as const;

/**
 * Every limit on one account (V1.1 P0-7): the firm's daily and max loss room, your own daily stop,
 * the target still to go and trading days. Money is masked in privacy; R stays (Q49). In R mode and
 * privacy R comes first, as in the hero. The limit that comes first holds the hero's figures, so its
 * row only names it (ui-reviewer).
 */
function LimitList({ limits, currency, binding, hidden, leadR }: { limits: TodayLimits; currency: Currency; binding: TodayBinding | null; hidden: boolean; leadR: boolean }) {
  // Whole units, rounded so a room is never overstated and a distance never understated (ux-review).
  const money = (v: number, round: (x: number) => number = Math.floor) => (hidden ? MASK : formatMoney(round(v + (round === Math.floor ? 1e-9 : -1e-9)), CURRENCY_SYMBOL[currency], { signed: false, digits: 0 }));
  const pair = (m: string, r: string | null, word: string) => `${r === null ? m : leadR ? `${r} · ${m}` : `${m} · ${r}`} ${word}`;
  const rows: { key: string; label: string; value: string; tone?: "hit" | "done" | "muted" }[] = [];
  for (const key of ["daily", "max", "own"] as const) {
    const room = limits[key];
    if (!room) continue;
    if (room.hit || room.money <= 0) rows.push({ key, label: LIMIT_LABEL[key], value: "Limit hit", tone: "hit" });
    else if (binding === key) rows.push({ key, label: LIMIT_LABEL[key], value: "Comes first: the figure above", tone: "muted" });
    else rows.push({ key, label: LIMIT_LABEL[key], value: pair(money(room.money), room.r === null ? null : rLeftText(room.r), "left") });
  }
  if (limits.target)
    rows.push(
      limits.target.reached
        ? { key: "target", label: "Profit target", value: "Reached", tone: "done" }
        : { key: "target", label: "Profit target", value: pair(money(limits.target.money, Math.ceil), limits.target.r === null ? null : rToGoText(limits.target.r), "to go") },
    );
  if (limits.days)
    rows.push(
      limits.days.met
        ? { key: "days", label: "Trading days", value: `${limits.days.done} ${limits.days.done === 1 ? "day" : "days"} · minimum ${limits.days.minimum} met`, tone: "done" }
        : { key: "days", label: "Trading days", value: `${limits.days.done} ${limits.days.done === 1 ? "day" : "days"} · minimum ${limits.days.minimum}` },
    );
  if (!rows.length) return null;
  return (
    <dl className="grid grid-cols-[auto_1fr] items-baseline gap-x-4 gap-y-1">
      {rows.map((row) => (
        <div key={row.key} className="contents">
          <dt className="type-label text-muted-foreground">{row.label}</dt>
          <dd className={`type-body tabular-nums ${row.tone === "hit" ? "text-crimson" : row.tone === "done" ? "text-laurel" : row.tone === "muted" ? "text-muted-foreground" : ""}`}>{row.value}</dd>
        </div>
      ))}
    </dl>
  );
}

/**
 * Today (3R-iv; ux-review §6.4): the pre-session glance. What each account can still lose today,
 * your risk per trade, the next session and your rules in force. Only what is real now is shown
 * (Ikram, 26 Nov); with nothing set, the card is left out and Getting started leads.
 */
export function TodayCard({
  settings,
  accounts,
  now,
  links,
  toGrade = null,
  news = null,
  tradesToday = null,
}: {
  settings: TradingSettings | null;
  accounts: readonly TodayAccount[];
  /** The lab's fixed clock; the app follows the live time in your zone. */
  now?: SessionNow;
  /** Where accounts live ("/settings/accounts" or the lab's). A string, so a server page can pass it. */
  links: { readonly accounts: string };
  /** Closed live trades waiting to be graded, and where the queue is (4C-ii); none = nothing shown. */
  toGrade?: { readonly count: number; readonly href: string } | null;
  /** Today's releases under your news rules (4D-ii); null = the calendar isn't available, nothing shown. */
  news?: { readonly lines: readonly NewsLine[]; readonly href: string } | null;
  /** Your trades opened today on Today's accounts (Q145), for Trades per day (P0-7); null = not known, nothing shown. */
  tradesToday?: number | null;
}) {
  const zone = settings?.timeZone ?? Intl.DateTimeFormat().resolvedOptions().timeZone;
  const clock = useWallClock(zone, now);
  const hidden = usePrivacy();
  const mode = useViewMode((s) => s.mode);
  // Whether there is anything to show doesn't depend on the time (only the next session does, and
  // that needs saved sessions), so a day-one Dashboard draws no placeholder that then vanishes.
  const probe = todayView({ now: now ?? { year: 2026, month: 1, day: 1, hour: 0, minute: 0 }, settings, accounts });
  if (probe.empty && !settings?.sessions.length) return null;
  if (!clock) return <div aria-hidden className="card-surface h-40" />;
  const view = todayView({ now: clock, settings, accounts, tradesToday });
  if (view.empty) return null;
  // R leads in R mode and in privacy (money hidden), as on the challenge card.
  const leadR = mode === "r" || hidden;
  // Every account's loss room is gone: no trade is left today, whatever the count says (ux-review).
  const allHit = view.buffers.length > 0 && view.buffers.every((b) => b.state === "known" && b.money <= 0);
  const accountLink = (id: string, name: string) => (
    <Link href={`${links.accounts}/${id}` as Route} className="type-label max-w-full truncate text-muted-foreground underline-offset-4 hover:text-foreground hover:underline">
      {name}
    </Link>
  );

  return (
    <DashboardCard
      id="today"
      title={`Today · ${view.date}`}
      definitionLabel="What is Today?"
      definition="What you can still lose today on each account before its firm's loss limit, every other limit (max loss, your own daily stop, profit target, trading days), the trades left under your Trades per day (counted on all your live accounts), your risk per trade and the rules you have set. R left is rounded down and R to go rounded up; 1R is your risk per trade on the account's balance."
      aside={
        view.nextOpen || toGrade?.count ? (
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
            {toGrade?.count ? (
              <Link href={toGrade.href as Route} className="type-label rounded-sm font-medium tabular-nums underline underline-offset-4 outline-none focus-visible:ring-2 focus-visible:ring-ring">
                {toGrade.count} {toGrade.count === 1 ? "trade" : "trades"} to grade
              </Link>
            ) : null}
            {view.nextOpen ? <p className="type-label tabular-nums text-muted-foreground">{view.nextOpen}</p> : null}
          </div>
        ) : null
      }
    >
      <div className="flex flex-wrap gap-x-12 gap-y-6">
        {view.buffers.length ? (
          <section aria-labelledby="today-buffers" className="flex flex-col gap-3">
            <h3 id="today-buffers" className="type-label text-muted-foreground">
              Your limits
            </h3>
            <ul className="flex flex-wrap gap-x-10 gap-y-4">
              {view.buffers.map((b) => {
                if (b.state === "limits")
                  return (
                    <li key={b.id} className="flex flex-col gap-2">
                      {accountLink(b.id, b.name)}
                      <span className="type-body text-muted-foreground">No firm loss limit</span>
                      <LimitList limits={b.limits} currency={b.currency} binding={null} hidden={hidden} leadR={leadR} />
                    </li>
                  );
                if (b.state === "needs-equity")
                  return (
                    <li key={b.id} className="flex max-w-64 flex-col gap-1">
                      {accountLink(b.id, b.name)}
                      <span className="type-body text-muted-foreground">Needs live equity (open-position prices), not tracked yet.</span>
                    </li>
                  );
                const money = hidden ? MASK : formatMoney(b.money, CURRENCY_SYMBOL[b.currency], { signed: false });
                const r = b.r === null ? null : rLeftText(b.r);
                // As on the challenge card: R first in R mode and privacy; else money, then "≈ R at X% risk".
                const lead = leadR && r ? r : money;
                const atRisk = view.risk?.perTrade != null ? ` at ${pct(view.risk.perTrade)} risk` : "";
                const second = leadR && r ? money : r ? `≈ ${r}${atRisk}` : null;
                const limitName = b.binding === "own" ? "your daily stop" : b.binding === "daily" ? "the daily loss limit" : "the max loss limit";
                return (
                  <li key={b.id} className="flex flex-col gap-2">
                    {accountLink(b.id, b.name)}
                    {b.money <= 0 ? (
                      <span className="type-card-title text-crimson">None · {limitName} is hit</span>
                    ) : (
                      <span className="flex flex-col gap-0.5">
                        <span className="flex flex-wrap items-baseline gap-x-2 tabular-nums">
                          {/* Before the first trade this is the Dashboard's one hero figure. */}
                          <span className="type-kpi">{lead}</span>
                          {second ? <span className="type-body text-muted-foreground">{second}</span> : null}
                        </span>
                        <span className="type-label text-muted-foreground">Can still lose today, before {limitName}</span>
                      </span>
                    )}
                    <LimitList limits={b.limits} currency={b.currency} binding={b.binding} hidden={hidden} leadR={leadR} />
                  </li>
                );
              })}
            </ul>
          </section>
        ) : null}
        {/* Risk and trades left share one column, so the rules keep their width (ui-reviewer). */}
        {view.risk || view.tradesLeft ? (
          <div className="flex flex-col gap-6">
            {/* Not set: Getting started (or Settings) has the step, so it isn't asked for twice here. */}
            {view.risk ? (
              <section aria-labelledby="today-risk" className="flex flex-col gap-3">
                <h3 id="today-risk" className="type-label text-muted-foreground">
                  Risk per trade
                </h3>
                <p className="flex flex-wrap items-baseline gap-x-2 tabular-nums">
                  {view.risk.perTrade !== null ? <span className="type-card-title">{pct(view.risk.perTrade)}</span> : <span className="type-body text-muted-foreground">Off</span>}
                  {view.risk.discretionary !== null ? <span className="type-body text-muted-foreground">discretionary {pct(view.risk.discretionary)}</span> : null}
                </p>
              </section>
            ) : null}
            {view.tradesLeft ? (
              <section aria-labelledby="today-trades-left" className="flex flex-col gap-3">
                <h3 id="today-trades-left" className="type-label text-muted-foreground">
                  Trades left today
                </h3>
                <p className="flex flex-wrap items-baseline gap-x-2 tabular-nums">
                  {allHit ? (
                    <span className="type-card-title">None · loss limit hit {view.buffers.length === 1 ? "on this account" : "on every account shown"}</span>
                  ) : view.tradesLeft.left > 0 ? (
                    <>
                      <span className="type-card-title">{view.tradesLeft.left} left</span>
                      <span className="type-body text-muted-foreground">
                        {view.tradesLeft.taken} of {view.tradesLeft.max} taken
                      </span>
                    </>
                  ) : view.tradesLeft.taken > view.tradesLeft.max ? (
                    // Q19: crimson only for a limit broken, not for reaching it.
                    <span className="type-card-title text-crimson">
                      None left · {view.tradesLeft.taken} of {view.tradesLeft.max} taken, {view.tradesLeft.taken - view.tradesLeft.max} over
                    </span>
                  ) : (
                    <span className="type-card-title">
                      None left · {view.tradesLeft.taken} of {view.tradesLeft.max} taken
                    </span>
                  )}
                </p>
                {/* No live sync: the count follows the trades in Chartemis (ux-review). */}
                <p className="type-label text-muted-foreground">From trades logged today on all your live accounts</p>
              </section>
            ) : null}
          </div>
        ) : null}
        {view.rules.length ? (
          // A real width to wrap on, and columns that follow its own width, so a narrow card never squeezes it (ui and ux reviewer blocker).
          <section aria-labelledby="today-rules" className="flex min-w-64 flex-1 basis-72 flex-col gap-3">
            <h3 id="today-rules" className="type-label text-muted-foreground">
              Your rules today
            </h3>
            <ul className="grid max-w-3xl grid-cols-[repeat(auto-fill,minmax(14rem,1fr))] gap-x-8 gap-y-1">
              {view.rules.map((rule) => (
                <li key={rule} className="type-body">
                  {rule}
                </li>
              ))}
            </ul>
          </section>
        ) : null}
        {news ? (
          // Its own row under a divider, so the buffers, risk and rules keep their row (ui-reviewer, 28 Nov).
          <section aria-labelledby="today-news" className="flex basis-full flex-col gap-3 border-t border-border pt-4">
            <div className="flex flex-wrap items-baseline justify-between gap-3">
              <h3 id="today-news" className="type-label text-muted-foreground">
                News today
              </h3>
              <Link
                href={news.href as Route}
                className="type-label inline-flex items-center gap-1 rounded-sm text-foreground underline underline-offset-4 outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                This week&apos;s calendar <ArrowRight aria-hidden strokeWidth={2} className="size-3.5" />
              </Link>
            </div>
            {news.lines.length ? (
              <ul className="flex flex-col gap-1">
                {news.lines.map((l) => (
                  <li key={l.key} className="type-body flex flex-wrap items-baseline gap-x-2 tabular-nums">
                    <span className="text-muted-foreground">{l.times}</span>
                    <span className="font-medium">{l.name}</span>
                    {l.text ? <span className={l.tone === "rule" ? "text-ochre" : l.tone === "warning" ? "text-moonlight" : "text-muted-foreground"}>{l.text}</span> : null}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="type-body text-muted-foreground">Nothing your news rules cover today</p>
            )}
          </section>
        ) : null}
      </div>
    </DashboardCard>
  );
}
