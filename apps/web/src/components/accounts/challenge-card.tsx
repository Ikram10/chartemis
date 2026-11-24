"use client";

import { useId } from "react";
import { usePrivacy } from "@/components/settings/form-parts";
import type { ChallengeView, FloorState } from "@/lib/accounts/challenge";
import { CURRENCY_SYMBOL, type Currency } from "@/lib/accounts/model";
import { cn } from "@/lib/utils";
import { formatMoney, MASK } from "@/lib/view-mode";

const dayLabel = (key: string) => new Date(`${key}T12:00:00Z`).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });

/** A floor's state as a chip. Crimson only for a limit hit (Q19); a warning is ochre; info is moonlight. */
function StateChip({ state }: { state: FloorState }) {
  if (state === "clear") return <span className="type-label text-muted-foreground">Clear</span>;
  const styles: Record<Exclude<FloorState, "clear">, { text: string; className: string }> = {
    hit: { text: "Limit hit", className: "bg-crimson/15 text-crimson" },
    "needs-equity": { text: "Needs live equity", className: "bg-moonlight/15 text-moonlight" },
    "limit-above-base": { text: "Limit above the base balance", className: "bg-ochre/15 text-ochre" },
  };
  const s = styles[state];
  return <span className={cn("type-label inline-flex h-6 items-center rounded-sm px-2 font-medium", s.className)}>{s.text}</span>;
}

/**
 * One account's firm limits on the Dashboard (feature-parity #35; Q94): profit target, today's
 * daily-loss floor, the max-loss floor and trading days. Money is in the account's currency and
 * hidden in privacy (Q49).
 */
export function ChallengeCard({ name, subtitle, currency, view, sample = false, noTrades = false }: { name: string; subtitle: string; currency: Currency; view: ChallengeView; sample?: boolean; noTrades?: boolean }) {
  const hidden = usePrivacy();
  const money = (v: number) => (hidden ? MASK : formatMoney(v, CURRENCY_SYMBOL[currency], { signed: false }));
  const headingId = useId();
  const { target, daily, maxLoss, tradingDays } = view;
  /** Room left above a floor, or how far past it the balance is. */
  const roomText = (room: number) => (room >= 0 ? `Room ${money(room)}` : `Over by ${money(-room)}`);

  return (
    <section aria-labelledby={headingId} className="card-surface flex flex-col gap-4 p-5">
      <header className="flex flex-wrap items-baseline justify-between gap-2">
        <div className="flex flex-col gap-0.5">
          <h2 id={headingId} className="type-card-title">
            {name}
          </h2>
          <p className="type-label text-muted-foreground">{subtitle}</p>
        </div>
        {sample ? <span className="type-label rounded-sm bg-raised px-2 py-0.5 text-muted-foreground">Sample</span> : null}
      </header>
      <dl className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div className="flex flex-col gap-1.5 border-t border-border pt-3 sm:col-span-2">
          <dt className="type-label text-muted-foreground">Balance the limits are measured from</dt>
          <dd className="type-body flex flex-wrap items-baseline gap-x-2 font-medium tabular-nums">
            {money(view.balance)}
            {noTrades ? <span className="type-label font-normal text-muted-foreground">No trades yet: the base balance.</span> : null}
          </dd>
        </div>
        {target ? (
          <div className="flex flex-col gap-1.5 border-t border-border pt-3">
            <dt className="type-label text-muted-foreground">Profit target</dt>
            <dd className="flex flex-col gap-1.5">
              <span className="type-body font-medium tabular-nums">{money(target.balance)}</span>
              <span aria-hidden className="h-1.5 w-full overflow-hidden rounded-full bg-raised">
                {hidden ? null : <span className={cn("block h-full rounded-full", target.reached ? "bg-laurel" : "bg-moonlight")} style={{ width: `${Math.min(100, Math.max(0, target.progress * 100))}%` }} />}
              </span>
              <span className="type-label text-muted-foreground tabular-nums">
                {target.reached ? "Reached" : hidden ? "In progress" : `${Math.max(0, Math.round(target.progress * 100))}% of the way from ${money(target.start)}`}
              </span>
            </dd>
          </div>
        ) : null}
        {daily ? (
          <div className="flex flex-col gap-1.5 border-t border-border pt-3">
            <dt className="type-label text-muted-foreground">Daily loss floor</dt>
            <dd className="flex flex-col gap-1.5">
              <span className="flex flex-wrap items-center justify-between gap-2">
                <span className="type-body font-medium tabular-nums">{daily.floor === null ? "—" : money(daily.floor)}</span>
                <StateChip state={daily.state} />
              </span>
              <span className="type-label text-muted-foreground tabular-nums">
                {daily.room === null ? "" : `${roomText(daily.room)} · `}
                Firm&apos;s trading day began {dayLabel(daily.firmDay)}, {daily.resetTime} {daily.resetZone.replaceAll("_", " ")}
              </span>
            </dd>
          </div>
        ) : null}
        {maxLoss ? (
          <div className="flex flex-col gap-1.5 border-t border-border pt-3">
            <dt className="type-label text-muted-foreground">Max loss floor</dt>
            <dd className="flex flex-col gap-1.5">
              <span className="flex flex-wrap items-center justify-between gap-2">
                <span className="type-body font-medium tabular-nums">{maxLoss.floor === null ? "—" : money(maxLoss.floor)}</span>
                <StateChip state={maxLoss.state} />
              </span>
              <span className="type-label text-muted-foreground tabular-nums">
                {maxLoss.room === null ? "" : `${roomText(maxLoss.room)} · `}
                {maxLoss.kind === "static" ? "Static" : "Trailing"}
              </span>
            </dd>
          </div>
        ) : null}
        {tradingDays ? (
          <div className="flex flex-col gap-1.5 border-t border-border pt-3">
            <dt className="type-label text-muted-foreground">Trading days</dt>
            <dd className="flex flex-col gap-1.5">
              <span className="type-body font-medium tabular-nums">
                {tradingDays.done} {tradingDays.done === 1 ? "day" : "days"} · minimum {tradingDays.minimum}
              </span>
              <span className="type-label text-muted-foreground">{tradingDays.met ? "Minimum met" : `${tradingDays.minimum - tradingDays.done} more to go`}</span>
            </dd>
          </div>
        ) : null}
      </dl>
    </section>
  );
}
