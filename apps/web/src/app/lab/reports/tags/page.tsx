import type { Route } from "next";
import { redirect } from "next/navigation";
import { TAG_REPORT_CATEGORIES } from "@/lab/reports-data";

export default function LabReportsTagsIndex(): never {
  redirect(`/lab/reports/tags/${TAG_REPORT_CATEGORIES[0]?.id ?? "setups"}` as Route);
}
