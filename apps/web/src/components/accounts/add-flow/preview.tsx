"use client";

import { useMemo } from "react";
import { ChallengeCard } from "@/components/accounts/challenge-card";
import { challengeView } from "@/lib/accounts/challenge";
import { leftToday } from "@/lib/today/today";
import { useFlow } from "./store";

/**
 * The live preview (wireframe §6.2): the account's challenge card on its first day, built from the
 * form as it is typed, with buffers in money and R. Before any trade the balance is the base
 * balance (Q94, Q96).
 */
export function FlowPreview() {
  const form = useFlow((s) => s.form);
  const maxRiskPct = useFlow((s) => s.maxRiskPct);
  const dailyStopPct = useFlow((s) => s.dailyStopPct);
  const types = useFlow((s) => s.types);
  const now = useFlow((s) => s.now);
  const view = useMemo(() => {
    const base = form.baseBalance > 0 ? form.baseBalance : form.initialBalance;
    if (!(base > 0)) return null;
    try {
      return challengeView({ account: { ...form, baseBalance: base }, balance: base, equity: base, dayStartBalance: base, highestBalance: base, tradingDays: 0, now: new Date(now), maxRiskPct });
    } catch {
      // A value still being typed (a % above 100, say) can't be drawn yet; the field shows why.
      return null;
    }
  }, [form, maxRiskPct, now]);
  const typeName = types.find((t) => t.id === form.typeId)?.name ?? "";
  const subtitle = [form.firm.trim(), typeName, form.currency].filter(Boolean).join(" · ");

  if (!view) return <div className="card-surface type-body p-5 text-muted-foreground">Choose a size to see the account&apos;s limits.</div>;
  if (view.empty && !leftToday(view, dailyStopPct))
    return (
      <div className="card-surface flex flex-col gap-1 p-5">
        <p className="type-card-title">{form.name.trim() || "New account"}</p>
        <p className="type-body text-muted-foreground">No firm rules: only your own risk rules apply.</p>
      </div>
    );
  return (
    <div className="flex flex-col gap-3">
      <ChallengeCard name={form.name.trim() || "New account"} subtitle={subtitle} currency={form.currency} view={view} dailyStopPct={dailyStopPct} noTrades />
      {view.empty ? <p className="type-label text-muted-foreground">No firm rules: only your own risk rules apply.</p> : null}
    </div>
  );
}
