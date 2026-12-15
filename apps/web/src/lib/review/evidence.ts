import "server-only";
import { createClient } from "@/lib/supabase/server";
import type { ReviewSpotlight, ReviewSpotlightTrade } from "./week";

/** Only the final three slots can supply ids. The same trade may also represent a mistake. */
export async function withEvidence(spotlight: ReviewSpotlight, privacy: boolean): Promise<ReviewSpotlight> {
  const { profitableRuleBreak, disciplinedLoss, recurringMistake } = spotlight;
  const ids = [...new Set([profitableRuleBreak, disciplinedLoss, recurringMistake].flatMap((slot) => slot ? [slot.trade.id] : []))];
  if (!ids.length) return spotlight;

  // Left embeds keep trades with no evidence. Only direct trade screenshots belong to the gallery.
  const db = await createClient();
  // search_text is the generated plain-text prefix (2,000 characters), not the editor document.
  const { data, error } = await db.from("trades")
    .select(privacy ? "id, notes(id), attachments(count)" : "id, notes(search_text), attachments(count)")
    .in("id", ids)
    .eq("trade_type", "live")
    .is("archived_at", null)
    .is("backtest_session_id", null)
    .is("notes.trashed_at", null);

  function enrich<T extends { readonly trade: ReviewSpotlightTrade }>(slot: T | null) {
    if (!slot) return null;
    const row = !error && data?.find((r) => r.id === slot.trade.id);
    if (!row) return { ...slot, trade: { ...slot.trade, evidenceUnavailable: true } };
    const note = row.notes[0];
    const text = !privacy && note && "search_text" in note ? note.search_text?.trim().replace(/\s+/gu, " ") : "";
    const evidence = {
      hasNote: Boolean(note),
      noteExcerpt: text ? Array.from(text).slice(0, 140).join("") : null,
      screenshotCount: row.attachments[0]?.count ?? 0,
    };
    return { ...slot, trade: { ...slot.trade, evidence } };
  }
  return {
    profitableRuleBreak: enrich(profitableRuleBreak),
    disciplinedLoss: enrich(disciplinedLoss),
    recurringMistake: enrich(recurringMistake),
  };
}
