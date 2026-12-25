"use client";

/**
 * The add-account flow, Promote and Save as blueprint in the lab (3R-ii-b-2). Nothing is saved:
 * the backend pretends, and the blueprints you save live for the browser session, so one saved on
 * the account page shows under My blueprints in Add account.
 */
import { categoryOfType, systemBlueprint } from "@chartemis/core";
import type { ReactNode } from "react";
import { AccountStatus } from "@/components/accounts/account-status";
import { AddFlowProvider, type FlowBackend, type FlowInit } from "@/components/accounts/add-flow/store";
import { applyBlueprint, blueprintFromAccount, typeCategory, type MyBlueprint } from "@/lib/accounts/blueprint-form";
import { promoteInit } from "@/lib/accounts/promote";
import type { ChallengeView } from "@/lib/accounts/challenge";
import type { AccountForm, AccountTypeOption } from "@/lib/accounts/model";
import { LAB_INSTANT } from "./challenge-data";
import { ACCOUNTS, EMPTY_ACCOUNT, FTMO_ACCOUNT, LAB_ACCOUNT_TYPES } from "./settings-data";
import { LAB_SETTINGS } from "./trading-settings";

/** The lab's types with their category, as 0017 will store it. */
export const LAB_FLOW_TYPES: readonly AccountTypeOption[] = LAB_ACCOUNT_TYPES.map((t) => ({ ...t, category: categoryOfType(t) }));

/** One sample blueprint, saved from the fixture account. */
let blueprints: MyBlueprint[] = [{ ...blueprintFromAccount(FTMO_ACCOUNT, LAB_FLOW_TYPES, "100k challenge (mine)", "sample-ftmo-100k"), fromAccountId: FTMO_ACCOUNT.id }];

const wait = () => new Promise((r) => setTimeout(r, 300));

export const LAB_FLOW_BACKEND: FlowBackend = {
  local: true,
  basePath: "/lab/settings",
  create: async () => {
    await wait();
    return { ok: true, id: "lab-new-account" };
  },
  renameBlueprint: async (id, name) => {
    await wait();
    blueprints = blueprints.map((b) => (b.id === id ? { ...b, name: name.trim() } : b));
    return { ok: true };
  },
  deleteBlueprint: async (id) => {
    await wait();
    blueprints = blueprints.filter((b) => b.id !== id);
    return { ok: true };
  },
};

const RISK = LAB_SETTINGS.risk.maxRiskPct;
const DAILY_STOP = LAB_SETTINGS.risk.dailyStopPct;

/** The lab's day: 19 Nov, the fixture month's last day (LAB_INSTANT, UK). */
export const LAB_TODAY = "2026-11-19";

/**
 * Add account in the lab: a user part way through, with Prop challenge chosen, 100k and a name,
 * so every step shows its content (the preview, the rules as sentences). Step 1 still lets you
 * choose again.
 */
export function LabAddFlowProvider({ empty = false, children }: { empty?: boolean; children: ReactNode }) {
  const start = { ...EMPTY_ACCOUNT, name: "100k Challenge · Phase 1", startDate: LAB_TODAY };
  const challenge = systemBlueprint("prop_challenge");
  const init: FlowInit = {
    mode: "add",
    account: applyBlueprint(start, { category: challenge.category, rules: challenge.rules, size: 100_000 }, LAB_FLOW_TYPES),
    types: LAB_FLOW_TYPES,
    blueprints: empty ? [] : blueprints,
    chosen: "system:prop_challenge",
    from: null,
    maxRiskPct: RISK,
    dailyStopPct: DAILY_STOP,
    now: LAB_INSTANT.toISOString(),
  };
  return (
    <AddFlowProvider init={init} backend={LAB_FLOW_BACKEND}>
      {children}
    </AddFlowProvider>
  );
}

export function LabPromoteProvider({ accountId, children }: { accountId: string; children: ReactNode }) {
  const account = ACCOUNTS.find((a) => a.id === accountId) ?? FTMO_ACCOUNT;
  return (
    <AddFlowProvider init={promoteInit(account, LAB_FLOW_TYPES, LAB_TODAY, RISK, blueprints, LAB_INSTANT.toISOString(), DAILY_STOP)} backend={LAB_FLOW_BACKEND}>
      {children}
    </AddFlowProvider>
  );
}

/** The account page's status view in the lab: Save as blueprint adds to this session's blueprints. */
export function LabAccountStatus({ account, subtitle, view }: { account: AccountForm; subtitle: string; view: ChallengeView }) {
  return (
    <AccountStatus
      account={account}
      subtitle={subtitle}
      view={view}
      dailyStopPct={DAILY_STOP}
      editHref={`/lab/settings/accounts/${account.id}/edit`}
      promoteHref={`/lab/settings/accounts/${account.id}/promote`}
      note="Sample: the fixture month on 19 Nov at 10:48. Lab preview: nothing is saved."
      canPromote={["prop_challenge", "prop_funded"].includes(typeCategory(LAB_FLOW_TYPES.find((t) => t.id === account.typeId) ?? { id: "", name: "", isBacktest: false }))}
      blueprintNames={blueprints.map((b) => b.name)}
      onSaveBlueprint={async (name) => {
        await wait();
        blueprints = [...blueprints, blueprintFromAccount(account, LAB_FLOW_TYPES, name, `lab-${Date.now()}`)];
        return { ok: true };
      }}
    />
  );
}
