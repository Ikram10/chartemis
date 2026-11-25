import type { Metadata } from "next";
import Link from "next/link";
import { Logo } from "@/components/glyphs/logo-mark";
import { PageHeader } from "@/components/shell/page-header";
import { ThemeToggle } from "@/components/theme-toggle";
import { TitleFontSwitch, type TitleFont } from "../title-font";

export const metadata: Metadata = { title: "Title font trial · Design lab" };

/** Real page titles from the app, so the voices are compared on the words Ikram reads daily. */
const TITLES: readonly { breadcrumb: string; title: string }[] = [
  { breadcrumb: "Tracking", title: "Trades" },
  { breadcrumb: "Tracking", title: "Models" },
  { breadcrumb: "Tracking", title: "Progress Tracker" },
  { breadcrumb: "Settings", title: "Add account" },
];

const VOICES: readonly { font: TitleFont; name: string; spec: string }[] = [
  { font: "cinzel", name: "Cinzel (today)", spec: "Cinzel 600 · 28/34 · +3%" },
  { font: "inter", name: "Inter 28 (trial)", spec: "Inter 600 · 28/34 · −1%" },
  { font: "inter-24", name: "Inter 24 (trial)", spec: "Inter 600 · 24/30 · −1%" },
];

/**
 * Q-E (Phase 3R-0b): page titles in Cinzel against Inter at 28 and 24, on the Dashboard's top bar,
 * header and KPI row (so the title can be judged against the wordmark and the 40px hero), and on
 * real titles. Slogans, the wordmark, streaks and milestones stay Cinzel either way. The switch
 * at the top applies the choice to every lab screen.
 */
export default function TitleFontTrialPage() {
  return (
    <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-10 px-6 py-10">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-col gap-1">
          <Link href="/lab" className="type-label text-muted-foreground hover:text-foreground">
            Design lab
          </Link>
          <h1 className="type-page-title">Title font trial</h1>
          <p className="type-body max-w-[68ch] text-muted-foreground">
            Page titles in Cinzel or Inter. The switch applies to every lab screen in this browser; the real app keeps Cinzel
            until you decide. Slogans, the wordmark, streaks and milestones stay Cinzel either way.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <TitleFontSwitch />
          <ThemeToggle />
        </div>
      </header>

      <section aria-labelledby="dashboard-top" className="flex flex-col gap-6">
        <h2 id="dashboard-top" className="type-card-title">
          Dashboard top: wordmark, title and KPI row
        </h2>
        {VOICES.map((v) => (
          <div key={v.font} data-title-font={v.font} className="flex flex-col gap-4 border-t border-border pt-4">
            <p className="type-micro text-muted-foreground">
              {v.name} · {v.spec}
            </p>
            <div className="flex h-12 items-center border-b border-border">
              <Logo />
            </div>
            <PageHeader
              breadcrumb="Tracking"
              title="Dashboard"
              slogan="Trust the data. Execute the edge."
              soon
              dateRange="Nov 2026"
              account="FTMO 100k · Challenge"
            />
            <div className="grid grid-cols-3 gap-4">
              <div className="card-surface flex flex-col gap-1 p-5">
                <p className="type-label text-muted-foreground">Net R</p>
                <p className="type-kpi-hero tabular-nums text-laurel">+10.57R</p>
              </div>
              <div className="card-surface flex flex-col gap-1 p-5">
                <p className="type-label text-muted-foreground">Trade win %</p>
                <p className="type-kpi tabular-nums">42%</p>
              </div>
              <div className="card-surface flex flex-col gap-1 p-5">
                <p className="type-label text-muted-foreground">Profit factor</p>
                <p className="type-kpi tabular-nums">3.54</p>
              </div>
            </div>
          </div>
        ))}
      </section>

      <section aria-labelledby="page-titles" className="flex flex-col gap-4">
        <h2 id="page-titles" className="type-card-title">
          Page titles
        </h2>
        <div className="grid gap-6 md:grid-cols-3">
          {VOICES.map((v) => (
            <div key={v.font} data-title-font={v.font} className="flex flex-col gap-5 border-t border-border pt-4">
              <p className="type-micro text-muted-foreground">
                {v.name} · {v.spec}
              </p>
              {TITLES.map((t) => (
                <div key={t.title} className="flex flex-col gap-1">
                  <p className="type-label text-muted-foreground">{t.breadcrumb}</p>
                  <p className="type-page-title">{t.title}</p>
                </div>
              ))}
              <div className="flex items-baseline gap-3 border-t border-border pt-5">
                <p className="type-trade-title">EURUSD</p>
                <p className="type-label text-muted-foreground">Mon, 16 Nov 2026 · trade page title</p>
              </div>
            </div>
          ))}
        </div>
      </section>
    </main>
  );
}
