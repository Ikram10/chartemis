import { EntryPage } from "@/components/entry/entry-page";
import { FORM_WRONG_STOP } from "@/lab/trade-entry";

export default function LabAddTradeNoStopPage() {
  return <EntryPage view="add" form={FORM_WRONG_STOP} />;
}
