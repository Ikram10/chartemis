import { DEBRIEF_MAX_CHARS, debriefRequest, readDebrief, tagsForTrade, type DebriefRequest } from "@chartemis/core";
import type { DebriefAnswer } from "@/lib/ai/local-model";
import { LAB_SOURCE } from "./grading-lab";

/** The debrief preview's trade (19 Nov, SLQ) as rough lines, and the answer a model gave in this shape. */
export const SAMPLE_LINES =
  "lull took london high, dxy swept and closed back in b4 i got in, with the m15 trend. mss was clean then i chased it, market order bc price was running. 1% risk. moved stop to breakeven way before target. impatient again";

const SAMPLE = {
  note: "The Lull took the London high, and DXY swept and closed back inside before I got in, with the M15 trend. The MSS was clean, but I chased the entry with a market order because price was running. I risked 1% and moved my stop to breakeven well before the target. I was impatient again.",
  missed: [
    { rule: "Limit order.", words: "market order bc price was running" },
    { rule: "No breakeven before target.", words: "moved stop to breakeven way before target" },
  ],
  tags: ["Setups: slq lull sweep london", "SLQ trend: pro trend", "Mistakes: market chased", "Mistakes: premature breakeven"],
  emotion: "Impatient",
};

const model = LAB_SOURCE.models.find((m) => m.id === "slq")!;

/** The sample answer through the same checks as a real one, on the rules and tags the panel sends. */
export function sampleAnswer(request: DebriefRequest, lines: string): DebriefAnswer | null {
  if (lines.trim() !== SAMPLE_LINES) return null;
  const textOf = new Map(model.groups.flatMap((g) => g.rules.map((r) => [r.id, r.text] as const)));
  const missed_rules = SAMPLE.missed.map((m) => ({ rule: [...request.rules].find(([, id]) => textOf.get(id) === m.rule)?.[0] ?? "", words: m.words }));
  const suggestions = readDebrief(JSON.stringify({ ...SAMPLE, missed_rules }), request, lines.slice(0, DEBRIEF_MAX_CHARS));
  return suggestions ? { ok: true, suggestions, seconds: 0 } : null;
}

/** What Settings → Debrief → Test sends: the same made-up trade, never one of yours. */
export const SAMPLE_REQUEST = debriefRequest({ model, categories: tagsForTrade(LAB_SOURCE.library, model.id) });
