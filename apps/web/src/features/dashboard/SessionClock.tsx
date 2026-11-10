import { useEffect, useState } from "react";
import {
  executionWindowAt,
  formatUkTime,
  isDstMismatch,
  sessionAt,
  sessionScheduleForUkDate,
  SESSIONS,
  ukDateKey,
} from "@chartemis/core";

function useNow(intervalMs = 15_000): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), intervalMs);
    return () => clearInterval(id);
  }, [intervalMs]);
  return now;
}

const DOT: Record<string, string> = {
  asia: "bg-sky-400",
  frankfurt: "bg-moon-500",
  london: "bg-gain",
  lull: "bg-night-600",
  newYork: "bg-warn",
};

/** Live UK clock with the current session, execution window and today's schedule (playbook §1). */
export function SessionClock() {
  const now = useNow();
  const session = sessionAt(now);
  const window = executionWindowAt(now);
  const mismatch = isDstMismatch(now);
  const schedule = sessionScheduleForUkDate(ukDateKey(now));

  return (
    <section className="rounded-xl border border-night-700 bg-night-900 p-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="text-xs uppercase tracking-wider text-moon-500">UK time</div>
          <div className="tabular mt-1 font-mono text-4xl font-semibold">{formatUkTime(now)}</div>
        </div>
        <div className="text-right">
          <div className="text-xs uppercase tracking-wider text-moon-500">Now</div>
          <div className="mt-1 text-lg font-medium">{session ? session.label : "Outside sessions"}</div>
          <div className="text-sm">
            {window ? (
              <span className="text-gain">Execution window {window.tag}</span>
            ) : session && !session.entriesAllowed ? (
              <span className="text-moon-500">No entries</span>
            ) : (
              <span className="text-moon-500">No execution window</span>
            )}
          </div>
        </div>
      </div>

      {mismatch && (
        <div className="mt-4 rounded-md border border-warn/40 bg-warn/10 px-3 py-2 text-sm text-warn">
          DST mismatch week — sessions run 1 hour earlier in UK time (playbook §1).
        </div>
      )}

      <ul className="mt-6 grid grid-cols-1 gap-2 sm:grid-cols-5">
        {schedule.map((b) => {
          const def = SESSIONS.find((s) => s.id === b.id)!;
          const active = session?.id === b.id;
          return (
            <li
              key={b.id}
              className={`rounded-lg border px-3 py-2 ${active ? "border-arrow-500 bg-night-800" : "border-night-700"}`}
            >
              <div className="flex items-center gap-2 text-sm font-medium">
                <span className={`h-2 w-2 rounded-full ${DOT[b.id]}`} />
                {b.label}
              </div>
              <div className="tabular mt-1 font-mono text-xs text-moon-500">
                {formatUkTime(b.start)}–{formatUkTime(b.end)}
              </div>
              {!def.entriesAllowed && <div className="mt-0.5 text-[11px] text-night-600">no entries</div>}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
