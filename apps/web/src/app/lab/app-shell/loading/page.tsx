import { ChallengeCardSkeleton, NextStepSkeleton, SelectorSkeleton } from "@/components/accounts/skeletons";
import { LAB_NOW } from "@/components/dashboard/dashboard-page";
import { AppDashboard } from "@/components/dashboard/app-dashboard";
import { ViewModeSwitch } from "@/components/view-mode-switch";

/** The signed-in Dashboard while its data loads: the frame is drawn, the data parts are placeholders. */
export default function LabAppShellLoading() {
  return <AppDashboard now={LAB_NOW} account={<SelectorSkeleton />} viewMode={<ViewModeSwitch />} cards={<ChallengeCardSkeleton />} nextStep={<NextStepSkeleton />} />;
}
