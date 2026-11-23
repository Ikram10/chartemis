import { EntryPage } from "@/components/entry/entry-page";
import { FORM_19_NOV } from "@/lab/trade-entry";

export default function LabAddTradeFilledPage() {
  return <EntryPage view="add" form={FORM_19_NOV} />;
}
