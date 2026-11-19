import { EntryPage } from "@/components/entry/entry-page";
import { EMPTY_FORM } from "@/lab/trade-entry";

export default function LabAddTradePage() {
  return <EntryPage view="add" form={EMPTY_FORM} />;
}
