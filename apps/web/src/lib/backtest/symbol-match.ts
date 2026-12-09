/**
 * A session's stored pair read against your instruments (V1.2 P2): "EURUSD", "eur/usd" and "EUR-USD"
 * are all the EUR/USD instrument (symbol "EURUSD"). Case and anything but letters and digits are
 * ignored. Null when no instrument matches, or when more than one does.
 */
export function matchInstrumentSymbol(value: string, instruments: readonly { readonly symbol: string }[]): string | null {
  const key = (s: string) => s.toUpperCase().replace(/[^A-Z0-9]/g, "");
  const k = key(value);
  if (!k) return null;
  const exact = instruments.find((i) => i.symbol === value);
  if (exact) return exact.symbol;
  const hits = instruments.filter((i) => key(i.symbol) === k);
  return hits.length === 1 ? hits[0]!.symbol : null;
}
