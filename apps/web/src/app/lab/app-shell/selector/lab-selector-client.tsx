"use client";

import { useState } from "react";
import { AccountSelector, type SelectorAccount } from "@/components/accounts/account-selector";
import { AppDashboard, DashboardNextStep, MixedNotice } from "@/components/dashboard/app-dashboard";
import { LAB_NOW } from "@/components/dashboard/dashboard-page";
import { ViewModeSwitch } from "@/components/view-mode-switch";
import type { AccountForm, Currency } from "@/lib/accounts/model";
import { resolveSelection, type SelectionValue } from "@/lib/accounts/selection";

/**
 * Interactive fixture-only account selector screen: applying or removing accounts updates
 * MixedNotice and ViewModeSwitch currency restrictions without live cookies or server writes.
 */
export function LabSelectorScreen({
  accounts,
  initialValue,
  defaultOpen = true,
}: {
  readonly accounts: readonly SelectorAccount[];
  readonly initialValue: SelectionValue;
  readonly defaultOpen?: boolean;
}) {
  const [selected, setSelected] = useState<SelectionValue>(initialValue);
  const resolved = resolveSelection(accounts as AccountForm[], selected);
  const currencies = [...new Set(resolved.accounts.map((a) => a.currency))] as Currency[];
  const activeCount = accounts.filter((a) => a.status === "active").length;

  return (
    <AppDashboard
      now={LAB_NOW}
      account={
        <AccountSelector
          accounts={accounts}
          value={selected}
          onSelect={setSelected}
          defaultOpen={defaultOpen}
          placement="header"
        />
      }
      viewMode={<ViewModeSwitch currency={resolved.currency} currencies={currencies} />}
      notice={resolved.currency === "mixed" ? <MixedNotice currencies={currencies} /> : undefined}
      nextStep={
        <DashboardNextStep
          activeAccounts={activeCount}
          totalAccounts={accounts.length}
          accountsPath="/lab/app-shell/accounts"
          importPath="/lab/import"
          addTradePath="/lab/add-trade"
        />
      }
    />
  );
}
