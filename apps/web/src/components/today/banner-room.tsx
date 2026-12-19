"use client";

import { OctagonAlert } from "lucide-react";
import { useSyncExternalStore } from "react";
import { usePrivacy } from "@/components/settings/form-parts";
import { rLeftText } from "@/lib/accounts/challenge";
import { OPEN_STALE_MINUTES } from "@/lib/accounts/open-equity";
import { CURRENCY_SYMBOL } from "@/lib/accounts/model";
import { BINDING_WORDS, type KnownBuffer } from "@/lib/today/today";
import { formatMoney, MASK, useViewMode } from "@/lib/view-mode";

function subscribe(listener: () => void) {
  const timer = setInterval(listener, 30_000);
  return () => clearInterval(timer);
}
const minuteNow = () => Math.floor(Date.now() / 60_000);

/**
 * When the room rests on open P&L typed by hand (P0-5), it is only as good as that figure (Codex trader
 * review W1, Ikram 12 Dec 2026): "as of 10:42", and once it is older than OPEN_STALE_MINUTES, how old.
 * Null when the binding limit is your own daily stop (realised only) or nothing was typed.
 */
export function openAsOf(room: KnownBuffer, minute: number | null, timeZone?: string): { time: string; age: number | null } | null {
  const entry = room.binding === "own" ? null : room.open?.entry?.entry ?? null;
  if (!entry) return null;
  const at = Date.parse(entry.at);
  if (!Number.isFinite(at)) return null;
  const time = new Date(at).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", timeZone });
  const age = minute === null ? null : Math.max(0, minute - Math.floor(at / 60_000));
  return { time, age: age !== null && age >= OPEN_STALE_MINUTES ? age : null };
}

/**
 * The room left today in the Dashboard's Today banner (audit 9 Dec 2026, P0-3): the Today card's hero,
 * kept in view once the card moves below the charts. R leads in R mode and in privacy (money hidden, Q49);
 * money is rounded down, so what is left is never overstated. Names the account when there are several.
 */
export function BannerRoom({
  room,
  account,
  timeZone,
  nowMs,
  compact = false,
}: {
  room: KnownBuffer;
  account: string | null;
  timeZone?: string;
  /** The lab's fixed clock. */
  nowMs?: number;
  /** V4A lab preview compact Today strip phrasing. */
  compact?: boolean;
}) {
  const mode = useViewMode((s) => s.mode);
  // The client's minute, after hydration only, so the server and first paint agree.
  const liveMinute = useSyncExternalStore(subscribe, minuteNow, () => null);
  const asOf = openAsOf(room, nowMs === undefined ? liveMinute : Math.floor(nowMs / 60_000), timeZone);
  const freshness = asOf ? (
    <span className="tabular-nums">
      · open P&amp;L as of {asOf.time}
      {asOf.age !== null ? <span className="text-warn ml-1.5 inline-flex items-center">{asOf.age} min old: update it on Today</span> : null}
    </span>
  ) : null;
  // A floor that trails a high that wasn't typed may sit lower than the firm's: the room is a ceiling (P0-5).
  const upTo = room.limits[room.binding]?.estimate ?? false;
  const hidden = usePrivacy();
  const on = account ? ` on ${account}` : "";
  if (room.money <= 0) {
    return (
      <p className="type-label flex items-start gap-1.5 font-medium">
        <OctagonAlert aria-hidden strokeWidth={2} className="mt-0.5 size-3.5 shrink-0 text-crimson" />
        <span>
          Nothing left today{on}: {BINDING_WORDS[room.binding]} is hit{freshness && " "}{freshness}
        </span>
      </p>
    );
  }
  const money = hidden ? MASK : formatMoney(Math.floor(room.money + 1e-9), CURRENCY_SYMBOL[room.currency], { signed: false, digits: 0 });
  const r = room.r === null ? null : rLeftText(room.r);
  const leadR = (mode === "r" || hidden) && r !== null;
  return (
    <p className="type-label flex flex-wrap items-baseline gap-x-1.5 text-muted-foreground">
      <span>{compact ? `Risk remaining${on}` : `Can still lose today${on}`}</span>
      {upTo ? <span>up to</span> : null}
      <span className="type-body font-semibold tabular-nums text-foreground">{leadR ? r : money}</span>
      {r !== null ? <span className="tabular-nums">· {leadR ? money : r}</span> : null}
      <span>before {BINDING_WORDS[room.binding]}</span>
      {freshness}
    </p>
  );
}
