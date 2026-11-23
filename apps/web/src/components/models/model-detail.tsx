"use client";

import { A_PLUS_MODIFIER, A_PLUS_PROFILE_ANCHOR, DXY_DIRECTION_CHECK } from "@chartemis/core";
import { ChevronRight, Pencil } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { RichTextToolbar } from "@/components/rich-text-toolbar";
import { isSmallSample, SampleSized } from "@/components/sample-size";
import { EmptyState } from "@/components/states";
import { TagChip } from "@/components/tag-chip";
import { TradeTable } from "@/components/trades/trade-table";
import { Button, buttonVariants } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { cn } from "@/lib/utils";
import {
  autoFailRules,
  modelFacts,
  modelStats,
  reviewsOn,
  rowsOf,
  starRules,
  strategyBySlug,
  STRATEGY_VERSIONS,
  taxonomyFor,
  type ModelSlug,
} from "@/lab/models-data";
import { AmountText, duration, Figure, pct, PlainText, ratio, SignedRText, useNetLabel } from "@/components/reports/stat-parts";
import { ModelIcon } from "./model-icon";
import { RowMenu } from "./models-list";

export type ModelTab = "overview" | "rules" | "taxonomy" | "trades" | "missed" | "notes" | "versions";

const TABS: readonly { id: ModelTab; label: string; path: string }[] = [
  { id: "overview", label: "Overview", path: "" },
  { id: "rules", label: "Rules", path: "/rules" },
  { id: "taxonomy", label: "Taxonomy", path: "/taxonomy" },
  { id: "trades", label: "Executed trades", path: "/trades" },
  { id: "missed", label: "Missed trades", path: "/missed" },
  { id: "notes", label: "Notes", path: "/notes" },
  { id: "versions", label: "Versions", path: "/versions" },
];

const tabClass = (active: boolean) =>
  cn(
    "inline-flex h-10 items-center border-b-2 px-1 text-sm outline-none transition-colors duration-(--duration-ui) focus-visible:ring-2 focus-visible:ring-ring",
    active ? "border-primary font-medium text-foreground" : "border-transparent text-muted-foreground hover:text-foreground",
  );

/** The figure's own sample, e.g. "of 4" or "· 3 wins". */
const Count = ({ children }: { children: ReactNode }) => <span className="type-label ml-1 font-normal whitespace-nowrap text-muted-foreground tabular-nums">{children}</span>;
/** A rule's source in plain words: "risk_management.md §2" reads "risk management §2". */
const plainSource = (src: string) => src.replace(".md", "").replace(/_/g, " ");

const dateLabel = (iso: string) => new Date(`${iso}T12:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

/** Header card (`caa18fba`): breadcrumb, name, version, the net result as the screen's one hero, then the stats strip. */
function Header({ slug }: { slug: ModelSlug }) {
  const s = strategyBySlug(slug)!;
  const st = modelStats(slug);
  const version = STRATEGY_VERSIONS.find((v) => v.id === s.currentVersionId)!;
  const netLabel = useNetLabel();
  const muted = isSmallSample(st.trades);
  return (
    <div className="flex flex-col gap-4">
      <nav aria-label="Breadcrumb" className="type-body flex items-center gap-1.5 text-muted-foreground">
        <Link href="/lab/strategies" className="rounded-sm outline-none hover:text-foreground hover:underline focus-visible:ring-2 focus-visible:ring-ring">
          Models
        </Link>
        <ChevronRight aria-hidden strokeWidth={1.5} className="size-3.5" />
        <span aria-current="page" className="text-foreground">
          {s.name}
        </span>
      </nav>
      <section aria-labelledby="model-name" className="card-surface flex flex-col gap-5 p-5">
        <div className="flex flex-wrap items-center gap-3">
          <ModelIcon slug={slug} className="size-6" />
          <h2 id="model-name" className="text-xl font-semibold">
            {s.name}
          </h2>
          <span className="type-label rounded-sm bg-raised px-2 py-0.5 text-muted-foreground">Version {version.version} · rubric {version.rubricVersion}</span>
          <div className="ml-auto">
            <RowMenu name={s.name} />
          </div>
        </div>
        <div className="flex flex-wrap items-end gap-x-10 gap-y-4">
          <div className="flex flex-col gap-1">
            <p className="type-label text-muted-foreground">{netLabel("Net result")}</p>
            <SampleSized trades={st.trades}>
              <AmountText amount={st.net} className="type-kpi-hero" muted={muted} />
            </SampleSized>
          </div>
          <dl className="flex flex-1 flex-wrap gap-x-8 gap-y-3 [&_dd]:whitespace-nowrap">
            <Figure label="Win rate">
              <PlainText className={cn(muted && "text-muted-foreground")}>{`${pct(st.winRatePct)} of ${st.trades}`}</PlainText>
            </Figure>
            <Figure label="Profit factor" definition="Net R of the wins over net R of the losses; breakevens left out.">
              <PlainText className={cn(muted && "text-muted-foreground")}>{st.profitFactor === null ? "— no losses" : ratio(st.profitFactor)}</PlainText>
            </Figure>
            <Figure label="Day win rate" definition="Winning days over days traded with this model. A day's result is its summed net R; within ±0.1R it is breakeven.">
              <PlainText className={cn(muted && "text-muted-foreground")}>{`${pct(st.dayWinRatePct)} of ${st.days} ${st.days === 1 ? "day" : "days"}`}</PlainText>
            </Figure>
            <Figure label="Average duration">
              <PlainText className={cn(muted && "text-muted-foreground")}>{duration(st.avgHold.all)}</PlainText>
            </Figure>
            <Figure label="Win / BE / loss">
              <PlainText>{`${st.wins} / ${st.breakevens} / ${st.losses}`}</PlainText>
            </Figure>
          </dl>
        </div>
      </section>
    </div>
  );
}

function Tabs({ slug, tab }: { slug: ModelSlug; tab: ModelTab }) {
  return (
    <nav aria-label="Model sections" className="flex flex-wrap gap-x-6 border-b border-border">
      {TABS.map((t) => (
        <Link key={t.id} href={`/lab/strategies/${slug}${t.path}`} aria-current={t.id === tab ? "page" : undefined} className={tabClass(t.id === tab)}>
          {t.label}
        </Link>
      ))}
    </nav>
  );
}

function Card({ id, title, children, action }: { id: string; title: string; children: ReactNode; action?: ReactNode }) {
  return (
    <section aria-labelledby={id} className="card-surface flex flex-col gap-4 p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h3 id={id} className="type-card-title">
          {title}
        </h3>
        {action}
      </div>
      {children}
    </section>
  );
}

function Overview({ slug }: { slug: ModelSlug }) {
  const st = modelStats(slug);
  const facts = modelFacts(slug);
  const muted = isSmallSample(st.trades);
  return (
    <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
      <Card id="model-stats" title="Statistics">
        <dl className="grid grid-cols-2 gap-x-8 gap-y-4">
          <Figure label="Average winner">{st.wins ? <><AmountText amount={st.avgWin} muted={muted} /><Count>· {st.wins} {st.wins === 1 ? "win" : "wins"}</Count></> : <PlainText className="text-muted-foreground">— no wins</PlainText>}</Figure>
          <Figure label="Average loser">{st.losses ? <><AmountText amount={st.avgLoss} muted={muted} /><Count>· {st.losses} {st.losses === 1 ? "loss" : "losses"}</Count></> : <PlainText className="text-muted-foreground">— no losses</PlainText>}</Figure>
          <Figure label="Expectancy" definition="Sum of net R ÷ closed trades with an R. Breakevens and all costs are included; a trade with no stop has no R and is left out.">
            <SignedRText value={st.expectancyR} bySign muted={isSmallSample(st.expectancyTrades)} />
            <Count>of {st.expectancyTrades}</Count>
          </Figure>
          <Figure label="Average realized R">
            <SignedRText value={st.avgRealizedR} bySign muted={isSmallSample(st.expectancyTrades)} />
            <Count>of {st.expectancyTrades}</Count>
          </Figure>
          <Figure label="Longs / shorts">
            <PlainText>{`${st.longs} / ${st.shorts}`}</PlainText>
          </Figure>
          <Figure label="Missed trades" definition="Missed trades aren't in the sample data yet.">
            <PlainText className="text-muted-foreground">—</PlainText>
          </Figure>
        </dl>
      </Card>
      <Card id="model-plan" title="Risk and setups">
        <dl className="grid grid-cols-2 gap-x-8 gap-y-4">
          <Figure label="Minimum reward" definition={`Smallest planned reward for this model (${plainSource(facts.minR.src)}).`}>
            <PlainText>{`${facts.minR.value}R`}</PlainText>
          </Figure>
          <Figure label="Risk per trade" definition={`The most you may risk on one trade (${plainSource(facts.maxRiskPct.src)}).`}>
            <PlainText>{`≤ ${facts.maxRiskPct.value}%`}</PlainText>
          </Figure>
        </dl>
        <div className="flex flex-col gap-2">
          <p className="type-label text-muted-foreground">Setups</p>
          <ul className="flex flex-wrap gap-2">
            {facts.setups.map((t) => (
              <li key={t.value}>
                <TagChip category="setups" value={t.value} />
              </li>
            ))}
          </ul>
        </div>
      </Card>
    </div>
  );
}

/** Rules = the model's rubric (Ikram, 21 Nov 2026): one row per star, then the automatic fails. */
function Rules({ slug }: { slug: ModelSlug }) {
  const stars = starRules(slug);
  const fails = autoFailRules(slug);
  const netLabel = useNetLabel();
  const reviewed = stars[0]?.reviewed ?? 0;
  return (
    <div className="flex flex-col gap-6">
      <Card
        id="model-rubric"
        title="Rubric"
        action={
          <span className="flex items-center gap-3">
            <span className="type-label text-muted-foreground">Editing creates a new version · coming soon</span>
            <Button variant="outline" disabled>
              <Pencil aria-hidden strokeWidth={1.5} />
              Edit rubric
            </Button>
          </span>
        }
      >
        <p className="type-body text-muted-foreground">
          Follow rate is the star&rsquo;s pass rate over {reviewed} reviewed {reviewed === 1 ? "trade" : "trades"}; the other figures are over the trades that passed it.
        </p>
        <Table>
          <caption className="sr-only">Rubric stars with follow rate</caption>
          <TableHeader>
            <TableRow>
              <TableHead>Star</TableHead>
              <TableHead className="text-right">Follow rate · {reviewed} reviewed</TableHead>
              <TableHead className="text-right">{netLabel("Net result")}</TableHead>
              <TableHead className="text-right">Profit factor</TableHead>
              <TableHead className="text-right">Win rate</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {stars.map((r) => {
              const muted = isSmallSample(r.followed);
              return (
                <TableRow key={r.star} className="align-top">
                  <TableCell className="max-w-xl py-3 whitespace-normal">
                    <p className="font-medium">
                      <span className="text-muted-foreground">{r.numeral}</span> {r.name}
                    </p>
                    <p className="type-body mt-1 text-muted-foreground">{r.criterion}</p>
                    {r.star === 2 ? (
                      <div className="mt-2 flex flex-col gap-1">
                        <p className="type-label text-muted-foreground">DXY direction check</p>
                        <ul className="type-body grid grid-cols-1 gap-x-6 gap-y-0.5 sm:grid-cols-2">
                          {DXY_DIRECTION_CHECK.map((c) => (
                            <li key={`${c.pair}-${c.direction}`}>
                              {c.pair} {c.direction} → DXY sweeps a {c.dxySweeps}
                            </li>
                          ))}
                        </ul>
                      </div>
                    ) : null}
                  </TableCell>
                  <TableCell className="py-3 text-right">
                    <PlainText className={cn(isSmallSample(r.reviewed) && "text-muted-foreground")}>{`${pct(r.followRatePct)} (${r.followed} of ${r.reviewed})`}</PlainText>
                  </TableCell>
                  <TableCell className="py-3 text-right">{r.followed ? <AmountText amount={r.ofFollowed.net} muted={muted} /> : "—"}</TableCell>
                  <TableCell className={cn("py-3 text-right", muted && "text-muted-foreground")}>
                    <PlainText>{r.ofFollowed.profitFactor === null ? "— no losses" : ratio(r.ofFollowed.profitFactor)}</PlainText>
                  </TableCell>
                  <TableCell className={cn("py-3 text-right", muted && "text-muted-foreground")}>
                    <PlainText>{r.followed ? pct(r.ofFollowed.winRatePct) : "—"}</PlainText>
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
        <p className="type-label text-muted-foreground">
          A+ modifier, noted in the review: {A_PLUS_MODIFIER}. Profile anchor: {A_PLUS_PROFILE_ANCHOR[strategyBySlug(slug)!.modelId]}. Absence of the A+ modifier does not cost a star.
        </p>
      </Card>
      <Card id="model-autofails" title="Automatic fails">
        <p className="type-body text-muted-foreground">A separate flag on the review, never a star.</p>
        <Table>
          <caption className="sr-only">Automatic fails for this model</caption>
          <TableHeader>
            <TableRow>
              <TableHead>Automatic fail</TableHead>
              <TableHead className="text-right">Flagged</TableHead>
              <TableHead className="text-right">{netLabel("Net result")}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {fails.map((f) => (
              <TableRow key={f.fail.id}>
                <TableCell>{f.fail.label}</TableCell>
                <TableCell className="text-right tabular-nums">{`${f.flagged} of ${f.reviewed}`}</TableCell>
                <TableCell className="text-right">{f.flagged ? <AmountText amount={f.ofFlagged.net} muted={isSmallSample(f.flagged)} /> : "—"}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </Card>
    </div>
  );
}

function Taxonomy({ slug }: { slug: ModelSlug }) {
  const name = strategyBySlug(slug)!.name;
  return (
    <Card id="model-taxonomy" title="Tags">
      <p className="type-body text-muted-foreground">
        Tags for {name} trades. Tags with a playbook description show it on hover or focus.
      </p>
      <dl className="flex flex-col">
        {taxonomyFor(slug).map((c) => (
          <div key={c.id} className="grid grid-cols-1 gap-2 border-t border-border py-3 md:grid-cols-[12rem_1fr]">
            <dt className="type-body font-medium">
              {c.label}
              {c.id === "session" || c.id === "executionWindow" ? <span className="type-label block font-normal text-muted-foreground">Derived from the open time</span> : null}
            </dt>
            <dd>
              <ul className="flex flex-wrap gap-2">
                {c.tags.map((t) => (
                  <li key={t.value}>
                    <TagChip category={c.id} value={t.value} />
                  </li>
                ))}
              </ul>
            </dd>
          </div>
        ))}
      </dl>
    </Card>
  );
}

function Versions({ slug }: { slug: ModelSlug }) {
  const versions = STRATEGY_VERSIONS.filter((v) => v.strategyId === slug);
  return (
    <Card id="model-versions" title="Versions">
      <p className="type-body text-muted-foreground">Editing creates a new version; reviews keep the version they were graded on.</p>
      <Table>
        <caption className="sr-only">Model versions</caption>
        <TableHeader>
          <TableRow>
            <TableHead>Version</TableHead>
            <TableHead>Published</TableHead>
            <TableHead>Rubric</TableHead>
            <TableHead>Taxonomy</TableHead>
            <TableHead>Rules</TableHead>
            <TableHead className="text-right">Reviews graded on it</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {versions.map((v) => (
            <TableRow key={v.id}>
              <TableCell className="font-medium">
                Version {v.version} <span className="type-label ml-1 text-muted-foreground">current</span>
              </TableCell>
              <TableCell>{dateLabel(v.publishedAt)}</TableCell>
              <TableCell className="tabular-nums">{v.rubricVersion}</TableCell>
              <TableCell className="tabular-nums">{v.taxonomyVersion}</TableCell>
              <TableCell className="tabular-nums">{v.rulesVersion}</TableCell>
              <TableCell className="text-right tabular-nums">{reviewsOn(v.id)}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </Card>
  );
}

/** Model detail (design-direction §2.9, `caa18fba`), tabs as path segments. */
export function ModelDetail({ slug, tab }: { slug: ModelSlug; tab: ModelTab }) {
  const name = strategyBySlug(slug)!.name;
  return (
    <div className="flex flex-col gap-6">
      <Header slug={slug} />
      <Tabs slug={slug} tab={tab} />
      {tab === "overview" ? (
        <Overview slug={slug} />
      ) : tab === "rules" ? (
        <Rules slug={slug} />
      ) : tab === "taxonomy" ? (
        <Taxonomy slug={slug} />
      ) : tab === "trades" ? (
        <section aria-label={`${name} trades`} className="card-surface p-5">
          <TradeTable rows={rowsOf(slug)} columns={["date", "pair", "side", "setup", "window", "net", "r", "stars", "tags", "reviewed"]} caption={`${name} trades, November 2026`} />
        </section>
      ) : tab === "missed" ? (
        <div className="card-surface">
          <EmptyState
            title="No missed trades to show"
            description="Missed trades aren't in the sample data yet. Once you log them they appear here, left out of reports by default."
            action={
              <Link href="/lab/add-trade/missed" className={buttonVariants()}>
                Log a missed trade
              </Link>
            }
          />
        </div>
      ) : tab === "notes" ? (
        <Card id="model-notes" title="Notes">
          <RichTextToolbar disabled />
          <p className="type-label text-muted-foreground">Editing comes in Phase 4.</p>
          <p className="type-body min-h-40 rounded-md border border-border p-4 text-muted-foreground">No notes for {name} yet.</p>
        </Card>
      ) : (
        <Versions slug={slug} />
      )}
    </div>
  );
}
