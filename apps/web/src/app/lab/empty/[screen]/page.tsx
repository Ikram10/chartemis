import { notFound } from "next/navigation";
import { EmptyScreen, type EmptyScreenId } from "@/components/empty/empty-screens";

const SCREENS: readonly EmptyScreenId[] = ["dashboard", "trades", "reports", "models", "progress", "start-my-day", "loading"];

export function generateStaticParams() {
  return SCREENS.map((screen) => ({ screen }));
}

export default async function LabEmptyScreen({ params }: PageProps<"/lab/empty/[screen]">) {
  const { screen } = await params;
  if (!SCREENS.includes(screen as EmptyScreenId)) notFound();
  return <EmptyScreen screen={screen as EmptyScreenId} />;
}
