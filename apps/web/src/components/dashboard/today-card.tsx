"use client";

import { PanelSkeleton } from "@/components/states";
import { wallTime, type TradingSettings } from "@chartemis/core";
import { ArrowRight, ChevronRight, Eye } from "lucide-react";
import Link from "@/components/ui/link";
import type { Route } from "next";
import { useSyncExternalStore } from "react";
import { OpenPnl, type OpenPnlActions } from "@/components/accounts/open-pnl";
import { DashboardCard } from "@/components/dashboard/dashboard-card";
import { InfoTip } from "@/components/info-tip";
import { RuleMarks } from "@/components/review/rule-marks";
import { usePrivacy } from "@/components/settings/form-parts";
import { usePremiumDashboard } from "@/components/shell/use-premium-design";
import type { SessionNow } from "@/components/shell/session-indicator";
import { rLeftText } from "@/lib/accounts/challenge";
import type { NewsLine } from "@/lib/calendar/events";
import { CURRENCY_SYMBOL, type Currency } from "@/lib/accounts/model";
import { byRoom, fullRiskRoom, pct, todayView, type KnownBuffer, type TodayAccount, type TodayBuffer, type TodayLimits } from "@/lib/today/today";
import { Unread } from "@/components/unread";
import { cn } from "@/lib/utils";
import { formatMoney, MASK, useViewMode } from "@/lib/view-mode";

function subscribe(listener: () => void) {
  const timer = setInterval(listener, 15_000);
  return () => clearInterval(timer);
}
const currentMinute = () => Math.floor(Date.now() / 60_000);

/** The live wall clock in a zone, a minute at a time; falls back to server `initialNow` during SSR. */
function useWallClock(zone: string, fixed?: SessionNow, initialNow?: SessionNow): SessionNow | null {
  const minute = useSyncExternalStore(subscribe, currentMinute, () => null);
  if (fixed) return fixed;
  return minute === null ? (initialNow ?? null) : wallTime(new Date(minute * 60_000), zone);
}

const LIMIT_LABEL = { daily: "Daily loss", max: "Max loss", own: "Your daily stop" } as const;
const LIMIT_NAME = { daily: "the daily loss limit", max: "the max loss limit", own: "your daily stop" } as const;

type Known = KnownBuffer;

/**
 * Every loss limit on one account (V1.1 P0-7), behind "All limits": the firm's daily and max loss and
 * your own daily stop. Money is masked in privacy; R stays (Q49). R first in R mode and privacy.
 */
function LimitList({ limits, currency, hidden, leadR }: { limits: TodayLimits; currency: Currency; hidden: boolean; leadR: boolean }) {
  // Whole units, rounded down so a room is never overstated (ux-review).
  const money = (v: number) => (hidden ? MASK : formatMoney(Math.floor(v + 1e-9), CURRENCY_SYMBOL[currency], { signed: false, digits: 0 }));
  const rows = (["daily", "max", "own"] as const).flatMap((key) => {
    const room = limits[key];
    if (!room) return [];
    if (room.hit || room.money <= 0) return [{ key, value: "Limit hit", hit: true }];
    const r = room.r === null ? null : rLeftText(room.r);
    // A floor that trails an assumed high may sit lower than the firm's: say "up to" (P0-5).
    return [{ key, value: `${room.estimate ? "Up to " : ""}${r === null ? money(room.money) : leadR ? `${r} · ${money(room.money)}` : `${money(room.money)} · ${r}`} left`, hit: false }];
  });
  return (
    <dl className="grid grid-cols-[auto_1fr] items-baseline gap-x-4 gap-y-1">
      {rows.map((row) => (
        <div key={row.key} className="contents">
          <dt className="type-label text-muted-foreground">{LIMIT_LABEL[row.key]}</dt>
          <dd className={`type-body tabular-nums ${row.hit ? "text-crimson" : ""}`}>{row.value}</dd>
        </div>
      ))}
    </dl>
  );
}

/**
 * Today (3R-iv; ux-review §6.4; simplified by Ikram, 5 Dec 2026): the pre-session glance. What you can
 * still lose today (the one hero, with every loss limit one click away), your risk per trade, the
 * trades left, the next session, and news and grading only when there is any. The profit target and
 * trading days stay on the challenge cards; your rules stay in Settings.
 */
export function TodayCard({
  settings,
  accounts,
  now,
  initialNow,
  links,
  toGrade = null,
  news = null,
  tradesToday = null,
  id = "today",
  limitsOpen = false,
  blocks: blocksIn,
  openActions,
  openNowMs,
  watch = null,
  sections = false,
  newsUnchecked = false,
}: {
  settings: TradingSettings | null;
  accounts: readonly TodayAccount[];
  /** The lab's fixed clock; the app follows the live time in your zone. */
  now?: SessionNow;
  /** Server-rendered initial wall clock to eliminate SSR skeleton flash before client hydration (P1-10). */
  initialNow?: SessionNow;
  /** Where accounts live ("/settings/accounts" or the lab's). A string, so a server page can pass it. */
  links: { readonly accounts: string };
  /** Closed live trades waiting to be graded, and where the queue is (4C-ii); none = nothing shown. */
  toGrade?: { readonly count: number; readonly href: string } | null;
  /** Today's releases under your news rules (4D-ii); null or none today = nothing shown. */
  news?: { readonly lines: readonly NewsLine[]; readonly href: string } | null;
  /** Your trades opened today on Today's accounts (Q145), for Trades per day (P0-7); null = not known, nothing shown. */
  tradesToday?: number | null;
  /** The card's id, for a lab page with more than one card. */
  id?: string;
  /** Open All limits at first (the lab's states page). */
  limitsOpen?: boolean;
  /** Sessions your news rules block today, when the news isn't shown on the card (the Today page has its calendar). */
  blocks?: readonly { readonly session: string; readonly name: string }[];
  /** Saving open P&L for equity-based limits (P0-5); the lab passes none, so nothing is kept. */
  openActions?: OpenPnlActions;
  /** The lab's fixed instant, for the age of a typed open P&L. */
  openNowMs?: number;
  /** The rule to watch from last week's review (audit P1-2), with how it is going this week; null = none picked, "unread" when it couldn't be read. */
  watch?: { readonly text: string; readonly model: string; readonly line: string; readonly marks?: readonly ("met" | "missed")[]; readonly href: string } | "unread" | null;
  /** The Today page's design (S7): room, risk with trades left, and the rule to watch as divided groups. */
  sections?: boolean;
  /** No release calendar is loaded: say so, since the page then shows no calendar and silence could read as no news. */
  newsUnchecked?: boolean;
}) {
  const zone = settings?.timeZone ?? Intl.DateTimeFormat().resolvedOptions().timeZone;
  const clock = useWallClock(zone, now, initialNow);
  const hidden = usePrivacy();
  const mode = useViewMode((s) => s.mode);
  const preview = usePremiumDashboard();
  const grouped = sections && preview;
  // Whether there is anything to show doesn't depend on the time (only the next session does, and
  // that needs saved sessions), so a day-one Dashboard draws no placeholder that then vanishes.
  const probe = todayView({ now: now ?? { year: 2026, month: 1, day: 1, hour: 0, minute: 0 }, settings, accounts });
  if (probe.empty && !settings?.sessions.length && !newsUnchecked) return null;
  if (!clock) return <PanelSkeleton className="h-40" />;
  const blocks = blocksIn ?? (news?.lines ?? []).flatMap((l) => (l.blocks ? [{ session: l.blocks, name: l.name }] : []));
  const view = todayView({ now: clock, settings, accounts, tradesToday, blocks });
  if (view.empty && !newsUnchecked) return null;
  // R leads in R mode and in privacy (money hidden), as on the challenge card.
  const leadR = mode === "r" || hidden;
  const known = view.buffers.filter((b): b is Known => b.state === "known").sort(byRoom);
  const hero = known[0] ?? null;
  const others: TodayBuffer[] = [...known.slice(1), ...view.buffers.filter((b) => b.state !== "known")];
  // Every account's loss room is gone: no trade is left today, whatever the count says (ux-review).
  const allHit = known.length > 0 && known.length === view.buffers.length && known.every((b) => b.money <= 0);
  const newsLines = news?.lines.length ? news : null;
  // Whole units, rounded down so what is left is never overstated, as under All limits (ui-reviewer).
  const moneyOf = (b: Known) => (hidden ? MASK : formatMoney(Math.floor(b.money + 1e-9), CURRENCY_SYMBOL[b.currency], { signed: false, digits: 0 }));
  const accountLink = (id: string, name: string, className = "type-label text-muted-foreground") => (
    <Link href={`${links.accounts}/${id}` as Route} className={`${className} max-w-full truncate underline-offset-4 pointer-coarse:-my-3 pointer-coarse:py-3 hover:text-foreground hover:underline`}>
      {name}
    </Link>
  );
  // 1R differs by account balance, so it is shown beside Risk per trade only with one account (ui-reviewer).
  const oneR = known.length === 1 && view.buffers.length === 1 ? hero!.oneR : null;
  const fullRoom = fullRiskRoom(view);
  // Open P&L for an account whose firm limit is measured from equity (P0-5).
  const openControl = (b: TodayBuffer) =>
    b.open && b.open.asks.length ? <OpenPnl accountId={b.id} accountName={b.name} currency={b.currency} zone={zone} asks={b.open.asks} entry={b.open.entry?.entry ?? null} actions={openActions} nowMs={openNowMs} /> : null;

  return (
    <DashboardCard
      id={id}
      title={grouped ? "Risk today" : `Today · ${view.date}`}
      className="@container"
      definitionLabel={grouped ? "What is Risk today?" : "What is Today?"}
      definition="What you can still lose today before the tightest of your loss limits (the firm's daily and max loss, and your own daily stop), with the others under All limits; your risk per trade; and the trades left today. R left is rounded down; 1R is your risk per trade on the account's balance."
      aside={
        view.nextOpen || view.blocked || toGrade?.count ? (
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
            {toGrade?.count ? (
              <Link href={toGrade.href as Route} className="type-label rounded-sm font-medium tabular-nums underline underline-offset-4 outline-none focus-visible:ring-2 focus-visible:ring-ring">
                {toGrade.count} {toGrade.count === 1 ? "trade" : "trades"} to grade
              </Link>
            ) : null}
            {/* A session your news rules block today is named, never offered as the next open (ux-reviewer). */}
            {view.blocked ? <p className="type-label text-warn">{view.blocked}</p> : null}
            {view.nextOpen ? <p className="type-label tabular-nums text-muted-foreground">{view.nextOpen}</p> : null}
          </div>
        ) : null
      }
    >
      {/* Two columns once the card itself is wide enough (a container query: it also sits in Today's narrow column): the hero on the left, the facts on the right; news below. */}
      <div className={cn("grid grid-cols-1 gap-x-12", grouped ? "gap-y-4" : "gap-y-5 @xl:grid-cols-[minmax(0,1fr)_auto]")}>
        {view.buffers.length ? (
          <section aria-label="Can still lose today" className="flex flex-col gap-2">
            {hero ? (
              <>
                {accountLink(hero.id, hero.name)}
                {hero.money <= 0 ? (
                  <span className="type-card-title text-crimson">Stop for today · {LIMIT_NAME[hero.binding]} is hit</span>
                ) : (
                  (() => {
                    const r = hero.r === null ? null : rLeftText(hero.r);
                    const estimate = hero.limits[hero.binding]?.estimate ?? false;
                    const lead = leadR && r ? r : moneyOf(hero);
                    const second = leadR && r ? moneyOf(hero) : r;
                    return (
                      <span className="flex flex-col gap-0.5">
                        <span className="flex flex-wrap items-baseline gap-x-2 tabular-nums">
                          {/* Before the first trade this is the Dashboard's one hero figure. */}
                          <span className="type-kpi">{lead}</span>
                          {second ? <span className="type-body text-muted-foreground">{second}</span> : null}
                        </span>
                        <span className="type-label text-muted-foreground">
                          {estimate ? `Can still lose up to this today, before ${LIMIT_NAME[hero.binding]}. Its highest equity isn't entered.` : `Can still lose today, before ${LIMIT_NAME[hero.binding]}`}
                        </span>
                        {/* With no settings yet, Getting started has the step, so it isn't asked for twice. */}
                        {leadR && hero.r === null && settings ? <span className="type-label text-muted-foreground">No R: Risk per trade is off</span> : null}
                      </span>
                    );
                  })()
                )}
                {openControl(hero)}
                <details className="group" open={limitsOpen || undefined}>
                  <summary className="inline-flex cursor-pointer list-none items-center gap-1 rounded-sm type-label text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring [&::-webkit-details-marker]:hidden">
                    <ChevronRight aria-hidden strokeWidth={1.5} className="size-3.5 transition-transform group-open:rotate-90" />
                    All limits
                  </summary>
                  <div className="mt-2">
                    <LimitList limits={hero.limits} currency={hero.currency} hidden={hidden} leadR={leadR} />
                  </div>
                </details>
              </>
            ) : null}
            {others.length ? (
              // One line per other account, so the card keeps one hero (Ikram, 5 Dec 2026).
              <ul className="flex flex-col gap-1">
                {others.map((b) => (
                  <li key={b.id} className="type-body flex flex-wrap items-baseline gap-x-2 tabular-nums">
                    {accountLink(b.id, b.name, "type-body text-foreground")}
                    {b.state === "needs-equity" ? (
                      <span className="text-muted-foreground">{b.open.asks.length ? "its limit uses equity" : "can't show: its limit uses live equity (not tracked yet)"}</span>
                    ) : b.money <= 0 ? (
                      <span className="text-crimson">stop for today · {LIMIT_NAME[b.binding]} is hit</span>
                    ) : (
                      <span className="text-muted-foreground">
                        {b.limits[b.binding]?.estimate ? "up to " : ""}
                        {b.r === null ? moneyOf(b) : leadR ? `${rLeftText(b.r)} · ${moneyOf(b)}` : `${moneyOf(b)} · ${rLeftText(b.r)}`} left
                        {` before ${LIMIT_NAME[b.binding]}`}
                        {b.oneR !== null ? ` · 1R ${hidden ? MASK : formatMoney(b.oneR, CURRENCY_SYMBOL[b.currency], { signed: false, digits: 0 })}` : ""}
                      </span>
                    )}
                    {b.open?.asks.length ? <span className={b.state === "needs-equity" && !b.open.entry ? "" : "basis-full"}>{openControl(b)}</span> : null}
                  </li>
                ))}
              </ul>
            ) : null}
          </section>
        ) : null}
        {view.risk || view.tradesLeft || watch ? (
          <dl data-today-groups={grouped || undefined} className={grouped ? "grid grid-cols-2 gap-x-6 gap-y-4 border-t border-hairline pt-4" : "flex flex-wrap content-start gap-x-10 gap-y-3"}>
            {/* Not set: Getting started (or Settings) has the step, so it isn't asked for twice here. */}
            {view.risk ? (
              <div className="flex flex-col gap-1">
                <dt className="type-label text-muted-foreground">Risk per trade</dt>
                <dd className="flex flex-wrap items-center gap-x-2 tabular-nums">
                  {view.risk.perTrade !== null ? <span className="type-card-title">{pct(view.risk.perTrade)}</span> : <span className="type-body text-muted-foreground">Off</span>}
                  {view.risk.perTrade !== null && oneR !== null ? (
                    <span className="type-body text-muted-foreground">1R {hidden ? MASK : formatMoney(oneR, CURRENCY_SYMBOL[hero!.currency], { signed: false, digits: 0 })}</span>
                  ) : null}
                  {view.risk.discretionary !== null ? <InfoTip label="Discretionary risk" text={`Discretionary trades: ${pct(view.risk.discretionary)}.`} /> : null}
                </dd>
              </div>
            ) : null}
            {view.tradesLeft ? (
              <div className="flex flex-col gap-1">
                <dt className="type-label text-muted-foreground">Trades left today</dt>
                <dd className="flex flex-wrap items-center gap-x-2 tabular-nums">
                  {allHit ? (
                    <span className="type-card-title">None · loss limit hit</span>
                  ) : view.tradesLeft.left > 0 ? (
                    <span className="type-card-title">
                      {view.tradesLeft.left} of {view.tradesLeft.max} left
                    </span>
                  ) : view.tradesLeft.taken > view.tradesLeft.max ? (
                    // Q19: crimson only for a limit broken, not for reaching it.
                    <span className="type-card-title text-crimson">
                      None left · {view.tradesLeft.taken - view.tradesLeft.max} over
                    </span>
                  ) : (
                    <span className="type-card-title">None left</span>
                  )}
                  {/* No live sync: the count follows the trades in Chartemis (ux-review). */}
                  <InfoTip
                    label="About trades left"
                    text={`${view.tradesLeft.taken} of ${view.tradesLeft.max} taken, counted from trades logged today on all your live accounts.`}
                  />
                  {/* The count can outrun the loss room: say how many still fit at full risk (V1.2 P2-c). */}
                  {!allHit && fullRoom !== null ? (
                    <span className="type-label basis-full text-muted-foreground">{fullRoom === 0 ? "Room for none at full risk" : `Room for ${fullRoom} at full risk`}</span>
                  ) : null}
                </dd>
              </div>
            ) : null}
            {watch ? (
              <div className={cn("flex flex-col gap-1", grouped ? "col-span-2 border-t border-hairline pt-4" : "max-w-80 basis-full")}>
                <dt className="type-label text-muted-foreground">Rule to watch</dt>
                {watch === "unread" ? <dd><Unread what="Your rule" /></dd> : <dd className="flex flex-col gap-0.5">
                  <Link href={watch.href as Route} className="type-body inline-flex items-start gap-1.5 rounded-sm font-medium underline underline-offset-4 outline-none focus-visible:ring-2 focus-visible:ring-ring">
                    <Eye aria-hidden strokeWidth={1.5} className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
                    {watch.text}
                  </Link>
                  <span className="type-label flex flex-wrap items-center gap-x-2 gap-y-1 tabular-nums text-muted-foreground">
                    {watch.marks?.length ? <RuleMarks marks={watch.marks} /> : null}
                    <span>
                      {watch.model} · {watch.line}
                    </span>
                  </span>
                </dd>}
              </div>
            ) : null}
          </dl>
        ) : null}
        {newsUnchecked ? <p className="type-label border-hairline text-muted-foreground not-first:border-t not-first:pt-4 @xl:col-span-2">No release calendar yet: check today&apos;s news yourself.</p> : null}
        {newsLines ? (
          <section aria-labelledby={`${id}-news`} className="flex flex-col gap-2 border-t border-border pt-4 @xl:col-span-2">
            <div className="flex flex-wrap items-baseline justify-between gap-3">
              <h3 id={`${id}-news`} className="type-label text-muted-foreground">
                News today
              </h3>
              <Link
                href={newsLines.href as Route}
                className="type-label inline-flex items-center gap-1 rounded-sm text-foreground underline underline-offset-4 outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                This week&apos;s calendar <ArrowRight aria-hidden strokeWidth={2} className="size-3.5" />
              </Link>
            </div>
            <ul className="flex flex-col gap-1">
              {newsLines.lines.map((l) => (
                <li key={l.key} className="type-body flex flex-wrap items-baseline gap-x-2 tabular-nums">
                  <span className="text-muted-foreground">{l.times}</span>
                  <span className="font-medium">{l.name}</span>
                  {l.text ? <span className={l.tone === "rule" ? "text-warn" : l.tone === "warning" ? "text-moonlight" : "text-muted-foreground"}>{l.text}</span> : null}
                </li>
              ))}
            </ul>
          </section>
        ) : null}
      </div>
    </DashboardCard>
  );
}
