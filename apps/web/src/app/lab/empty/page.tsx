import type { Route } from "next";
import Link from "@/components/ui/link";
import { Logo } from "@/components/glyphs/logo-mark";
import { ThemeToggle } from "@/components/theme-toggle";

const SCREENS = [
  ["dashboard", "Dashboard", "Five KPIs with no data yet and one next step: Import trades."],
  ["trades", "Trades", "No trading days yet."],
  ["reports", "Reports", "Reports fill in after your first trades."],
  ["models", "Models", "The three models ready, with no trades."],
  ["progress", "Progress Tracker", "Today's rules open or not applicable at 06:45; no streak yet."],
  ["start-my-day", "Today", "0 of 3 done; no trades to grade."],
  ["loading", "Loading", "The arrow-in-flight loader and Dashboard skeletons."],
] as const;

/** Empty states for a brand-new account (Ikram, 21 Nov 2026): Chartemis starts with no data. */
export default function LabEmptyIndex() {
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-8 px-6 py-10">
      <header className="flex items-center justify-between">
        <Logo />
        <ThemeToggle />
      </header>
      <div className="flex flex-col gap-2">
        <h1 className="type-page-title">Empty states</h1>
        <p className="type-body text-muted-foreground">A brand-new account on Monday 23 Nov at 06:45: set up, nothing imported yet.</p>
      </div>
      <ul className="flex flex-col gap-3">
        {SCREENS.map(([id, title, description]) => (
          <li key={id}>
            <Link href={`/lab/empty/${id}` as Route} className="card-surface flex flex-col gap-1 p-5 outline-none transition-colors hover:bg-raised focus-visible:ring-2 focus-visible:ring-ring">
              <span className="type-card-title">{title}</span>
              <span className="type-label text-muted-foreground">{description}</span>
            </Link>
          </li>
        ))}
      </ul>
    </main>
  );
}
