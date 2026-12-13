/**
 * Live FX conversion on ECB euro reference rates (Q115 reopened by the Codex trader review; ECB chosen
 * by Ikram, 12 Dec 2026). A live trade on an instrument whose pip value is in another currency than its
 * account is converted at a rate anyone can check: the ECB's daily euro reference rate, published around
 * 16:00 CET on TARGET working days.
 *
 * The rule: the **latest reference day before the trade's opening day** (in Frankfurt). That rate was
 * published before the trade opened, whatever its time, so it never looks ahead; it is the rate a trader
 * could have read that morning. Cross rates go through the euro: from → to = (EUR→to) ÷ (EUR→from).
 * Pure TypeScript, no I/O: the app fetches the XML and stores the rate used on the trade.
 */
import { dateKeyIn } from "../time/zones";

/** ECB publishes in Frankfurt time. */
export const ECB_ZONE = "Europe/Berlin";

/** One reference day: units of each currency per 1 EUR. */
export interface EcbDay {
  /** YYYY-MM-DD. */
  readonly date: string;
  readonly rates: Readonly<Record<string, number>>;
}

/** The rate a live trade was converted at, as stored on it (0039). */
export interface TradeFx {
  /** The pip value's currency. */
  readonly from: string;
  /** Units of the account's currency per 1 unit of `from`. */
  readonly rate: number;
  /** The ECB reference day used, YYYY-MM-DD. */
  readonly date: string;
  readonly source: "ecb";
}

const DAY = /<Cube\s+time=["'](\d{4}-\d{2}-\d{2})["']\s*>([\s\S]*?)<\/Cube>/g;
const RATE = /<Cube\s+currency=["']([A-Z]{3})["']\s+rate=["']([0-9.]+)["']\s*\/>/g;

/** The reference days in an ECB eurofxref XML file (daily, 90-day or full history), newest first. */
export function parseEcbXml(xml: string): EcbDay[] {
  const days: EcbDay[] = [];
  for (const d of xml.matchAll(DAY)) {
    const rates: Record<string, number> = {};
    for (const r of d[2]!.matchAll(RATE)) {
      const v = Number(r[2]);
      if (Number.isFinite(v) && v > 0) rates[r[1]!] = v;
    }
    if (Object.keys(rates).length) days.push({ date: d[1]!, rates });
  }
  return days.sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
}

/** Units of `to` per 1 `from` on one reference day, or null when the ECB has no rate for either. */
export function ecbCross(day: EcbDay, from: string, to: string): number | null {
  const f = from.trim().toUpperCase();
  const t = to.trim().toUpperCase();
  if (f === t) return 1;
  const perEur = (c: string) => (c === "EUR" ? 1 : (day.rates[c] ?? null));
  const a = perEur(f);
  const b = perEur(t);
  if (a === null || b === null) return null;
  // Ten significant figures: exact enough for money, short enough to read back from the stored trade.
  return Number((b / a).toPrecision(10));
}

/**
 * The rate for a trade opened at `openedAt`: the latest reference day strictly before its opening day in
 * Frankfurt, within `maxGapDays` (a stale file never prices a trade). Null when none fits or a currency
 * isn't published.
 */
export function ecbRateFor(days: readonly EcbDay[], from: string, to: string, openedAt: Date, maxGapDays = 7): TradeFx | null {
  if (!(openedAt instanceof Date) || Number.isNaN(openedAt.getTime())) return null;
  // No conversion within one currency (0039 refuses an `fx` from the account's own currency).
  if (from.trim().toUpperCase() === to.trim().toUpperCase()) return null;
  const openDay = dateKeyIn(openedAt, ECB_ZONE);
  const floor = new Date(Date.parse(`${openDay}T00:00:00Z`) - maxGapDays * 86_400_000).toISOString().slice(0, 10);
  for (const day of days) {
    if (day.date >= openDay) continue;
    if (day.date < floor) return null;
    const rate = ecbCross(day, from, to);
    return rate === null ? null : { from: from.trim().toUpperCase(), rate, date: day.date, source: "ecb" };
  }
  return null;
}

/** The earliest opening instant a file of days can price (its oldest day, plus one): older needs the full history. */
export function ecbCovers(days: readonly EcbDay[], openedAt: Date): boolean {
  const oldest = days[days.length - 1];
  return !!oldest && dateKeyIn(openedAt, ECB_ZONE) > oldest.date;
}
