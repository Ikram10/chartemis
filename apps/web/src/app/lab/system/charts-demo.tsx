
import type { ReactNode } from "react";
import { FIXTURE_SECTIONS } from "@/lab/fixture-review";
import { ScoreBar, ScoreRadar } from "@/components/charts/score-radar";
import { DailyRBars, DrawdownChart, TradeTimeScatter } from "@/components/charts/series-charts";
import { BowGlyph, LaurelGlyph, MeanderBorder, MOON_PHASES, MoonPhaseGlyph, OwlGlyph } from "@/components/glyphs/glyphs";
import { LogoMark } from "@/components/glyphs/logo-mark";
import { ColumnGlyph } from "@/components/states";
import { KpiRow } from "@/components/dashboard/kpi-row";
import { FIXTURE_SUMMARY } from "@/lab/fixtures";
import { dailyR, drawdownSeries, HEALTH_PLACEHOLDER, timePoints } from "@/lab/system-data";

function Card({ title, note, children, className }: { title: string; note?: string; children: ReactNode; className?: string }) {
  return (
    <section className={`card-surface flex flex-col gap-4 p-5 ${className ?? ""}`}>
      <div className="flex flex-col gap-1">
        <h3 className="type-card-title">{title}</h3>
        {note ? <p className="type-label text-muted-foreground">{note}</p> : null}
      </div>
      {children}
    </section>
  );
}

function Placeholder({ children }: { children: ReactNode }) {
  return (
    <p className="type-micro w-fit rounded-sm bg-[color-mix(in_srgb,var(--color-ochre)_var(--tint-strength),transparent)] px-2 py-0.5 text-ochre">
      {children}
    </p>
  );
}

/** The Dashboard's first row (design-direction §2.2), shared with /lab/dashboard. */
export function KpiRowDemo() {
  return <KpiRow />;
}

export function ChartsDemo() {
  const discipline = FIXTURE_SECTIONS.map((s, i) => ({ label: s.numeral ?? String(s.star), name: s.title, value: FIXTURE_SUMMARY.starPassRatesPct[i]! }));

  return (
    <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
      <Card title="Health score" note="Six axes from the Health score definition. The score itself is a Phase 5 calculation.">
        <div className="flex flex-col items-center gap-4">
          <Placeholder>Placeholder shape, not computed</Placeholder>
          <ScoreRadar title="Health score (placeholder values)" axes={HEALTH_PLACEHOLDER} showValues={false} />
          <div className="flex w-full items-end justify-between gap-6">
            <div className="flex flex-col gap-1">
              <p className="type-label text-muted-foreground">Health score</p>
              <p className="type-kpi text-muted-foreground" aria-label="Not computed">
                —
              </p>
            </div>
            <ScoreBar value={null} label="Health score" />
          </div>
          <dl className="type-label grid w-full grid-cols-3 gap-x-6 gap-y-1.5 text-muted-foreground">
            {HEALTH_PLACEHOLDER.map((axis) => (
              <div key={axis.name} className="flex justify-between gap-2">
                <dt>{axis.name}</dt>
                <dd className="tabular-nums">weight {axis.weight}</dd>
              </div>
            ))}
          </dl>
        </div>
      </Card>
      <Card title="Discipline score" note="Pass rate of each rubric star over the 11 reviewed trades.">
        <div className="flex flex-col items-center gap-4">
          <ScoreRadar title="Discipline score" axes={discipline} labelVoice="display" />
          <div className="flex w-full items-end justify-between gap-6">
            <div className="flex flex-col gap-1">
              <p className="type-label text-muted-foreground">Discipline score</p>
              <p className="type-kpi">{FIXTURE_SUMMARY.disciplineScore}</p>
            </div>
            <ScoreBar value={FIXTURE_SUMMARY.disciplineScore} label="Discipline score" />
          </div>
          <dl className="type-label grid w-full grid-cols-3 gap-x-6 gap-y-1.5">
            {discipline.map((axis) => (
              <div key={axis.name} className="flex justify-between gap-2">
                <dt className="text-muted-foreground">
                  <span className="font-display">{axis.label}</span> {axis.name}
                </dt>
                <dd className="tabular-nums">{axis.value}%</dd>
              </div>
            ))}
          </dl>
        </div>
      </Card>
      <Card title="Net daily R" note="One bar per day with a trade.">
        <DailyRBars data={dailyR()} />
      </Card>
      <Card title="Drawdown" note="Distance below the running peak of cumulative net R.">
        <DrawdownChart data={drawdownSeries()} />
      </Card>
      <Card
        title="Trade time performance"
        note="Net R by open time (UK). The duration scatter comes with the Dashboard screen in 1C; the fixtures now carry exit times."
        className="xl:col-span-2"
      >
        <TradeTimeScatter data={timePoints()} />
      </Card>
    </div>
  );
}

function Specimen({ name, where, children }: { name: string; where: string; children: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-3 text-center">
      <div className="flex h-24 items-center justify-center gap-4">{children}</div>
      <div className="flex flex-col">
        <span className="type-card-title">{name}</span>
        <span className="type-label text-muted-foreground">{where}</span>
      </div>
    </div>
  );
}

/** The seven glyphs, each shown large and at interface size, with the one place it belongs. */
export function GlyphsDemo() {
  return (
    <div className="card-surface grid grid-cols-2 gap-x-6 gap-y-10 p-8 md:grid-cols-4 xl:grid-cols-7">
      <Specimen name="Crescent and arrow" where="Logo">
        <LogoMark size={72} />
        <LogoMark size={24} />
      </Specimen>
      <Specimen name="Laurel" where="Streak milestones, A+ review">
        <LaurelGlyph size={72} className="text-bronze" />
        <LaurelGlyph size={24} className="text-bronze" />
      </Specimen>
      <Specimen name="Moon phases" where="Session indicator, Start My Day">
        <div className="flex items-center gap-1.5">
          {MOON_PHASES.map((phase) => (
            <MoonPhaseGlyph key={phase} phase={phase} size={24} title={`${phase} moon`} />
          ))}
        </div>
      </Specimen>
      <Specimen name="Bow" where="Start My Day">
        <BowGlyph size={72} className="text-bronze" />
        <BowGlyph size={24} className="text-bronze" />
      </Specimen>
      <Specimen name="Owl" where="Automatic insights">
        <OwlGlyph size={72} className="text-bronze" />
        <OwlGlyph size={24} className="text-bronze" />
      </Specimen>
      <Specimen name="Column" where="Empty states">
        <ColumnGlyph size={72} />
      </Specimen>
      <Specimen name="Meander" where="Dividers at signature moments">
        <MeanderBorder units={6} size={28} className="text-bronze" />
      </Specimen>
    </div>
  );
}
