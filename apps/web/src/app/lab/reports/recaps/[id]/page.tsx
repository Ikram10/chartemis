import { notFound } from "next/navigation";
import { ReportsPage } from "@/components/reports/reports-page";
import { recapById, recaps } from "@/lab/reports-data";

export function generateStaticParams() {
  return recaps().map((r) => ({ id: r.id }));
}

export default async function LabReportsRecapPage({ params }: PageProps<"/lab/reports/recaps/[id]">) {
  const { id } = await params;
  if (!recapById(id)) notFound();
  return <ReportsPage tab="recaps" recapId={id} />;
}
