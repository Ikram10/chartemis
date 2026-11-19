import { EntryPage } from "@/components/entry/entry-page";
import { FORM_MISSED } from "@/lab/trade-entry";

export default function LabAddTradeMissedPage() {
  return <EntryPage view="add" form={FORM_MISSED} />;
}
