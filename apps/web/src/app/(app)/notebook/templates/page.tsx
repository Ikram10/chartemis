import { PanelSkeleton } from "@/components/states";
import { FileText } from "lucide-react";
import type { Metadata } from "next";
import { Suspense } from "react";
import { AppShell } from "@/components/shell/app-shell";
import { PageHeader } from "@/components/shell/page-header";
import { TemplatesManager } from "@/components/notebook/templates-manager";
import { addTemplateOffer, createTemplate, deleteTemplate, saveFolder, saveTemplate } from "@/lib/notebook/actions";
import { loadNotebook } from "@/lib/notebook/data";

export const metadata: Metadata = { title: "Templates · Notebook" };

const ACTIONS = { createTemplate, addOffer: addTemplateOffer, saveTemplate, deleteTemplate, saveFolder };

/** Your note templates and each folder's default (4E-i). */
export default function TemplatesPage() {
  return (
    <AppShell active="notebook" variant="app">
      <div className="flex flex-col gap-6">
        <PageHeader title="Templates" icon={<FileText />} soon dateRange="" account={null} viewMode={null} />
        <Suspense fallback={<PanelSkeleton className="mx-auto h-96 w-full max-w-4xl" />}>
          <Body />
        </Suspense>
      </div>
    </AppShell>
  );
}

async function Body() {
  const data = await loadNotebook("/notebook/templates");
  return <TemplatesManager templates={data.templates} offers={data.offers} folders={data.folders} actions={ACTIONS} />;
}
