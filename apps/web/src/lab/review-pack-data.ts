/** The review pack's trades in the lab: the fixture month's own trade pages, as the live action sends them. */
import { packGrade, type PeriodPack } from "@/lib/review-pack/period";
import { rangeLabel } from "@/lib/format";
import { recapRange } from "@/lib/reports/recaps";
import { labLiveTrade } from "./app-shell-trade";
import { FIXTURE_TAG_CATEGORIES } from "./fixture-tags";
import { TRADE_ROWS } from "./trades-data";

/** The fixture tags name their category by id; the app's grades name it by its label. */
const LABEL = new Map<string, string>(FIXTURE_TAG_CATEGORIES.map((c) => [c.id, c.label]));

/** The fixture trades closed from one day to another (day keys, both included), in close order. */
export function labPeriodPack(from: string, to: string): PeriodPack {
  const rows = TRADE_ROWS.filter(({ fixture: t }) => t.openedAt.slice(0, 10) >= from && t.openedAt.slice(0, 10) <= to).sort((a, b) =>
    `${a.fixture.openedAt.slice(0, 10)}${a.fixture.closedAt}` < `${b.fixture.openedAt.slice(0, 10)}${b.fixture.closedAt}` ? -1 : 1,
  );
  return {
    notesRead: true,
    trades: rows.map(({ fixture: t, slug }) => {
      const live = labLiveTrade(slug);
      return {
        title: `${t.day} · ${t.pair} ${t.direction.toLowerCase()} · ${t.model}`,
        r: t.r,
        discretionary: false,
        grade: live?.grade ? packGrade({ ...live.grade, tags: live.grade.tags.map((x) => ({ ...x, category: LABEL.get(x.category) ?? "Model" })) }) : null,
        context: rangeLabel(t.window),
        note: slug === "16-nov" ? "Sample note: your own words about the trade go here, beside its figures and grade." : null,
      };
    }),
  };
}

/** A lab recap's trades. */
export function labRecapPack(id: string): PeriodPack | undefined {
  const p = recapRange(id);
  return p ? labPeriodPack(p.from, p.to) : undefined;
}
