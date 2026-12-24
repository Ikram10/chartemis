"use client";

import { Download } from "lucide-react";
import { Button } from "@/components/ui/button";

/**
 * Export PDF (Phase 5F): the browser's print dialog, where Save as PDF is the destination. The print
 * stylesheet hides the app's bars and controls and keeps the view mode, so privacy stays masked.
 */
export function ExportPdfButton() {
  return (
    <Button variant="secondary" className="print:hidden" aria-label="Export PDF" title="Export PDF" onClick={() => window.print()}>
      <Download aria-hidden strokeWidth={1.5} />
      {/* The icon alone where the title and the toolbar share a narrow row. */}
      <span className="sm:max-xl:hidden">Export PDF</span>
    </Button>
  );
}

/** The export's one slogan, on the printed page only (master-plan §3: "Your strategy, immortalized."). */
export function PrintSlogan() {
  return <p className="type-label hidden text-muted-foreground print:block">Your strategy, immortalized.</p>;
}
