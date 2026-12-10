/**
 * How a tag reads on screen (audit P2-5, Ikram 10 Dec 2026). Tags are stored as the trader typed
 * them, usually in lower case ("slq london sweep asia"). On screen a lower-case tag reads in
 * sentence case, with trading acronyms in capitals and place names capitalised, and the model's
 * own name dropped from its front where the model is already shown ("London sweep Asia").
 * A tag typed with any capital letter is the trader's own casing and is left as typed.
 * Display only: filters, saves and reports still key on the stored value.
 */

/** Words shown in capitals: trading acronyms and timeframes. */
const ACRONYMS = new Set([
  "slq", "smc", "ny", "dxy", "pd", "pdh", "pdl", "pwh", "pwl", "htf", "ltf", "poi", "fvg", "ob", "bos", "choch", "mss",
  "ote", "fomc", "cpi", "nfp", "pce", "ppi", "gdp", "ecb", "boc", "boe", "rba", "snb", "boj",
  "tp", "sl", "rr", "atr", "vwap", "frvp", "ict", "amd",
  "m1", "m3", "m5", "m15", "m30", "h1", "h4", "d1", "w1",
]);

/** Place and session names, capitalised. */
const PLACES = new Set(["london", "frankfurt", "asia", "asian", "tokyo", "sydney", "york", "new", "europe", "european", "chicago"]);

function word(w: string, i: number, words: readonly string[]): string {
  if (ACRONYMS.has(w)) return w.toUpperCase();
  // "new" only before "york"; on its own it is an ordinary word.
  if (w === "new") return words[i + 1] === "york" ? "New" : w;
  if (PLACES.has(w)) return w[0]!.toUpperCase() + w.slice(1);
  return w;
}

/** The value with a leading model name removed, when something is left after it. */
function withoutModel(value: string, model: string | undefined): string {
  if (!model) return value;
  const prefix = `${model.toLowerCase()} `;
  if (!value.toLowerCase().startsWith(prefix)) return value;
  const rest = value.slice(prefix.length).trim();
  return rest ? rest : value;
}

/**
 * The tag as it reads on screen. Pass `model` (its name) where the trade's model is shown beside
 * the tag, so its prefix is dropped.
 */
export function tagLabel(value: string, model?: string): string {
  const v = withoutModel(value.trim(), model);
  if (v !== v.toLowerCase()) return v;
  const words = v.split(" ");
  const out = words.map((w, i) => word(w, i, words)).join(" ");
  return out.replace(/^[a-z]/, (c) => c.toUpperCase());
}
