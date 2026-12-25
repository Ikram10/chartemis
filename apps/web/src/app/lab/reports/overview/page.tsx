import type { Route } from "next";
import { redirect } from "next/navigation";

/** Overview joined Performance (25 Dec 2026). */
export default function LabReportsOverviewPage(): never {
  redirect("/lab/reports/performance" as Route);
}
