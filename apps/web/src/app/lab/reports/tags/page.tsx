import type { Route } from "next";
import { redirect } from "next/navigation";
import { TAG_CATEGORIES } from "@/lab/reports-data";

export default function LabReportsTagsIndex(): never {
  redirect(`/lab/reports/tags/${TAG_CATEGORIES[0]?.id ?? "model"}` as Route);
}
