/** The day after a "YYYY-MM-DD" date. */
export const nextDate = (d: string): string => {
  const [y, m, day] = d.split("-").map(Number) as [number, number, number];
  return new Date(Date.UTC(y, m - 1, day + 1)).toISOString().slice(0, 10);
};

/** The next Monday–Friday after a "YYYY-MM-DD" date (V1.1 P1-9, F14): replay goes day by day. */
export const nextMarketDay = (d: string): string => {
  let next = nextDate(d);
  for (let i = 0; i < 3; i++) {
    const wd = new Date(`${next}T00:00:00Z`).getUTCDay();
    if (wd !== 0 && wd !== 6) break;
    next = nextDate(next);
  }
  return next;
};

/** Where a session's next trade starts (V1.2 P2-b): the market day after its latest trade, else its first market date. */
export const sessionNextDate = (lastTradeDate: string | null, rangeFrom: string): string => (lastTradeDate ? nextMarketDay(lastTradeDate) : rangeFrom);
