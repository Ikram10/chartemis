import { FTMO_ACCOUNT, LAB_GBP_ACCOUNT, LAB_SELECTOR_ACCOUNTS } from "@/lab/settings-data";
import { LabSelectorScreen } from "./lab-selector-client";

/** The account selector open, with a USD and a GBP account chosen: the mixed-currency state (Q93). */
export default function LabAccountSelector() {
  return (
    <LabSelectorScreen
      accounts={LAB_SELECTOR_ACCOUNTS}
      initialValue={[FTMO_ACCOUNT.id, LAB_GBP_ACCOUNT.id]}
      defaultOpen
    />
  );
}
