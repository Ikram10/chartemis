"use client";

import Link from "next/link";
import type { CSSProperties, ReactNode } from "react";
import { FIXTURE_TRADES } from "@/lab/fixtures";
import { grossIn } from "@/lab/dashboard-data";
import { LAB_NOW_UK } from "@/lab/start-my-day-data";
import type { LAB_NOW } from "@/components/dashboard/dashboard-page";
import { buttonVariants } from "@/components/ui/button";
import { SETUP_STATES } from "@/lab/app-shell-data";
import { LAB_TRADED_ACCOUNT } from "@/lab/app-shell-trades";
import { TODAY_UNGRADED, WEEK_EVENTS } from "@/lab/start-my-day-data";
import { tightestBuffer, todayView } from "@/lib/today/today";
import { CURRENCY_SYMBOL } from "@/lib/accounts/model";
import { rLeftText } from "@/lib/accounts/challenge";
import { formatMoney, useViewMode } from "@/lib/view-mode";


export function Today({ now }: { now: typeof LAB_NOW }) {
  const hidden = useViewMode((s) => s.mode === "privacy");
  const room = tightestBuffer(todayView({
    now, settings: SETUP_STATES.setUp.settings, accounts: [LAB_TRADED_ACCOUNT], tradesToday: FIXTURE_TRADES.filter(t => t.day === `${now.day} Nov`).length,
  }));
  const next = WEEK_EVENTS.find((e) => e.dayOfMonth > now.day ||
    (e.dayOfMonth === now.day && e.time > LAB_NOW_UK));
  return (
    <section className="card-surface premium-today" aria-label="Today">
      <Link href="/lab/app-shell/day">Today</Link>
      <span>Risk remaining <strong>{room?.r != null ? rLeftText(room.r) : "—"}
        {room && !hidden && " · " + formatMoney(Math.floor(room.money), CURRENCY_SYMBOL[room.currency], { signed: false, digits: 0 })}
      </strong></span>
      {next && <span>Next event <strong>{next.day} · {next.time} {next.currency} · {next.names[0]}</strong></span>}
      <Link href="/lab/grade" className={buttonVariants()}>Grade {TODAY_UNGRADED} {TODAY_UNGRADED === 1 ? "trade" : "trades"}</Link>
    </section>
  );
}

// Retain the shared KPI's exact gross amounts and accessible label.
export function Figures({ children }: { children: ReactNode }) {
  const { profit, loss } = grossIn("r");
  const total = profit + loss;
  return <div className="premium-figures" style={{ "--profit": total ? (100 * profit / total) + "%" : "0%" } as CSSProperties}>{children}</div>;
}
