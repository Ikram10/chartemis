import { wallTime } from "@chartemis/core";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { loadAccount, loadAccountTypes, loadBlueprints } from "@/lib/accounts/data";
import { isUuid } from "@/lib/accounts/mapping";
import { typeCategory } from "@/lib/accounts/blueprint-form";
import { emptyAccount } from "@/lib/accounts/model";
import { promoteInit } from "@/lib/accounts/promote";
import { loadForUser } from "@/lib/auth/user";
import { loadTradingSettings } from "@/lib/settings/data";
import { AppAddFlowProvider } from "./app-flow";

/** Today's date in your own time zone (Settings → Sessions & windows), else UTC. */
export function todayIn(zone: string, now: Date): string {
  const w = wallTime(now, zone);
  return `${w.year}-${String(w.month).padStart(2, "0")}-${String(w.day).padStart(2, "0")}`;
}

/**
 * Loads what the add flow starts from (server component): your types with their categories, your
 * blueprints, your Risk per trade for the preview, and, when promoting, the account.
 */
export async function AddFlowLoader({ mode, accountId, children }: { mode: "add" | "promote"; accountId?: string; children: ReactNode }) {
  if (mode === "promote" && !isUuid(accountId)) notFound();
  const pathname = mode === "promote" ? `/settings/accounts/${accountId}/promote` : "/settings/accounts/add";
  const {
    user,
    data: [types, blueprints, account, saved],
  } = await loadForUser(pathname, () =>
    Promise.all([loadAccountTypes(), loadBlueprints(), mode === "promote" && accountId ? loadAccount(accountId) : Promise.resolve(null), loadTradingSettings(pathname)]),
  );
  // No time zone saved yet (C3): the browser's own date replaces UTC's once the flow opens.
  const browserToday = saved.settings === null;
  const now = new Date();
  const today = todayIn(saved.settings?.timeZone ?? "UTC", now);
  const maxRiskPct = saved.settings?.risk.maxRiskPct ?? null;
  const dailyStopPct = saved.settings?.risk.dailyStopPct ?? null;
  if (mode === "promote") {
    if (!account || account.status !== "active") notFound();
    // Promote is for prop accounts only (0017 refuses the rest too).
    const type = types.find((t) => t.id === account.typeId);
    if (!type || !["prop_challenge", "prop_funded"].includes(typeCategory(type))) notFound();
    return (
      <AppAddFlowProvider init={promoteInit(account, types, today, maxRiskPct, blueprints, now.toISOString(), dailyStopPct)} browserToday={browserToday}>
        {children}
      </AppAddFlowProvider>
    );
  }
  return (
    <AppAddFlowProvider
      browserToday={browserToday}
      init={{ mode: "add", account: { ...emptyAccount(user.id, ""), startDate: today }, types, blueprints, chosen: null, from: null, maxRiskPct, dailyStopPct, now: now.toISOString() }}
    >
      {children}
    </AppAddFlowProvider>
  );
}
