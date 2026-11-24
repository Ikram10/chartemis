import { AccountSelector } from "@/components/accounts/account-selector";
import { LAB_NOW } from "@/components/dashboard/dashboard-page";
import { ModelsFrame } from "@/components/models/models-frame";
import { ViewModeSwitch } from "@/components/view-mode-switch";
import { savedModels, seedRows, type SavedModels } from "@/lib/models/mapping";
import { FTMO_ACCOUNT } from "./settings-data";
import type { ReactNode } from "react";

/** Where the lab's signed-in Models pages live. */
export const APP_MODELS_LAB_PATH = "/lab/app-shell/models";

/**
 * A new account right after its first visit to Models: exactly the rows `seed_strategies(seedPayload())`
 * writes. Dated 24 Nov, the day audit_rubric v3.5 was published (Q102). No database.
 */
export const LAB_SEEDED: SavedModels = savedModels(seedRows("2026-11-24T09:00:00Z"))!;

/** The real Models frame with the lab's clock and the FTMO account (as `/lab/app-shell/with-account`). */
export function LabModelsFrame({ children }: { children: ReactNode }) {
  const options = [FTMO_ACCOUNT].map(({ id, name, currency, status }) => ({ id, name, currency, status }));
  return (
    <ModelsFrame now={LAB_NOW} account={<AccountSelector accounts={options} value="all" />} viewMode={<ViewModeSwitch currency="USD" />}>
      {children}
    </ModelsFrame>
  );
}
