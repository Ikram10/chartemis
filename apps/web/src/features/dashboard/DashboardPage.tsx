import { SessionClock } from "./SessionClock";
import { NAV } from "../../app/nav";

export function DashboardPage() {
  const next = NAV.filter((n) => n.phase === 1);
  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold">Dashboard</h1>
      <SessionClock />
      <section className="rounded-xl border border-dashed border-night-600 bg-night-900 p-6">
        <div className="text-sm font-medium text-arrow-400">Next: Phase 1 — Core journal</div>
        <ul className="mt-3 space-y-1 text-sm text-moon-500">
          {next.map((n) => (
            <li key={n.path}>
              <span className="text-moon-100">{n.label}</span> — {n.summary}
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
