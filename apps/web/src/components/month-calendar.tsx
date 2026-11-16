import { NotebookPen } from "lucide-react";
import { resultOf } from "@/components/result-badge";
import { formatR } from "@/lib/format";
import { cn } from "@/lib/utils";

export interface CalendarDay {
  /** Net R for the day; omit for a day without trades. */
  readonly r?: number;
  readonly trades?: number;
  /** A journal entry exists for the day (no-trade days can be journaled too). */
  readonly journaled?: boolean;
}

export interface MonthCalendarProps {
  readonly year: number;
  /** 1–12 */
  readonly month: number;
  /** Keyed by day of month. */
  readonly days: Readonly<Record<number, CalendarDay>>;
  /** Day of month to mark as today. */
  readonly today?: number;
  readonly className?: string;
}

const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"] as const;

const TINT = {
  win: "bg-[color-mix(in_srgb,var(--color-laurel)_var(--tint-strength),transparent)]",
  loss: "bg-[color-mix(in_srgb,var(--color-terracotta)_var(--tint-strength),transparent)]",
} as const;

/** Month grid with a weekly-total column and a journal icon on logged days (design-direction §2.2). */
export function MonthCalendar({ year, month, days, today, className }: MonthCalendarProps) {
  const first = new Date(Date.UTC(year, month - 1, 1));
  const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const lead = (first.getUTCDay() + 6) % 7; // Monday-first
  const cells: (number | null)[] = [
    ...Array.from({ length: lead }, () => null),
    ...Array.from({ length: daysInMonth }, (_, i) => i + 1),
  ];
  while (cells.length % 7 !== 0) cells.push(null);
  const weeks = Array.from({ length: cells.length / 7 }, (_, i) => cells.slice(i * 7, i * 7 + 7));
  const title = first.toLocaleDateString("en-GB", { month: "long", year: "numeric", timeZone: "UTC" });

  return (
    <table className={cn("w-full table-fixed border-separate border-spacing-1", className)}>
      <caption className="sr-only">{title}: net R per day and per week</caption>
      <thead>
        <tr>
          {WEEKDAYS.map((d) => (
            <th key={d} scope="col" className="type-micro pb-1 text-left text-muted-foreground">
              {d}
            </th>
          ))}
          <th scope="col" className="type-micro pb-1 text-right text-muted-foreground">
            Week
          </th>
        </tr>
      </thead>
      <tbody>
        {weeks.map((week, index) => {
          const traded = week.filter((d): d is number => d !== null && days[d]?.r !== undefined);
          const total = traded.reduce((sum, d) => sum + (days[d]!.r ?? 0), 0);
          const count = traded.reduce((sum, d) => sum + (days[d]!.trades ?? 0), 0);
          return (
            <tr key={index}>
              {week.map((day, column) => {
                if (day === null) return <td key={`blank-${column}`} aria-hidden />;
                const data = days[day];
                const r = data?.r;
                const result = r === undefined ? null : resultOf(r);
                const tone = result === "win" ? TINT.win : result === "loss" ? TINT.loss : "";
                return (
                  <td
                    key={day}
                    aria-current={day === today ? "date" : undefined}
                    className={cn(
                      "h-16 rounded-md bg-raised p-2 align-top",
                      tone,
                      day === today && "ring-1 ring-inset ring-ring",
                    )}
                  >
                    <div className="flex items-start justify-between">
                      <span className="type-label text-muted-foreground">{day}</span>
                      {data?.journaled ? (
                        <NotebookPen aria-label="Journaled" strokeWidth={1.5} className="size-3.5 text-muted-foreground" />
                      ) : null}
                    </div>
                    {r !== undefined ? (
                      <p
                        className={cn(
                          "type-label mt-1 font-semibold tabular-nums",
                          result === "win" ? "text-laurel" : result === "loss" ? "text-terracotta" : "text-muted-foreground",
                        )}
                      >
                        {formatR(r)}
                      </p>
                    ) : null}
                  </td>
                );
              })}
              <td className="h-16 p-2 text-right align-top">
                {count > 0 ? (
                  <>
                    <p
                      className={cn(
                        "type-label font-semibold tabular-nums",
                        resultOf(total) === "win"
                          ? "text-laurel"
                          : resultOf(total) === "loss"
                            ? "text-terracotta"
                            : "text-muted-foreground",
                      )}
                    >
                      {formatR(total)}
                    </p>
                    <p className="type-label text-muted-foreground tabular-nums">
                      {count} {count === 1 ? "trade" : "trades"}
                    </p>
                  </>
                ) : null}
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}
