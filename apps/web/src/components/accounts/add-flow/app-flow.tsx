"use client";

/**
 * The add flow and the account status in the real app (3R-ii-b-3): the lab's components, saving
 * through the accounts server actions (0017).
 */
import { useEffect, useRef, type ReactNode } from "react";
import { AccountStatus } from "@/components/accounts/account-status";
import { uid } from "@/components/models-next/store";
import { createAccount, deleteBlueprint, promoteAccount, renameBlueprint, saveBlueprint } from "@/lib/accounts/actions";
import type { ChallengeView } from "@/lib/accounts/challenge";
import type { AccountForm } from "@/lib/accounts/model";
import { AddFlowProvider, useFlowStore, type FlowBackend, type FlowInit } from "./store";

const APP_FLOW_BACKEND: FlowBackend = {
  local: false,
  basePath: "/settings",
  create: async (form, fromId) => {
    const result = fromId ? await promoteAccount(fromId, form) : await createAccount(form);
    return result.ok ? { ok: true, id: result.id } : { ok: false, message: result.message, field: result.field };
  },
  renameBlueprint: (id, name) => renameBlueprint(id, name),
  deleteBlueprint: (id) => deleteBlueprint(id),
};

/**
 * With no time zone saved yet (C3), the start date is today in the browser's zone, not UTC: the
 * server can't know it. Only while nothing has been typed.
 */
function BrowserToday() {
  const store = useFlowStore();
  useEffect(() => {
    const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    const today = new Intl.DateTimeFormat("en-CA", { timeZone: zone, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
    const s = store.getState();
    if (!s.dirty && s.form.startDate !== today) store.setState({ form: { ...s.form, startDate: today } });
  }, [store]);
  return null;
}

export function AppAddFlowProvider({ init, browserToday, children }: { init: FlowInit; browserToday: boolean; children: ReactNode }) {
  return (
    <AddFlowProvider init={init} backend={APP_FLOW_BACKEND}>
      {browserToday ? <BrowserToday /> : null}
      {children}
    </AddFlowProvider>
  );
}

export function AppAccountStatus({
  account,
  subtitle,
  standing,
  canPromote,
  blueprintNames,
  notice,
  riskNotSet,
  dailyStopPct,
}: {
  account: AccountForm;
  subtitle: string;
  /** Where the account stands now; null when no firm rules apply (a backtest account), "unread" when its trades couldn't be read. */
  standing: { readonly view: ChallengeView; readonly noTrades: boolean } | "unread" | null;
  canPromote: boolean;
  blueprintNames: readonly string[];
  notice?: string;
  riskNotSet: boolean;
  dailyStopPct: number | null;
}) {
  // One id until a save succeeds, so a double click or a retry saves one blueprint (save_blueprint is idempotent on it).
  const blueprintId = useRef<string | null>(null);
  const onSaveBlueprint = async (name: string) => {
    blueprintId.current ??= uid();
    const result = await saveBlueprint(account.id, name, blueprintId.current);
    if (result.ok) blueprintId.current = null;
    return result;
  };
  return (
    <AccountStatus
      account={account}
      subtitle={subtitle}
      view={standing === "unread" ? "unread" : (standing?.view ?? null)}
      editHref={`/settings/accounts/${account.id}/edit`}
      promoteHref={`/settings/accounts/${account.id}/promote`}
      canPromote={canPromote}
      blueprintNames={blueprintNames}
      onSaveBlueprint={onSaveBlueprint}
      notice={notice}
      noTrades={standing !== "unread" && (standing?.noTrades ?? false)}
      riskHref="/settings/risk"
      riskNotSet={riskNotSet}
      dailyStopPct={dailyStopPct}
    />
  );
}
