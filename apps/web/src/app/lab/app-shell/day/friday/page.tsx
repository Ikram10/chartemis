import { LabDayPage } from "../day-page";

/** Prepare with the sample week read on its Friday: no release left today, two days behind it. */
export default function LabAppShellDayFriday() {
  return <LabDayPage tab="prepare" friday />;
}
