import "server-only";

/**
 * ECB euro reference rates for live FX conversion (Q115 reopened; ECB chosen by Ikram, 12 Dec 2026).
 * The 90-day file covers recent trades; an older trade reads the full history. Both are public, free
 * and cached for hours; a failed read is never cached and returns no days. Add trade then refuses to
 * save and says why, and an import waits (a merge must never lose the R a trade has).
 */
import { cacheLife } from "next/cache";
import { ecbCovers, ecbRateFor, parseEcbXml, type EcbDay, type TradeFx } from "@chartemis/core";

const RECENT = "https://www.ecb.europa.eu/stats/eurofxref/eurofxref-hist-90d.xml";
const HISTORY = "https://www.ecb.europa.eu/stats/eurofxref/eurofxref-hist.xml";
/**
 * One ECB file's days, cached for hours across requests. A failed read or a file with no days
 * throws, so it is never cached; `read` turns that into no days.
 */
async function cachedDays(url: string): Promise<EcbDay[]> {
  "use cache";
  cacheLife("hours");
  const res = await fetch(url, { signal: AbortSignal.timeout(8000) });
  if (!res.ok) throw new Error(`ECB ${res.status}`);
  const days = parseEcbXml(await res.text());
  if (!days.length) throw new Error("ECB file had no days");
  return days;
}

async function read(url: string): Promise<EcbDay[]> {
  try {
    return await cachedDays(url);
  } catch {
    return [];
  }
}

/** Reference days covering every opening instant given (the 90-day file, else the full history). */
export async function ecbDaysFor(openedAt: readonly Date[]): Promise<EcbDay[]> {
  if (!openedAt.length) return [];
  const recent = await read(RECENT);
  if (recent.length && openedAt.every((d) => ecbCovers(recent, d))) return recent;
  const all = await read(HISTORY);
  // Never substitute the recent file when an older position needs history.
  return openedAt.every((d) => ecbCovers(all, d)) ? all : [];
}

/** The ECB rate a live trade opened at `openedAt` converts `from` into `to` at, or null. */
export async function ecbFx(from: string, to: string, openedAt: Date): Promise<TradeFx | null> {
  return ecbRateFor(await ecbDaysFor([openedAt]), from, to, openedAt);
}

/** The latest published rates into each currency in `into`, for a preview before the trade's day is known. */
export async function latestEcbRates(into: readonly string[]): Promise<Record<string, Record<string, number>>> {
  const days = await read(RECENT);
  const day = days[0];
  const out: Record<string, Record<string, number>> = {};
  if (!day) return out;
  const currencies = ["EUR", ...Object.keys(day.rates)];
  for (const to of new Set(into.map((c) => c.toUpperCase()))) {
    const map: Record<string, number> = {};
    for (const from of currencies) {
      if (from === to) continue;
      const r = ecbRateFor([day], from, to, new Date(Date.parse(`${day.date}T12:00:00Z`) + 86_400_000));
      if (r) map[from] = r.rate;
    }
    out[to] = map;
  }
  return out;
}
