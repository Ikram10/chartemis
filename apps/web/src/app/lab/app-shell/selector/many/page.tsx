import { FTMO_ACCOUNT, LAB_GBP_ACCOUNT, LAB_MANY_SELECTOR_ACCOUNTS } from "@/lab/settings-data";
import { LabSelectorScreen } from "../lab-selector-client";

/** Searchable (>8 accounts) lab fixture with scaled, long-name, missing-metadata, mixed-currency and archived accounts. */
export default function LabAccountSelectorMany() {
  return (
    <LabSelectorScreen
      accounts={LAB_MANY_SELECTOR_ACCOUNTS}
      initialValue={[FTMO_ACCOUNT.id, LAB_GBP_ACCOUNT.id]}
      defaultOpen={false}
    />
  );
}
