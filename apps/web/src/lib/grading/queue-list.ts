/**
 * The grading bar's "All trades" list (Ikram, 24 Dec 2026): trades that need a stop first, then the rest by
 * month, newest first, with each day named once, then the ones graded this session.
 */

export interface QueueListItem {
  readonly slug: string;
  /** "Fri, 4 Dec 2026", in the trader's zone. */
  readonly dateLabel: string;
  readonly openTime: string;
  readonly stop: boolean;
  readonly done: boolean;
}

export interface QueueListRow {
  readonly slug: string;
  /** "Fri 4" under a month, "4 Dec" elsewhere; null when it repeats the row above. */
  readonly day: string | null;
  readonly time: string;
}

export interface QueueListGroup {
  readonly kind: "stop" | "month" | "graded";
  readonly title: string;
  readonly rows: readonly QueueListRow[];
}

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

/** The label's parts. By the month's first three letters: some browsers write "Sept". */
function readDate(label: string) {
  const [, weekday = "", day = "", short = "", year = ""] = /^(\w+),? (\d+) (\w+) (\d{4})$/.exec(label) ?? [];
  const month = MONTHS.findIndex((m) => m.slice(0, 3) === short.slice(0, 3));
  return { weekday, day, short, year, month, sort: Number(year) * 10_000 + (month + 1) * 100 + Number(day) };
}

export function queueGroups(items: readonly QueueListItem[]): QueueListGroup[] {
  const read = items
    .map((item) => ({ ...item, date: readDate(item.dateLabel), time: item.openTime.slice(0, 5) }))
    .sort((a, b) => b.date.sort - a.date.sort || b.time.localeCompare(a.time));
  const groups = new Map<string, { kind: QueueListGroup["kind"]; title: string; items: typeof read }>();
  const put = (kind: QueueListGroup["kind"], title: string, item: (typeof read)[number]) => {
    const group = groups.get(title) ?? { kind, title, items: [] };
    group.items.push(item);
    groups.set(title, group);
  };
  for (const item of read) if (!item.done && item.stop) put("stop", "Stop needed", item);
  for (const item of read) if (!item.done && !item.stop) put("month", `${MONTHS[item.date.month] ?? ""} ${item.date.year}`.trim(), item);
  for (const item of read) if (item.done) put("graded", "Graded this session", item);
  return [...groups.values()].map(({ kind, title, items: rows }) => ({
    kind,
    title,
    rows: rows.map((row, i) => ({
      slug: row.slug,
      day: rows[i - 1]?.date.sort === row.date.sort ? null : kind === "month" ? `${row.date.weekday} ${row.date.day}` : `${row.date.day} ${row.date.short}`,
      time: row.time,
    })),
  }));
}
