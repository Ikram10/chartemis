import { LAB_NOW } from "@/components/dashboard/dashboard-page";
import { AppShell } from "@/components/shell/app-shell";
import { PageHeader } from "@/components/shell/page-header";
import { FILTER_CATEGORIES } from "@/lab/system-data";
import type { ModelSlug } from "@/lib/models/slugs";
import { LabModelDetail } from "./lab-model-detail";
import type { ModelTab } from "./model-detail";
import { ModelsList } from "./models-list";

/** Models lab screens (design-direction §2.9; "Strategies" is labelled "Models", Ikram 21 Nov 2026). */
export function ModelsPage(props: { list: "table" | "grid" } | { slug: ModelSlug; tab: ModelTab }) {
  return (
    <AppShell active="strategies" now={LAB_NOW}>
      <div className="flex flex-col gap-6">
        <PageHeader breadcrumb="Tracking" title="Models" filterCategories={FILTER_CATEGORIES} dateRange="Nov 2026" account="FTMO 100k · Challenge" />
        {"list" in props ? <ModelsList view={props.list} /> : <LabModelDetail slug={props.slug} tab={props.tab} />}
      </div>
    </AppShell>
  );
}
