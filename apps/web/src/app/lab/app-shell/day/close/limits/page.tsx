import { LabDayPage } from "../../day-page";

/** Close exceptions & limits (#179): daily stop hit with 1 ungraded trade still open to grade or close. */
export default function LabAppShellDayCloseLimits() {
  return <LabDayPage tab="close" variant="limits" />;
}
