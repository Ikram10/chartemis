import { notFound } from "next/navigation";
import { ReportsPage } from "@/lab/reports-page";
import { LAB_RECAPS, labRecap } from "@/lab/reports-5d";

export function generateStaticParams() {
  return LAB_RECAPS.map((r) => ({ id: r.id }));
}

export default async function LabReportsRecapPage({ params }: PageProps<"/lab/reports/recaps/[id]">) {
  const { id } = await params;
  if (!labRecap(id)) notFound();
  return <ReportsPage tab="recaps" recapId={id} />;
}
