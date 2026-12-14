import { LabDayPage } from "../../day-page";

/** No-trade close (#179): prepared on time, 0 trades taken, ready to close in under a minute. */
export default function LabAppShellDayCloseNoTrades() {
  return <LabDayPage tab="close" variant="no-trades" />;
}
