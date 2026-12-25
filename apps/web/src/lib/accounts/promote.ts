/**
 * Promote (3R-ii-b, D2): the next stage drafted from an account, as the flow's starting point.
 * Core `promotionDraft` decides the name, category and rules (into Funded, the loss limits only,
 * D1); the source and payout dates are copied with the rules; all of it stays editable.
 */
import { categoryOfType, promotionDraft } from "@chartemis/core";
import type { FlowInit } from "@/components/accounts/add-flow/store";
import { formToRules, rulesToForm, type MyBlueprint } from "./blueprint-form";
import type { AccountForm, AccountTypeOption } from "./model";

export function promoteInit(account: AccountForm, types: readonly AccountTypeOption[], today: string, maxRiskPct: number | null, mine: readonly MyBlueprint[], now: string, dailyStopPct: number | null = null): FlowInit {
  const type = types.find((t) => t.id === account.typeId);
  const category = type ? (type.category ?? categoryOfType(type)) : "custom";
  const draft = promotionDraft({ name: account.name, category, rules: formToRules(account.rules) });
  // Only a type in the draft's category; with none, the Size step asks for one rather than keeping the old category.
  const nextType = types.find((t) => (t.category ?? categoryOfType(t)) === draft.category);
  return {
    mode: "promote",
    account: {
      ...account,
      id: "new",
      name: draft.name,
      typeId: nextType?.id ?? "",
      stage: "",
      startDate: today,
      status: "active",
      rules: {
        ...rulesToForm(draft.rules),
        ...(account.rules.source && { source: account.rules.source }),
        ...(account.rules.payoutDates && { payoutDates: account.rules.payoutDates }),
      },
    },
    types,
    blueprints: mine,
    chosen: null,
    from: { id: account.id, name: account.name },
    maxRiskPct,
    dailyStopPct,
    now,
  };
}
