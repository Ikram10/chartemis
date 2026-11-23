import { StartMyDayPage } from "@/components/start-my-day/start-my-day-page";
import { RULE_STATE_EVENTS } from "@/lab/start-my-day-data";

/** Lab only: the Plan tab with a sample week showing every news-rule state (risk_management §4). */
export default function LabStartMyDayNewsRulesPage() {
  return <StartMyDayPage tab="plan" events={RULE_STATE_EVENTS} />;
}
