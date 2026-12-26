import { notFound, redirect } from "next/navigation";
import { parseRecapId } from "@/lib/reports/recaps";

export function generateStaticParams() {
  return [{ id: "weekly-2026-11-02" }, { id: "weekly-2026-11-09" }];
}

/** An old weekly recap link leads to that week's review, as on `/reports/recaps`; no monthly recap is due at the lab's 19 Nov. */
export default async function LabAppShellRecap({ params }: PageProps<"/lab/app-shell/reports/recaps/[id]">) {
  const recap = parseRecapId((await params).id);
  if (recap?.kind !== "weekly") notFound();
  redirect(`/lab/review/${recap.from}`);
}
