"use client";

import { verdictLabel } from "@/lib/grading/labels";
import { activeGroups, activeRules } from "@chartemis/core";
import { MoreVertical } from "lucide-react";
import { useRouter } from "next/navigation";
import { GradeMark } from "@/components/grade-mark";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import type { Route } from "next";
import Link from "@/components/ui/link";
import { isSmallSample, LowSamplePill } from "@/components/sample-size";
import { EmptyState } from "@/components/states";
import { AmountText, pct, ratio, SignedRText } from "@/components/reports/stat-parts";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { RulesEditor } from "./rules-editor";
import { LIVE_MODEL_TABS, NEXT_MODEL_TAB_LABEL, NEXT_MODEL_TABS, type NextModelTab } from "./tabs";
import { NextModelIcon, passMarkLabel, plural } from "./shared";
import { formatPlannedR, pairLabel, roundTo } from "@/lib/format";
import { useFigures, useModels, useModelsBackend, type ModelEntry, type SaveStatus } from "./store";



function Figure({ label, children, muted }: { label: string; children: React.ReactNode; muted?: boolean }) {
  return (
    <div className="flex flex-col gap-1">
      <dt className="type-label text-muted-foreground">{label}</dt>
      <dd className={cn("text-base font-semibold tabular-nums", muted && "text-muted-foreground")}>{children}</dd>
    </div>
  );
}

/**
 * A model's page (3R): the breadcrumb says "Models", the title is the model's own name (3R-0b
 * review: one "Models", not three), then its figures and tabs. Taxonomy and Versions are gone:
 * tags live in one library, and graded trades keep a snapshot of their rules.
 */
export function NextModelPage({ slug, tab, initialStatus }: { slug: string; tab: NextModelTab; initialStatus?: SaveStatus }) {
  const entry = useModels((s) => s.entries.find((m) => m.slug === slug));
  const setArchived = useModels((s) => s.setArchived);
  const addModel = useModels((s) => s.addModel);
  const { basePath, local } = useModelsBackend();
  const figures = useFigures();
  const router = useRouter();
  if (!entry) {
    return (
      <EmptyState
        title={local ? "This model isn't in this lab session" : "This model isn't here any more"}
        description={local ? "Models you add in the lab live until the page is reloaded." : "It may have been deleted in another tab."}
        action={
          <Link href={basePath as Route} className={buttonVariants({ variant: "secondary" })}>
            Back to Models
          </Link>
        }
      />
    );
  }
  const { model, templateKey } = entry;
  const f = figures.model(entry);
  const stats = f?.stats ?? null;
  const discipline = f?.discipline ?? { score: null, graded: 0 };
  const muted = stats ? isSmallSample(stats.trades) : false;
  const base = `${basePath}/${entry.slug}`;
  const duplicate = async () => {
    const result = await addModel({ kind: "duplicate", id: model.id });
    if (result.ok) router.push(`${basePath}/${result.slug}/rules` as Route);
  };

  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-col gap-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex flex-col gap-1">
            <Link href={basePath as Route} className="type-label text-muted-foreground underline-offset-4 hover:text-foreground hover:underline">
              Models
            </Link>
            <h1 className="flex items-center gap-2 type-page-title">
              <NextModelIcon templateKey={templateKey} className="size-5" />
              {model.name}
              {model.archived ? <span className="rounded-sm border border-border px-1.5 type-label text-muted-foreground">Archived</span> : null}
            </h1>
            {model.description ? <p className="type-body text-muted-foreground">{model.description}</p> : null}
          </div>
          <DropdownMenu>
            <DropdownMenuTrigger
              aria-label={`${model.name} actions`}
              className="inline-flex size-9 items-center justify-center rounded-md text-muted-foreground outline-none hover:bg-raised focus-visible:ring-2 focus-visible:ring-ring"
            >
              <MoreVertical aria-hidden strokeWidth={1.5} className="size-4" />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-48">
              <DropdownMenuItem render={<Link href={`${base}/rules` as Route} />}>Edit rules</DropdownMenuItem>
              <DropdownMenuItem onClick={() => void duplicate()}>Duplicate</DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem onClick={() => setArchived(model.id, !model.archived)}>{model.archived ? "Restore model" : "Archive model"}</DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
        {tab === "rules" ? (
          <p className="flex flex-wrap gap-x-4 gap-y-1 type-label text-muted-foreground">
            {stats ? (
              <>
                <span>
                  Net <AmountText amount={stats.net} muted={muted} rOnly={figures.rOnly} />
                </span>
                <span className={cn(discipline.graded < 10 && "text-muted-foreground")}>
                  Discipline {pct(discipline.score)} · {discipline.graded} graded
                </span>
                <span>
                  {stats.wins} W / {stats.breakevens} BE / {stats.losses} L · {plural(stats.trades, "trade")}
                </span>
              </>
            ) : (
              <span>No graded trades yet.</span>
            )}
          </p>
        ) : (
        <section aria-labelledby="model-figures" className="card-surface p-5">
          <h2 id="model-figures" className="sr-only">
            Figures
          </h2>
          {stats ? (
            <dl className="grid grid-cols-2 gap-4 md:grid-cols-6">
              <div className="col-span-2 flex flex-col gap-1">
                <dt className="type-label text-muted-foreground">Net result · {plural(stats.trades, "trade")}</dt>
                <dd>
                  <AmountText amount={stats.net} muted={muted} className="type-kpi-hero" rOnly={figures.rOnly} />
                </dd>
              </div>
              <Figure label="Win rate" muted={muted}>
                {pct(stats.winRatePct)}
              </Figure>
              <Figure label="Profit factor" muted={muted}>
                {ratio(stats.profitFactor)}
              </Figure>
              <Figure label={`Discipline · ${discipline.graded} graded`} muted={discipline.graded < 10}>
                {pct(discipline.score)}
              </Figure>
              <Figure label="Win / BE / loss" muted={muted}>
                {stats.wins} / {stats.breakevens} / {stats.losses}
              </Figure>
            </dl>
          ) : (
            <p className="type-body text-muted-foreground">No graded trades yet. The figures fill in from the first trade you grade against this model.</p>
          )}
          {stats && muted ? (
            <div className="mt-3">
              <LowSamplePill text="Fewer than 10 trades: the figures are greyed." />
            </div>
          ) : null}
        </section>
        )}
      </header>

      <nav aria-label={`${model.name} sections`} className="flex flex-wrap gap-x-6 border-b border-border">
        {(local ? NEXT_MODEL_TABS : LIVE_MODEL_TABS).map((t) => (
          <Link
            key={t}
            href={(t === "overview" ? base : `${base}/${t}`) as Route}
            aria-current={t === tab ? "page" : undefined}
            className={cn(
              "inline-flex h-10 items-center border-b-2 px-1 pointer-coarse:h-11 pointer-coarse:min-w-11 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring",
              t === tab ? "border-primary font-medium text-foreground" : "border-transparent text-muted-foreground hover:text-foreground",
            )}
          >
            {NEXT_MODEL_TAB_LABEL[t]}
          </Link>
        ))}
      </nav>

      {tab === "rules" ? (
        <RulesEditor entry={entry} initialStatus={initialStatus} />
      ) : tab === "overview" ? (
        <Overview entry={entry} />
      ) : tab === "trades" ? (
        <Trades entry={entry} />
      ) : tab === "missed" ? (
        <Missed entry={entry} />
      ) : (
        <EmptyState title="No notes yet" description="Notes you write about this model show here." />
      )}
    </div>
  );
}

function Overview({ entry }: { entry: ModelEntry }) {
  const { model } = entry;
  const figures = useFigures();
  const { basePath } = useModelsBackend();
  const groups = activeGroups(model);
  const gradedGroups = groups.filter((g) => g.graded);
  const rules = activeRules(model);
  return (
    <section aria-labelledby="model-overview" className="card-surface flex flex-col gap-4 p-5">
      <h2 id="model-overview" className="type-card-title">
        At a glance
      </h2>
      <dl className="grid grid-cols-2 gap-4 md:grid-cols-4">
        <Figure label="Rules">{rules.filter(({ rule }) => rule.kind !== "info").length}</Figure>
        <Figure label="Hard rules">{rules.filter(({ rule }) => rule.kind === "hard").length}</Figure>
        <Figure label="Pass mark">{passMarkLabel(model.passMark, gradedGroups.length)}</Figure>
        <Figure label="Minimum reward">{model.minR === null ? "—" : `${model.minR}R`}</Figure>
      </dl>
      <div className="flex flex-col gap-2">
        <h3 className="type-label font-semibold">Sections, pass rate over graded trades (each trade as it was graded)</h3>
        <ul className="flex flex-col">
          {gradedGroups.map((g) => {
            const { passed, decided } = figures.section(entry, g.id);
            return (
              <li key={g.id} className="flex items-center justify-between border-b border-border py-2 last:border-b-0">
                <span>
                  {g.title}
                </span>
                <span className={cn("tabular-nums", decided < 10 && "text-muted-foreground")}>
                  {decided ? `${Math.round((passed / decided) * 100)}% · ${passed} of ${decided} decided` : "—"}
                </span>
              </li>
            );
          })}
          {gradedGroups.length === 0 ? <li className="type-label text-muted-foreground">No graded sections: the score is the share of rules followed.</li> : null}
        </ul>
      </div>
      <Link href={`${basePath}/${entry.slug}/rules` as Route} className={cn(buttonVariants({ variant: "secondary" }), "self-start")}>
        Edit rules
      </Link>
    </section>
  );
}

function Trades({ entry }: { entry: ModelEntry }) {
  const figures = useFigures();
  const graded = figures.trades(entry);
  if (!graded.length) return <EmptyState title="No trades yet" description="Trades graded against this model show here with their score and verdict." />;
  return (
    <section aria-labelledby="model-trades" className="card-surface flex flex-col gap-3 p-5">
      <h2 id="model-trades" className="type-card-title">
        Graded trades{" "}
        <span className="type-label font-normal text-muted-foreground">· {figures.sampleNote ? `${figures.sampleNote.toLowerCase()}; ` : ""}each keeps the rules it was graded on</span>
      </h2>
      <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Graded trades">
      <table className="w-full text-[13px]">
        <thead>
          <tr className="border-b border-border text-left type-label text-muted-foreground">
            <th className="py-2 pr-3 last:pr-0 whitespace-nowrap font-medium">Day</th>
            <th className="py-2 pr-3 last:pr-0 whitespace-nowrap font-medium">Pair</th>
            <th className="py-2 pr-3 last:pr-0 whitespace-nowrap font-medium">Side</th>
            <th className="py-2 pr-3 last:pr-0 whitespace-nowrap text-right font-medium">Net R</th>
            <th className="py-2 pr-3 last:pr-0 whitespace-nowrap text-right font-medium">Score</th>
            <th className="py-2 pr-3 last:pr-0 whitespace-nowrap pl-4 font-medium">Verdict</th>
          </tr>
        </thead>
        <tbody>
          {graded.map((trade) => {
            const verdict = trade.verdict;
            return (
              <tr key={trade.key} className="border-b border-border last:border-b-0">
                <td className="py-2 pr-3 last:pr-0 whitespace-nowrap">
                  <Link href={trade.href as Route} className="pointer-coarse:inline-flex pointer-coarse:min-h-11 pointer-coarse:min-w-11 pointer-coarse:items-center underline-offset-4 hover:underline">
                    {trade.day}
                  </Link>
                </td>
                <td className="py-2 pr-3 last:pr-0 whitespace-nowrap">{pairLabel(trade.pair)}</td>
                <td className="py-2 pr-3 last:pr-0 whitespace-nowrap">{trade.direction}</td>
                <td className="py-2 pr-3 last:pr-0 whitespace-nowrap text-right">
                  <SignedRText value={trade.r} />
                </td>
                <td className="py-2 pr-3 last:pr-0 whitespace-nowrap text-right tabular-nums">
                  <GradeMark
                    letter={trade.aPlus ? "A+" : verdict === "rule-break" ? "X" : verdict === "ok" ? (trade.passed === trade.total ? "A" : "B") : null}
                    score={{ passed: trade.passed, total: trade.total }}
                    discretionary={verdict === "discretionary"}
                    size="sm"
                    className="justify-end"
                  />
                </td>
                <td className={cn("py-2 pr-3 last:pr-0 whitespace-nowrap pl-4", verdict === "rule-break" ? "text-crimson" : "text-muted-foreground")}>{verdictLabel(verdict, trade)}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
      </div>
      {figures.sampleNote ? <p className="type-label text-muted-foreground">Trades not reviewed yet (19 Nov) are left out until they are graded.</p> : null}
    </section>
  );
}

const priceText = (v: number | null) => (v === null ? "—" : roundTo(v, 5).toString());

function Missed({ entry }: { entry: ModelEntry }) {
  const figures = useFigures();
  const missed = figures.missed(entry);
  if (!missed.length) return <EmptyState title="No missed trades" description="Missed trades you log against this model show here." />;
  return (
    <section aria-labelledby="model-missed" className="card-surface flex flex-col gap-3 p-5">
      <h2 id="model-missed" className="type-card-title">
        Missed trades{" "}
        <span className="type-label font-normal text-muted-foreground">· {plural(missed.length, "setup")} logged, kept out of figures</span>
      </h2>
      <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Missed trades">
      <table className="w-full text-[13px]">
        <thead>
          <tr className="border-b border-border text-left type-label text-muted-foreground">
            <th className="py-2 pr-3 last:pr-0 whitespace-nowrap font-medium">Day</th>
            <th className="py-2 pr-3 last:pr-0 whitespace-nowrap font-medium">Pair</th>
            <th className="py-2 pr-3 last:pr-0 whitespace-nowrap font-medium">Side</th>
            <th className="py-2 pr-3 last:pr-0 whitespace-nowrap text-right font-medium">Entry</th>
            <th className="py-2 pr-3 last:pr-0 whitespace-nowrap text-right font-medium">Stop</th>
            <th className="py-2 pr-3 last:pr-0 whitespace-nowrap text-right font-medium">Target</th>
            <th className="py-2 pr-3 last:pr-0 whitespace-nowrap text-right font-medium">Planned R</th>
          </tr>
        </thead>
        <tbody>
          {missed.map((trade) => (
            <tr key={trade.key} className="border-b border-border last:border-b-0">
              <td className="py-2 pr-3 last:pr-0 whitespace-nowrap">
                <Link href={trade.href as Route} className="pointer-coarse:inline-flex pointer-coarse:min-h-11 pointer-coarse:min-w-11 pointer-coarse:items-center underline-offset-4 hover:underline">
                  {trade.day}
                </Link>
              </td>
              <td className="py-2 pr-3 last:pr-0 whitespace-nowrap">{pairLabel(trade.pair)}</td>
              <td className="py-2 pr-3 last:pr-0 whitespace-nowrap">{trade.direction}</td>
              <td className="py-2 pr-3 last:pr-0 whitespace-nowrap text-right font-mono tabular-nums">{priceText(trade.entry)}</td>
              <td className="py-2 pr-3 last:pr-0 whitespace-nowrap text-right font-mono tabular-nums text-muted-foreground">{priceText(trade.stop)}</td>
              <td className="py-2 pr-3 last:pr-0 whitespace-nowrap text-right font-mono tabular-nums text-muted-foreground">{priceText(trade.target)}</td>
              <td className="py-2 pr-3 last:pr-0 whitespace-nowrap text-right tabular-nums text-muted-foreground">{trade.plannedR === null ? "—" : formatPlannedR(trade.plannedR)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      </div>
    </section>
  );
}
