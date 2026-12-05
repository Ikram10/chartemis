import type { ReactNode } from "react";
import { CumulativeRChart } from "@/components/charts/cumulative-r-chart";
import { Logo, LogoMark } from "@/components/glyphs/logo-mark";
import { ResultBadge } from "@/components/result-badge";
import { StatWidget } from "@/components/stat-widget";
import { ThemeToggle } from "@/components/theme-toggle";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { cumulativeR, FIXTURE_SUMMARY, FIXTURE_TRADES } from "@/lab/fixtures";
import { COLOUR_TOKENS, TEXT_TOKENS, THEME_IDS, UI_TOKENS, worstContrast } from "@/lab/tokens";
import { formatR } from "@/lib/format";
import { ChartsDemo, GlyphsDemo, KpiRowDemo } from "./charts-demo";
import { ControlsDemo, DataDisplayDemo, StatesDemo, TradeSemanticsDemo } from "./components-demo";
import { PrimitivesDemo } from "./primitives-demo";

function Section({ id, title, note, children }: { id: string; title: string; note?: string; children: ReactNode }) {
  return (
    <section aria-labelledby={id} className="flex flex-col gap-6">
      <div className="flex flex-col gap-1">
        <h2 id={id} className="type-section-title">
          {title}
        </h2>
        {note ? <p className="type-body max-w-3xl text-muted-foreground">{note}</p> : null}
      </div>
      {children}
    </section>
  );
}

const CONTRAST_TARGET: Record<string, number> = {
  ...Object.fromEntries(TEXT_TOKENS.map((name) => [name, 4.5])),
  ...Object.fromEntries(UI_TOKENS.map((name) => [name, 3])),
};

function Swatches() {
  return (
    <ul className="grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-4">
      {COLOUR_TOKENS.map((token) => {
        const target = CONTRAST_TARGET[token.name];
        return (
          <li key={token.name} className="card-surface flex flex-col overflow-hidden">
            <div
              className="h-16 border-b border-border"
              style={{ backgroundColor: `var(--ct-${token.name})` }}
              aria-hidden
            />
            <div className="flex flex-col gap-1 p-4">
              <p className="type-card-title">{token.name}</p>
              <p className="type-price text-muted-foreground">
                {token.value.midnight} · {token.value.marble}
              </p>
              {target ? (
                <p className="type-label text-muted-foreground">
                  Lowest contrast:{" "}
                  {THEME_IDS.map((theme) => `${theme} ${worstContrast(token.name, theme).ratio.toFixed(2)}`).join(" · ")}{" "}
                  (needs {target}:1)
                </p>
              ) : null}
            </div>
          </li>
        );
      })}
    </ul>
  );
}

const TYPE_SAMPLES: readonly { utility: string; spec: string; sample: string }[] = [
  { utility: "type-wordmark", spec: "Cinzel 600 · 22/28 · +8% · the logo wordmark", sample: "Chartemis" },
  { utility: "type-milestone", spec: "Inter 600 · 28/34 · −1% · journaling streak and milestone numerals (V1.1 P1-1)", sample: "13" },
  { utility: "type-signin-headline", spec: "Inter 600 · 28/34 · −1% · sign-in headline (V1.1 P1-1)", sample: "The anatomy of a perfect trade." },
  { utility: "type-kpi-hero", spec: "Inter 600 · 40/46 · tabular · the one hero per screen", sample: formatR(FIXTURE_SUMMARY.netR) },
  { utility: "type-kpi", spec: "Inter 600 · 32/38 · tabular", sample: formatR(FIXTURE_SUMMARY.netR) },
  { utility: "type-page-title", spec: "Inter 600 · 24/30 · −1%", sample: "Dashboard" },
  { utility: "type-section-title", spec: "Inter 600 · 20/28 · 0 · section headings, trade title", sample: "Design system" },
  { utility: "type-card-title", spec: "Inter 600 · 15/22", sample: "Trade win %" },
  { utility: "type-body", spec: "Inter 400 · 14/22", sample: "Grade execution, not outcome." },
  { utility: "type-label", spec: "Inter 500 · 12/18", sample: "Execution window" },
  { utility: "type-micro", spec: "Inter 500 · 11/16 · caps", sample: "London 07:00" },
  { utility: "type-price", spec: "JetBrains Mono 500 · 13/20", sample: "1.08425 → 1.08225 · 10.00 lots" },
];

const SLICE_TRADES = FIXTURE_TRADES.filter((t) => ["3 Nov", "5 Nov", "11 Nov", "16 Nov", "19 Nov"].includes(t.day));

export default function LabSystemPage() {
  const cumulative = cumulativeR();

  return (
    <main className="mx-auto flex w-full max-w-[1392px] flex-1 flex-col gap-12 px-6 py-8">
      <header className="flex items-center justify-between">
        <Logo />
        <ThemeToggle />
      </header>

      <div className="flex flex-col gap-2">
        <p className="type-micro text-muted-foreground">Design lab · Phase 1B</p>
        <h1 className="type-page-title">Design system</h1>
        <p className="type-body max-w-3xl text-muted-foreground">
          Every token, primitive, component, chart and glyph the V1 screens use, on the fixture month (2–19 Nov 2026,
          FTMO 100k, USD).
        </p>
      </div>

      <Section
        id="slice"
        title="First slice"
        note="Stat widget, result badge, cumulative chart and logo mark, on fixture values."
      >
        <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 xl:grid-cols-4">
          <StatWidget
            label="Net R"
            value={FIXTURE_SUMMARY.netR}
            format="r"
            signed
            definition="Sum of the R of every live trade, after commission and swap."
            detail={`${FIXTURE_SUMMARY.trades} trades`}
          />
          <StatWidget
            label="Trade win %"
            value={FIXTURE_SUMMARY.winRatePct}
            format="percent"
            definition="Wins ÷ live trades. A trade inside the account's breakeven band (±0.1R by default) is not a win."
            detail={`${FIXTURE_SUMMARY.wins} W · ${FIXTURE_SUMMARY.breakevens} BE · ${FIXTURE_SUMMARY.losses} L`}
          />
          <StatWidget
            label="Profit factor"
            value={FIXTURE_SUMMARY.profitFactor}
            format="ratio"
            definition="Gross profit ÷ gross loss."
            detail={`${FIXTURE_SUMMARY.trades} trades`}
          />
          <StatWidget
            label="Avg win"
            value={FIXTURE_SUMMARY.avgWinR}
            format="r"
            signed
            definition="Average R of winning trades, after costs."
            detail={`Avg loss ${formatR(FIXTURE_SUMMARY.avgLossR)}`}
          />
        </div>

        <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
          <section className="card-surface flex flex-col gap-4 p-5 xl:col-span-2">
            <div className="flex items-start justify-between">
              <div className="flex flex-col gap-1">
                <h3 className="type-label text-muted-foreground">Cumulative net R</h3>
                <p className="type-kpi text-laurel">{formatR(FIXTURE_SUMMARY.netR)}</p>
              </div>
              <p className="type-label text-muted-foreground">2–19 Nov 2026 · {FIXTURE_SUMMARY.trades} trades</p>
            </div>
            <CumulativeRChart data={cumulative} className="min-h-[260px] flex-1" />
          </section>

          <section className="card-surface flex flex-col gap-4 p-5">
            <h3 className="type-card-title">Result badge</h3>
            <p className="type-label text-muted-foreground">
              Win, loss or breakeven from net R. Always an icon, a word and a signed value.
            </p>
            <div className="flex flex-wrap gap-2">
              <ResultBadge r={1.95} />
              <ResultBadge r={-1} />
              <ResultBadge r={0.02} />
              <ResultBadge r={0.1} />
              <ResultBadge r={-0.11} />
            </div>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Day</TableHead>
                  <TableHead>Symbol</TableHead>
                  <TableHead className="text-right">Result</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {SLICE_TRADES.map((t) => (
                  <TableRow key={t.day}>
                    <TableCell>{t.day}</TableCell>
                    <TableCell className="type-price">{t.pair}</TableCell>
                    <TableCell className="text-right">
                      <ResultBadge r={t.r} />
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </section>
        </div>

        <section className="card-surface flex flex-col gap-4 p-5">
          <h3 className="type-card-title">Logo mark</h3>
          <p className="type-label text-muted-foreground">
            Crescent moon pierced by an arrow (brass on Midnight, ink on Marble), at 16, 24, 32 and 64 px, and with the wordmark.
          </p>
          <div className="flex flex-wrap items-end gap-8">
            {[16, 24, 32, 64].map((size) => (
              <div key={size} className="flex flex-col items-center gap-2">
                <LogoMark size={size} title={`Chartemis mark at ${size} pixels`} />
                <span className="type-micro text-muted-foreground">{size}px</span>
              </div>
            ))}
            <Logo size={32} />
          </div>
        </section>
      </Section>

      <Section
        id="kpi-row"
        title="KPI row"
        note="The Dashboard's first row. Each widget pairs its numeral with a small visual; the counts and amounts are always written out."
      >
        <KpiRowDemo />
      </Section>

      <Section id="charts" title="Charts" note="One shared theme: 2px lines, rounded bars, a recessive grid, a tooltip on every chart.">
        <ChartsDemo />
      </Section>

      <Section
        id="trade-semantics"
        title="Trade semantics"
        note="How results, grades and data problems are shown. Laurel and terracotta for win and loss, crimson only for rule breaks, ochre for warnings; always with an icon or a word."
      >
        <TradeSemanticsDemo />
      </Section>

      <Section id="data-display" title="Data display">
        <DataDisplayDemo />
      </Section>

      <Section id="controls" title="Controls">
        <ControlsDemo />
      </Section>

      <Section id="states" title="States">
        <StatesDemo />
      </Section>

      <Section
        id="glyphs"
        title="Glyphs"
        note="Seven glyphs on one grid. They appear only at the signature moments named under each; everything else uses plain icons."
      >
        <GlyphsDemo />
      </Section>

      <Section
        id="colour"
        title="Colour"
        note="Every token in both themes (Midnight · Marble). Ratios are the lowest each colour reaches on any ground, including the gradient end and the marble veining."
      >
        <Swatches />
      </Section>

      <Section id="type" title="Type" note="Three voices: Cinzel for the wordmark only, Inter for the interface, JetBrains Mono for prices.">
        <div className="card-surface flex flex-col divide-y divide-border px-5">
          {TYPE_SAMPLES.map((row) => (
            <div key={row.utility} className="grid grid-cols-[220px_1fr] items-baseline gap-6 py-4">
              <div className="flex flex-col">
                <span className="type-price">{row.utility}</span>
                <span className="type-label text-muted-foreground">{row.spec}</span>
              </div>
              <p className={row.utility}>{row.sample}</p>
            </div>
          ))}
        </div>
      </Section>

      <Section
        id="surfaces"
        title="Surfaces, radius and spacing"
        note="Cards sit on elevation, not borders: a top highlight in Midnight, a soft shadow in Marble. Borders are for tables and inputs."
      >
        <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
          <div className="card-surface flex flex-col gap-1 p-5">
            <p className="type-card-title">Surface</p>
            <p className="type-label text-muted-foreground">Cards and panels · radius 12 · padding 20</p>
          </div>
          <div className="flex flex-col gap-1 rounded-md bg-raised p-5">
            <p className="type-card-title">Raised</p>
            <p className="type-label text-muted-foreground">Hover rows, menus, inputs · radius 8</p>
          </div>
          <div className="flex flex-col gap-1 rounded-sm border border-border p-5">
            <p className="type-card-title">Border</p>
            <p className="type-label text-muted-foreground">Tables and inputs only · radius 6 for chips</p>
          </div>
        </div>
      </Section>

      <Section id="primitives" title="Primitives" note="shadcn/ui on Base UI, restyled to the tokens. Every control is keyboard reachable with a visible focus ring (brass on Midnight, moonlight on Marble).">
        <PrimitivesDemo />
      </Section>
    </main>
  );
}
