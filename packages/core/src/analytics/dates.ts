/**
 * Day keys (`YYYY-MM-DD`) as calendar dates, independent of any time zone: the caller has already
 * placed each trade on its day in the user's zone. Weeks start on Monday (design-direction §4).
 */

const DAY_KEY = /^(\d{4})-(\d{2})-(\d{2})$/;

function parts(key: string): [number, number, number] {
  const m = DAY_KEY.exec(key);
  if (!m) throw new Error(`Not a day key: "${key}"`);
  return [Number(m[1]), Number(m[2]), Number(m[3])];
}

const asUtc = (key: string) => {
  const [y, m, d] = parts(key);
  return new Date(Date.UTC(y, m - 1, d));
};

const keyOf = (date: Date) => date.toISOString().slice(0, 10);

export const isDayKey = (key: string) => DAY_KEY.test(key) && keyOf(asUtc(key)) === key;

export function addDays(key: string, days: number): string {
  const d = asUtc(key);
  d.setUTCDate(d.getUTCDate() + days);
  return keyOf(d);
}

/** 0 = Monday … 6 = Sunday. */
export const weekdayOf = (key: string): number => (asUtc(key).getUTCDay() + 6) % 7;

export const mondayOf = (key: string): string => addDays(key, -weekdayOf(key));

/** `YYYY-MM` */
export const monthOf = (key: string): string => key.slice(0, 7);

/** Every day key from `from` to `to`, both included; empty when `to` is before `from`. */
export function daysBetween(from: string, to: string): string[] {
  const out: string[] = [];
  for (let k = from; k <= to; k = addDays(k, 1)) out.push(k);
  return out;
}

export const daysInMonth = (year: number, month: number): number => new Date(Date.UTC(year, month, 0)).getUTCDate();

export const MONTH_NAMES = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"] as const;
