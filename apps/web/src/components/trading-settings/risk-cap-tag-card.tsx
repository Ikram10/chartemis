import "server-only";
import { setRiskCapTag } from "@/lib/grading/actions";
import { loadLibrary } from "@/lib/models/data";
import { createClient } from "@/lib/supabase/server";
import { RiskCapTagPicker } from "./risk-cap-tag";

/** Reads your Mistakes tags and the current choice; the picker saves it. */
export async function RiskCapTagCard() {
  const [library, supabase] = await Promise.all([loadLibrary("/settings/risk"), createClient()]);
  const { data, error } = await supabase.from("trading_settings").select("risk_cap_mistake_tag_id").maybeSingle();
  if (error) throw new Error("Could not read your risk settings");
  const options = library.library
    .filter((c) => c.kind === "mistakes")
    .flatMap((c) => c.tags.map((t) => ({ id: t.id, label: t.value })));
  return <RiskCapTagPicker options={options} current={data?.risk_cap_mistake_tag_id ?? null} hasSettings={data !== null} save={setRiskCapTag} />;
}
