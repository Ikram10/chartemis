"use client";

import { activeGroups, activeRules, VERDICT_LABELS, type ModelTemplateKey } from "@chartemis/core";
import { MoreVertical } from "lucide-react";
import { useRouter } from "next/navigation";
import { APlusLaurel } from "@/components/a-plus-laurel";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import type { Route } from "next";
import Link from "next/link";
import { isSmallSample } from "@/components/sample-size";
import { EmptyState } from "@/components/states";
import { AmountText, pct, ratio, SignedRText } from "@/components/reports/stat-parts";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { modelStats } from "@/lab/models-data";
import { disciplineOf, gradedTrades, isAPlusSnapshot, sectionRate, SLUG_OF_TEMPLATE } from "@/lab/next-models-data";
import { useLabModels, type SaveStatus } from "@/lab/next-models-store";
import { RulesEditor } from "./rules-editor";
import { NEXT_MODEL_TABS, type NextModelTab } from "./tabs";
import { NEXT_MODELS_PATH, NextModelIcon, passMarkLabel, plural } from "./shared";

const TAB_LABEL: Readonly<Record<NextModelTab, string>> = { overview: "Overview", rules: "Rules", trades: "Trades", missed: "Missed trades", notes: "Notes" };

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
export function NextModelPage({ id, tab, initialStatus }: { id: string; tab: NextModelTab; initialStatus?: SaveStatus }) {
  const entry = useLabModels((s) => s.models.find((m) => m.model.id === id));
  const setArchived = useLabModels((s) => s.setArchived);
  const addModel = useLabModels((s) => s.addModel);
  const router = useRouter();
  if (!entry) {
    return (
      <EmptyState
        title="This model isn't in this lab session"
        description="Models you add in the lab live until the page is reloaded."
        action={
          <Link href={NEXT_MODELS_PATH as Route} className={buttonVariants({ variant: "secondary" })}>
            Back to Models
          </Link>
        }
      />
    );
  }
  const { model, templateKey } = entry;
  const own = templateKey && model.id === templateKey ? (templateKey as ModelTemplateKey) : null;
  const stats = own ? modelStats(SLUG_OF_TEMPLATE[own]) : null;
  const discipline = disciplineOf(own);
  const muted = stats ? isSmallSample(stats.trades) : false;
  const base = `${NEXT_MODELS_PATH}/${model.id}`;

  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-col gap-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex flex-col gap-1">
            <Link href={NEXT_MODELS_PATH as Route} className="type-label text-muted-foreground underline-offset-4 hover:text-foreground hover:underline">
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
              <DropdownMenuItem onClick={() => router.push(`${NEXT_MODELS_PATH}/${addModel({ kind: "duplicate", id: model.id })}/rules` as Route)}>Duplicate</DropdownMenuItem>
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
                  Net <AmountText amount={stats.net} muted={muted} />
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
                  <AmountText amount={stats.net} muted={muted} className="type-kpi-hero" />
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
          {stats && muted ? <p className="mt-3 type-label text-muted-foreground">Fewer than 10 trades: figures are shown greyed.</p> : null}
        </section>
        )}
      </header>

      <nav aria-label={`${model.name} sections`} className="flex flex-wrap gap-x-6 border-b border-border">
        {NEXT_MODEL_TABS.map((t) => (
          <Link
            key={t}
            href={(t === "overview" ? base : `${base}/${t}`) as Route}
            aria-current={t === tab ? "page" : undefined}
            className={cn(
              "inline-flex h-10 items-center border-b-2 px-1 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring",
              t === tab ? "border-primary font-medium text-foreground" : "border-transparent text-muted-foreground hover:text-foreground",
            )}
          >
            {TAB_LABEL[t]}
          </Link>
        ))}
      </nav>

      {tab === "rules" ? (
        <RulesEditor model={model} templateKey={own} initialStatus={initialStatus} />
      ) : tab === "overview" ? (
        <Overview id={id} />
      ) : tab === "trades" ? (
        <Trades id={id} />
      ) : (
        <EmptyState
          title={tab === "missed" ? "No missed trades" : "No notes yet"}
          description={tab === "missed" ? "Missed trades you log against this model show here (Phase 4)." : "Notes you write about this model show here (Phase 4)."}
        />
      )}
    </div>
  );
}

function Overview({ id }: { id: string }) {
  const entry = useLabModels((s) => s.models.find((m) => m.model.id === id))!;
  const { model, templateKey } = entry;
  const own = templateKey && model.id === templateKey ? templateKey : null;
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
          {gradedGroups.map((g, i) => {
            const { passed, decided } = sectionRate(own, g.id);
            return (
              <li key={g.id} className="flex items-center justify-between border-b border-border py-2 last:border-b-0">
                <span>
                  {gradedGroups.length === 5 ? `${["I", "II", "III", "IV", "V"][i]} · ` : ""}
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
      <Link href={`${NEXT_MODELS_PATH}/${model.id}/rules` as Route} className={cn(buttonVariants({ variant: "secondary" }), "self-start")}>
        Edit rules
      </Link>
    </section>
  );
}

function Trades({ id }: { id: string }) {
  const entry = useLabModels((s) => s.models.find((m) => m.model.id === id))!;
  const { model, templateKey } = entry;
  const own = templateKey && model.id === templateKey ? templateKey : null;
  const graded = gradedTrades(own);
  if (!graded.length) return <EmptyState title="No trades yet" description="Trades graded against this model show here with their score and verdict." />;
  return (
    <section aria-labelledby="model-trades" className="card-surface flex flex-col gap-3 p-5">
      <h2 id="model-trades" className="type-card-title">
        Graded trades <span className="type-label font-normal text-muted-foreground">· sample, fixture month; each keeps the rules it was graded on</span>
      </h2>
      <table className="w-full text-[13px]">
        <thead>
          <tr className="border-b border-border text-left type-label text-muted-foreground">
            <th className="py-2 font-medium">Day</th>
            <th className="py-2 font-medium">Pair</th>
            <th className="py-2 font-medium">Side</th>
            <th className="py-2 text-right font-medium">Net R</th>
            <th className="py-2 text-right font-medium">Score</th>
            <th className="py-2 pl-4 font-medium">Verdict</th>
          </tr>
        </thead>
        <tbody>
          {graded.map(({ trade, snapshot }) => {
            const score = snapshot.score;
            const verdict = snapshot.verdict;
            return (
              <tr key={trade.openedAt} className="border-b border-border last:border-b-0">
                <td className="py-2">
                  <Link href={`/lab/trade/${trade.day.toLowerCase().replace(" ", "-")}` as Route} className="underline-offset-4 hover:underline">
                    {trade.day}
                  </Link>
                </td>
                <td className="py-2">{trade.pair}</td>
                <td className="py-2">{trade.direction}</td>
                <td className="py-2 text-right">
                  <SignedRText value={trade.r} />
                </td>
                <td className="py-2 text-right tabular-nums">
                  <span className="inline-flex items-center gap-1">
                    {isAPlusSnapshot(snapshot) ? <APlusLaurel size={16} /> : null}
                    {score.passed} of {score.total}
                  </span>
                </td>
                <td className={cn("py-2 pl-4", verdict === "rule-break" ? "text-crimson" : "text-muted-foreground")}>{VERDICT_LABELS[verdict]}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
      {own ? <p className="type-label text-muted-foreground">Trades not reviewed yet (19 Nov) are left out until they are graded.</p> : null}
    </section>
  );
}
