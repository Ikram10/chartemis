"use client";

import { A_PLUS_MODIFIER, A_PLUS_PROFILE_ANCHOR, DXY_DIRECTION_CHECK, RATING_SCALE } from "@chartemis/core";
import { ChevronRight, FileUp, Pencil } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { RichTextToolbar } from "@/components/rich-text-toolbar";
import { isSmallSample, SampleSized } from "@/components/sample-size";
import { EmptyState } from "@/components/states";
import { TagChip } from "@/components/tag-chip";
import { TradeTable } from "@/components/trades/trade-table";
import { Button, buttonVariants } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { cn } from "@/lib/utils";
import { AmountText, duration, Figure, pct, PlainText, ratio, SignedRText, useNetLabel } from "@/components/reports/stat-parts";
import { ModelIcon } from "./model-icon";
import type { ModelDetailView } from "./model-view";
import { RowMenu } from "./row-menu";

export type ModelTab = "overview" | "rules" | "taxonomy" | "trades" | "missed" | "notes" | "versions";

/** A tab's name, for page titles. */
export const MODEL_TAB_LABEL: Readonly<Record<ModelTab, string>> = {
  overview: "Overview",
  rules: "Rules",
  taxonomy: "Taxonomy",
  trades: "Executed trades",
  missed: "Missed trades",
  notes: "Notes",
  versions: "Versions",
};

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

/** "—" with words for screen readers: an empty figure is not a zero result. */
function NoData() {
  return (
    <span className="tabular-nums text-muted-foreground">
      —<span className="sr-only"> no data yet</span>
    </span>
  );
}

/** "Soon" on a control that needs trades, in the signed-in app (as on the Dashboard). */
function Soon() {
  return (
    <>
      <span aria-hidden className="type-micro ml-1 font-normal">
        Soon
      </span>
      <span className="sr-only">(coming soon)</span>
    </>
  );
}

const PF_DEFINITION = "Net R of the wins over net R of the losses; breakevens left out.";
const DAY_WIN_DEFINITION = "Winning days over days traded with this model. A day's result is its summed net R; within ±0.1R it is breakeven.";
const EXPECTANCY_DEFINITION = "Sum of net R ÷ closed trades with an R. Breakevens and all costs are included; a trade with no stop has no R and is left out.";

/** The header's figures before any trade, with the same definitions as when they have values. */
const HEADER_FIGURES: readonly { label: string; definition?: string }[] = [
  { label: "Win rate" },
  { label: "Profit factor", definition: PF_DEFINITION },
  { label: "Day win rate", definition: DAY_WIN_DEFINITION },
  { label: "Average duration" },
  { label: "Win / BE / loss" },
];

/** Header card (`caa18fba`): breadcrumb, name, version, the net result as the screen's one hero, then the stats strip. */
export function ModelHeader({ view }: { view: ModelDetailView }) {
  const st = view.stats;
  const netLabel = useNetLabel();
  const muted = st ? isSmallSample(st.trades) : true;
  return (
    <div className="flex flex-col gap-4">
      <nav aria-label="Breadcrumb" className="type-body flex items-center gap-1.5 text-muted-foreground">
        <Link href={view.basePath as Route} className="rounded-sm outline-none hover:text-foreground hover:underline focus-visible:ring-2 focus-visible:ring-ring">
          Models
        </Link>
        <ChevronRight aria-hidden strokeWidth={1.5} className="size-3.5" />
        <span aria-current="page" className="text-foreground">
          {view.name}
        </span>
      </nav>
      <section aria-labelledby="model-name" className="card-surface flex flex-col gap-5 p-5">
        <div className="flex flex-wrap items-center gap-3">
          <ModelIcon slug={view.slug} className="size-6" />
          <h2 id="model-name" className="text-xl font-semibold">
            {view.name}
          </h2>
          <span className="type-label rounded-sm bg-raised px-2 py-0.5 text-muted-foreground">{view.versionLabel}</span>
          {view.app ? null : (
            <div className="ml-auto">
              <RowMenu name={view.name} />
            </div>
          )}
        </div>
        <div className="flex flex-wrap items-end gap-x-10 gap-y-4">
          <div className="flex flex-col gap-1">
            <p className="type-label text-muted-foreground">{netLabel("Net result")}</p>
            {st ? (
              <SampleSized trades={st.trades}>
                <AmountText amount={st.net} className="type-kpi-hero" muted={muted} />
              </SampleSized>
            ) : (
              <p className="type-kpi-hero pb-1 leading-none">
                <NoData />
              </p>
            )}
          </div>
          <dl className="flex flex-1 flex-wrap gap-x-8 gap-y-3 [&_dd]:whitespace-nowrap">
            {st ? (
              <>
                <Figure label="Win rate">
                  <PlainText className={cn(muted && "text-muted-foreground")}>{`${pct(st.winRatePct)} of ${st.trades}`}</PlainText>
                </Figure>
                <Figure label="Profit factor" definition={PF_DEFINITION}>
                  <PlainText className={cn(muted && "text-muted-foreground")}>{st.profitFactor === null ? "— no losses" : ratio(st.profitFactor)}</PlainText>
                </Figure>
                <Figure label="Day win rate" definition={DAY_WIN_DEFINITION}>
                  <PlainText className={cn(muted && "text-muted-foreground")}>{`${pct(st.dayWinRatePct)} of ${st.days} ${st.days === 1 ? "day" : "days"}`}</PlainText>
                </Figure>
                <Figure label="Average duration">
                  <PlainText className={cn(muted && "text-muted-foreground")}>{duration(st.avgHold.all)}</PlainText>
                </Figure>
                <Figure label="Win / BE / loss">
                  <PlainText>{`${st.wins} / ${st.breakevens} / ${st.losses}`}</PlainText>
                </Figure>
              </>
            ) : (
              HEADER_FIGURES.map(({ label, definition }) => (
                <Figure key={label} label={label} definition={definition}>
                  <NoData />
                </Figure>
              ))
            )}
          </dl>
        </div>
        {st ? null : <p className="type-label text-muted-foreground">No trades logged against {view.name} yet. The figures fill in from the first one.</p>}
      </section>
    </div>
  );
}

function Tabs({ view, tab }: { view: Pick<ModelDetailView, "basePath" | "slug">; tab: ModelTab }) {
  return (
    <nav aria-label="Model sections" className="flex flex-wrap gap-x-6 border-b border-border">
      {TABS.map((t) => (
        <Link key={t.id} href={`${view.basePath}/${view.slug}${t.path}` as Route} aria-current={t.id === tab ? "page" : undefined} className={tabClass(t.id === tab)}>
          {t.label}
        </Link>
      ))}
    </nav>
  );
}

/** The tab bar on the real pages: drawn once by the model's layout, so it stays put (and keeps focus) while a tab loads. */
export function ModelTabsNav({ basePath, slug }: { basePath: string; slug: ModelDetailView["slug"] }) {
  const pathname = usePathname();
  const segment = pathname.slice(`${basePath}/${slug}`.length).replace(/^\//, "");
  const tab = (TABS.find((t) => t.path === (segment ? `/${segment}` : ""))?.id ?? "overview") as ModelTab;
  return <Tabs view={{ basePath, slug }} tab={tab} />;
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

const STAT_FIGURES: readonly { label: string; definition?: string }[] = [
  { label: "Average winner" },
  { label: "Average loser" },
  { label: "Expectancy", definition: EXPECTANCY_DEFINITION },
  { label: "Average realized R" },
  { label: "Longs / shorts" },
  { label: "Missed trades", definition: "Trades you planned but didn't take. Left out of reports by default." },
];

function Overview({ view }: { view: ModelDetailView }) {
  const st = view.stats;
  const facts = view.facts;
  const muted = st ? isSmallSample(st.trades) : true;
  return (
    <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
      <Card id="model-stats" title="Statistics">
        {st ? (
          <dl className="grid grid-cols-2 gap-x-8 gap-y-4">
            <Figure label="Average winner">{st.wins ? <><AmountText amount={st.avgWin} muted={muted} /><Count>· {st.wins} {st.wins === 1 ? "win" : "wins"}</Count></> : <PlainText className="text-muted-foreground">— no wins</PlainText>}</Figure>
            <Figure label="Average loser">{st.losses ? <><AmountText amount={st.avgLoss} muted={muted} /><Count>· {st.losses} {st.losses === 1 ? "loss" : "losses"}</Count></> : <PlainText className="text-muted-foreground">— no losses</PlainText>}</Figure>
            <Figure label="Expectancy" definition={EXPECTANCY_DEFINITION}>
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
        ) : (
          <>
            <dl className="grid grid-cols-2 gap-x-8 gap-y-4">
              {STAT_FIGURES.map(({ label, definition }) => (
                <Figure key={label} label={label} definition={definition}>
                  <NoData />
                </Figure>
              ))}
            </dl>
          </>
        )}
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
                <TagChip category="setups" value={t.value} description={view.app ? t.description : undefined} />
              </li>
            ))}
          </ul>
        </div>
      </Card>
    </div>
  );
}

/** Rules = the model's rubric (Ikram, 21 Nov 2026): one row per star, then the automatic fails. */
function Rules({ view }: { view: ModelDetailView }) {
  const netLabel = useNetLabel();
  const reviewed = view.stars[0]?.follow?.reviewed ?? 0;
  return (
    <div className="flex flex-col gap-6">
      <Card
        id="model-rubric"
        title="Rubric"
        action={
          view.app ? (
            <span className="flex items-center gap-3">
              <span className="type-label text-muted-foreground">{view.draft ? `Draft started ${dateLabel(view.draft.started)} · not used for grading` : "Edits are a draft until you publish"}</span>
              <Link href={`${view.basePath}/${view.slug}/edit` as Route} className={buttonVariants({ variant: "outline" })}>
                <Pencil aria-hidden strokeWidth={1.5} />
                {view.draft ? "Continue draft" : "Edit model"}
              </Link>
            </span>
          ) : (
            <span className="flex items-center gap-3">
              <span className="type-label text-muted-foreground">Edits are a draft until you publish</span>
              <Link href={`${view.basePath}/${view.slug}/edit` as Route} className={buttonVariants({ variant: "outline" })}>
                <Pencil aria-hidden strokeWidth={1.5} />
                Edit model
              </Link>
            </span>
          )
        }
      >
        <p className="type-body text-muted-foreground">
          {view.stars[0]?.follow ? (
            <>
              Follow rate is the star&rsquo;s pass rate over {reviewed} reviewed {reviewed === 1 ? "trade" : "trades"}; the other figures are over the trades that passed it.
            </>
          ) : (
            "Follow rate is the star's pass rate over your reviewed trades; the other figures are over the trades that passed it. They start with your first review."
          )}
        </p>
        <Table>
          <caption className="sr-only">Rubric stars with follow rate</caption>
          <TableHeader>
            <TableRow>
              <TableHead>Star</TableHead>
              <TableHead className="text-right">{view.stars[0]?.follow ? `Follow rate · ${reviewed} reviewed` : "Follow rate"}</TableHead>
              <TableHead className="text-right">{netLabel("Net result")}</TableHead>
              <TableHead className="text-right">Profit factor</TableHead>
              <TableHead className="text-right">Win rate</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {view.stars.map((r) => {
              const f = r.follow;
              const muted = f ? isSmallSample(f.followed) : true;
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
                  {f ? (
                    <>
                      <TableCell className="py-3 text-right">
                        <PlainText className={cn(isSmallSample(f.reviewed) && "text-muted-foreground")}>{`${pct(f.followRatePct)} (${f.followed} of ${f.reviewed})`}</PlainText>
                      </TableCell>
                      <TableCell className="py-3 text-right">{f.followed ? <AmountText amount={f.ofFollowed.net} muted={muted} /> : "—"}</TableCell>
                      <TableCell className={cn("py-3 text-right", muted && "text-muted-foreground")}>
                        <PlainText>{f.ofFollowed.profitFactor === null ? "— no losses" : ratio(f.ofFollowed.profitFactor)}</PlainText>
                      </TableCell>
                      <TableCell className={cn("py-3 text-right", muted && "text-muted-foreground")}>
                        <PlainText>{f.followed ? pct(f.ofFollowed.winRatePct) : "—"}</PlainText>
                      </TableCell>
                    </>
                  ) : (
                    [0, 1, 2, 3].map((i) => (
                      <TableCell key={i} className="py-3 text-right">
                        <NoData />
                      </TableCell>
                    ))
                  )}
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
        <p className="type-label text-muted-foreground">
          A+ modifier, noted in the review: {A_PLUS_MODIFIER}. Profile anchor: {A_PLUS_PROFILE_ANCHOR[view.model]}. Absence of the A+ modifier does not cost a star.
        </p>
      </Card>
      <Card id="model-autofails" title="Automatic fails">
        <p className="type-body text-muted-foreground">
          A separate flag on the review, never a star.
          {view.app ? (
            <>
              {" "}
              Any automatic fail makes the verdict &ldquo;{RATING_SCALE["rule-break"]}&rdquo;, whatever the stars, and adds its Mistakes tag (audit rubric §1).
            </>
          ) : null}
        </p>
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
            {view.fails.map((f) => (
              <TableRow key={f.key}>
                <TableCell>{f.label}</TableCell>
                <TableCell className="text-right tabular-nums">{f.follow ? `${f.follow.flagged} of ${f.follow.reviewed}` : <NoData />}</TableCell>
                <TableCell className="text-right">
                  {!f.follow ? <NoData /> : f.follow.flagged ? <AmountText amount={f.follow.ofFlagged.net} muted={isSmallSample(f.follow.flagged)} /> : "—"}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </Card>
    </div>
  );
}

function Taxonomy({ view }: { view: ModelDetailView }) {
  return (
    <Card id="model-taxonomy" title="Tags">
      <p className="type-body text-muted-foreground">
        Tags for {view.name} trades. Tags with a playbook description show it on hover or focus.
        {view.taxonomyLabel ? <span className="type-label block text-muted-foreground">{view.taxonomyLabel}</span> : null}
      </p>
      <dl className="flex flex-col">
        {view.taxonomy.map((c) => (
          <div key={c.id} className="grid grid-cols-1 gap-2 border-t border-border py-3 md:grid-cols-[12rem_1fr]">
            <dt className="type-body font-medium">
              {c.label}
              {c.id === "session" || c.id === "executionWindow" ? <span className="type-label block font-normal text-muted-foreground">Derived from the open time</span> : null}
            </dt>
            <dd>
              <ul className="flex flex-wrap gap-2">
                {c.tags.map((t) => (
                  <li key={t.value}>
                    <TagChip category={c.id} value={t.value} description={view.app ? t.description : undefined} />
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

function Versions({ view }: { view: ModelDetailView }) {
  const { headers, rows } = view.versions;
  return (
    <Card id="model-versions" title="Versions">
      <p className="type-body text-muted-foreground">Publishing a draft creates a new version; reviews keep the version they were graded on.</p>
      {view.draft ? (
        <p className="type-body flex flex-wrap items-center gap-x-3 gap-y-1 rounded-md bg-raised px-3 py-2">
          <span>Draft started {dateLabel(view.draft.started)}: not published, not used for grading.</span>
          <Link href={`${view.basePath}/${view.slug}/edit` as Route} className="rounded-sm underline underline-offset-4 outline-none focus-visible:ring-2 focus-visible:ring-ring">
            Continue draft
          </Link>
        </p>
      ) : null}
      <Table>
        <caption className="sr-only">Model versions</caption>
        <TableHeader>
          <TableRow>
            <TableHead>Version</TableHead>
            <TableHead>Published</TableHead>
            {headers.map((h) => (
              <TableHead key={h}>{h}</TableHead>
            ))}
            <TableHead className="text-right">Reviews graded on it</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((v) => (
            <TableRow key={v.id}>
              <TableCell className="font-medium">
                {v.href ? (
                  <Link href={v.href as Route} className="rounded-sm underline decoration-border underline-offset-4 outline-none hover:decoration-current focus-visible:ring-2 focus-visible:ring-ring">
                    Version {v.number}
                  </Link>
                ) : (
                  <>Version {v.number}</>
                )}{" "}
                {v.current ? <span className="type-label ml-1 text-muted-foreground">current</span> : null}
              </TableCell>
              <TableCell>{dateLabel(v.published)}</TableCell>
              {v.cells.map((c, i) => (
                <TableCell key={headers[i] ?? i} className="tabular-nums">
                  {c}
                </TableCell>
              ))}
              <TableCell className="text-right tabular-nums">{v.reviews}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </Card>
  );
}

/** Model detail (design-direction §2.9, `caa18fba`), tabs as path segments. */
export function ModelDetail({ view, tab }: { view: ModelDetailView; tab: ModelTab }) {
  return (
    <div className="flex flex-col gap-6">
      <ModelHeader view={view} />
      <Tabs view={view} tab={tab} />
      <ModelTabBody view={view} tab={tab} />
    </div>
  );
}

/** One tab's content. */
export function ModelTabBody({ view, tab }: { view: ModelDetailView; tab: ModelTab }) {
  const name = view.name;
  return (
    <>
      {tab === "overview" ? (
        <Overview view={view} />
      ) : tab === "rules" ? (
        <Rules view={view} />
      ) : tab === "taxonomy" ? (
        <Taxonomy view={view} />
      ) : tab === "trades" ? (
        view.trades ? (
          <section aria-label={`${name} trades`} className="card-surface p-5">
            <TradeTable rows={view.trades} columns={["date", "pair", "side", "setup", "window", "net", "r", "stars", "tags", "reviewed"]} caption={`${name} trades, November 2026`} />
          </section>
        ) : (
          <div className="card-surface">
            <EmptyState
              title="No trades yet"
              description={`Trades you log against ${name} appear here.`}
              action={
                <Button disabled>
                  <FileUp aria-hidden strokeWidth={1.5} />
                  Import trades
                  <Soon />
                </Button>
              }
            />
          </div>
        )
      ) : tab === "missed" ? (
        <div className="card-surface">
          <EmptyState
            title="No missed trades to show"
            description={
              view.app
                ? "Once you log missed trades they appear here, left out of reports by default."
                : "Missed trades aren't in the sample data yet. Once you log them they appear here, left out of reports by default."
            }
            action={
              view.app ? (
                <Button disabled>
                  Log a missed trade
                  <Soon />
                </Button>
              ) : (
                <Link href="/lab/add-trade/missed" className={buttonVariants()}>
                  Log a missed trade
                </Link>
              )
            }
          />
        </div>
      ) : tab === "notes" && view.app ? (
        <div className="card-surface">
          <EmptyState
            title="No notes yet"
            description={`Notes about ${name} will live here, next to its rules.`}
            action={
              <Button disabled>
                Write a note
                <Soon />
              </Button>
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
        <Versions view={view} />
      )}
    </>
  );
}
