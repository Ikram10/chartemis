import { notFound, redirect } from "next/navigation";
import { ReportsPage } from "@/lab/reports-page";
import { parseRecapId } from "@/lib/reports/recaps";
import { LAB_RECAPS, labRecap } from "@/lab/reports-5d";

export function generateStaticParams() {
  return LAB_RECAPS.map((r) => ({ id: r.id }));
}

export default async function LabReportsRecapPage({ params }: PageProps<"/lab/reports/recaps/[id]">) {
  const { id } = await params;
  if (!labRecap(id)) notFound();
  const recap = parseRecapId(id)!;
  if (recap.kind === "weekly") redirect(`/lab/review/${recap.from}`);
  return <ReportsPage tab="recaps" recapId={id} />;
}
