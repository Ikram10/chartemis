"use client";

import { setArchivoFigures, useArchivoFigures } from "@/lib/figures-trial-store";
import { cn } from "@/lib/utils";

type Choice = "inter" | "archivo";

/**
 * The Archivo trial's switch (design refresh Phase 2, D5): sets figures and titles on every lab
 * screen in this browser. The live app keeps Inter.
 */
export function FiguresSwitch() {
  const choice: Choice = useArchivoFigures() ? "archivo" : "inter";
  const pick = (next: Choice) => setArchivoFigures(next === "archivo");

  return (
    <section aria-labelledby="figures-trial" className="card-surface flex flex-col gap-3 p-5">
      <div className="flex flex-col gap-1">
        <h2 id="figures-trial" className="type-card-title">
          Trial: figures and titles
        </h2>
        <p className="type-label text-muted-foreground">
          Applies to every lab screen in this browser. Archivo sets numerals semi-condensed and titles in Archivo; the app keeps Inter until you pick.
        </p>
      </div>
      <div role="radiogroup" aria-label="Typeface for figures and titles" className="flex w-fit gap-1 rounded-md bg-raised p-1">
        {(["inter", "archivo"] as const).map((c) => (
          <button
            key={c}
            type="button"
            role="radio"
            aria-checked={choice === c}
            onClick={() => pick(c)}
            className={cn("type-label rounded-sm px-3 py-1.5 outline-none focus-visible:ring-2 focus-visible:ring-ring", choice === c ? "segment-active" : "text-muted-foreground hover:text-foreground")}
          >
            {c === "inter" ? "Inter (today)" : "Archivo"}
          </button>
        ))}
      </div>
      <div className="flex flex-wrap items-baseline gap-6" aria-hidden>
        <span className="type-kpi-hero text-laurel">+10.57R</span>
        <span className="type-kpi">42%</span>
        <span className="type-kpi">3.54</span>
        <span className="type-page-title">Dashboard</span>
      </div>
    </section>
  );
}
