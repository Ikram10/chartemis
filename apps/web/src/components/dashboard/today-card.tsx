"use client";

import { wallTime, type TradingSettings } from "@chartemis/core";
import { ArrowRight } from "lucide-react";
import Link from "next/link";
import type { Route } from "next";
import { useSyncExternalStore } from "react";
import { DashboardCard } from "@/components/dashboard/dashboard-card";
import { usePrivacy } from "@/components/settings/form-parts";
import type { SessionNow } from "@/components/shell/session-indicator";
import { rLeftText } from "@/lib/accounts/challenge";
import type { NewsLine } from "@/lib/calendar/events";
import { CURRENCY_SYMBOL } from "@/lib/accounts/model";
import { pct, todayView, type TodayAccount } from "@/lib/today/today";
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
  const view = todayView({ now: clock, settings, accounts });
  if (view.empty) return null;
  // R leads in R mode and in privacy (money hidden), as on the challenge card.
  const leadR = mode === "r" || hidden;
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
      definition="What you can still lose today on each account before its firm's loss limit, your risk per trade and the rules you have set. R left is rounded down; 1R is your risk per trade on the account's balance."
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
              Can still lose today
            </h3>
            <ul className="flex flex-wrap gap-x-10 gap-y-4">
              {view.buffers.map((b) => {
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
                return (
                  <li key={b.id} className="flex flex-col gap-1">
                    {accountLink(b.id, b.name)}
                    {b.money <= 0 ? (
                      <span className="type-card-title text-crimson">None · {b.binding === "daily" ? "daily" : "max"} loss limit hit</span>
                    ) : (
                      <span className="flex flex-wrap items-baseline gap-x-2 tabular-nums">
                        {/* Before the first trade this is the Dashboard's one hero figure. */}
                        <span className="type-kpi">{lead}</span>
                        {second ? <span className="type-body text-muted-foreground">{second}</span> : null}
                        <span className="sr-only">, the {b.binding === "daily" ? "daily" : "max"} loss limit comes first</span>
                      </span>
                    )}
                  </li>
                );
              })}
            </ul>
          </section>
        ) : null}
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
        {view.rules.length ? (
          <section aria-labelledby="today-rules" className="flex min-w-0 flex-1 flex-col gap-3">
            <h3 id="today-rules" className="type-label text-muted-foreground">
              Your rules today
            </h3>
            <ul className="grid grid-cols-1 gap-x-8 gap-y-1 sm:grid-cols-2">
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
