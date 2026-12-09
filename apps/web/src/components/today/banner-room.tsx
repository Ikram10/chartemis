"use client";

import { OctagonAlert } from "lucide-react";
import { usePrivacy } from "@/components/settings/form-parts";
import { rLeftText } from "@/lib/accounts/challenge";
import { CURRENCY_SYMBOL } from "@/lib/accounts/model";
import { BINDING_WORDS, type KnownBuffer } from "@/lib/today/today";
import { formatMoney, MASK, useViewMode } from "@/lib/view-mode";

/**
 * The room left today in the Dashboard's Today banner (audit 9 Dec 2026, P0-3): the Today card's hero,
 * kept in view once the card moves below the charts. R leads in R mode and in privacy (money hidden, Q49);
 * money is rounded down, so what is left is never overstated. Names the account when there are several.
 */
export function BannerRoom({ room, account }: { room: KnownBuffer; account: string | null }) {
  const mode = useViewMode((s) => s.mode);
  const hidden = usePrivacy();
  const on = account ? ` on ${account}` : "";
  if (room.money <= 0) {
    return (
      <p className="type-label flex items-start gap-1.5 font-medium">
        <OctagonAlert aria-hidden strokeWidth={2} className="mt-0.5 size-3.5 shrink-0 text-crimson" />
        <span>
          Nothing left today{on}: {BINDING_WORDS[room.binding]} is hit
        </span>
      </p>
    );
  }
  const money = hidden ? MASK : formatMoney(Math.floor(room.money + 1e-9), CURRENCY_SYMBOL[room.currency], { signed: false, digits: 0 });
  const r = room.r === null ? null : rLeftText(room.r);
  const leadR = (mode === "r" || hidden) && r !== null;
  return (
    <p className="type-label flex flex-wrap items-baseline gap-x-1.5 text-muted-foreground">
      <span>Can still lose today{on}</span>
      <span className="type-body font-semibold tabular-nums text-foreground">{leadR ? r : money}</span>
      {r !== null ? <span className="tabular-nums">· {leadR ? money : r}</span> : null}
      <span>before {BINDING_WORDS[room.binding]}</span>
    </p>
  );
}
