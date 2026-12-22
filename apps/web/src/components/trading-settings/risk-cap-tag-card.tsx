import { PanelSkeleton } from "@/components/states";
import "server-only";
import { tagLabel } from "@/lib/tags/label";
import { unstable_rethrow } from "next/navigation";
import { setRiskCapTag } from "@/lib/grading/actions";
import { loadLibrary } from "@/lib/models/data";
import { loadTradingSettings } from "@/lib/settings/data";
import { createClient } from "@/lib/supabase/server";
import { RiskCapTagPicker } from "./risk-cap-tag";

/** While the card loads: its own height, so the page doesn't jump. */
export function RiskCapTagSkeleton() {
  return <PanelSkeleton className="h-[132px]" />;
}

/** Reads your Mistakes tags and the current choice; the picker saves it. A failed read stays in the card. */
async function read() {
  const [library, saved, supabase] = await Promise.all([loadLibrary("/settings/risk"), loadTradingSettings("/settings/risk"), createClient()]);
  const { data, error } = await supabase.from("trading_settings").select("risk_cap_mistake_tag_id").maybeSingle();
  if (error) throw error;
  const names = new Map(library.entries.map((e) => [e.model.id, e.model.name]));
  const mistakes = library.library.filter((c) => c.kind === "mistakes" && !c.archived);
  const options = mistakes.flatMap((c) =>
    c.tags
      .filter((t) => !t.archived)
      .map((t) => ({
        id: t.id,
        // Two Mistakes categories can hold the same word: the category tells them apart.
        label: `${mistakes.length > 1 ? `${c.label}: ` : ""}${tagLabel(t.value)}${t.models.length ? ` (${t.models.map((m) => names.get(m) ?? "a model").join(", ")} only)` : ""}`,
      })),
  );
  return { options, current: data?.risk_cap_mistake_tag_id ?? null, hasSettings: data !== null, capOn: saved.settings?.risk.maxRiskPct != null };
}

export async function RiskCapTagCard() {
  const state = await read().catch((e: unknown) => {
    // A sign-in redirect must go through; anything else stays in the card.
    unstable_rethrow(e);
    return null;
  });
  if (!state) {
    return (
      <section className="card-surface p-5">
        <p className="type-body text-muted-foreground">The tag for a risk above your cap couldn&apos;t be read just now. Reload the page to try again.</p>
      </section>
    );
  }
  return <RiskCapTagPicker {...state} save={setRiskCapTag} />;
}
