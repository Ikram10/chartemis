import { AppDashboard } from "@/components/dashboard/app-dashboard";
import { LAB_NOW } from "@/components/dashboard/dashboard-page";
import { TodayCard } from "@/components/dashboard/today-card";
import { TodayBanner } from "@/components/today/today-banner";
import { ChallengeCard } from "@/components/accounts/challenge-card";
import { ViewModeSwitch } from "@/components/view-mode-switch";
import { challengeView } from "@/lib/accounts/challenge";
import { newDailyLoss, type AccountForm } from "@/lib/accounts/model";
import type { OpenEntry } from "@/lib/accounts/open-equity";
import { tightestBuffer, todayView, type TodayAccount } from "@/lib/today/today";
import { LAB_TODAY_LINKS } from "@/lab/app-shell-data";
import { LAB_INSTANT } from "@/lab/challenge-data";
import { FTMO_ACCOUNT } from "@/lab/settings-data";
import { LAB_SETTINGS } from "@/lab/trading-settings";

/** A prop account whose daily loss is the higher of balance or equity and whose max loss trails the highest equity (sample). */
const PROP: AccountForm = {
  ...FTMO_ACCOUNT,
  id: "lab-prop-equity",
  name: "Prop 100k",
  firm: "Sample firm",
  rules: {
    dailyLoss: { ...newDailyLoss(), mode: "pct", value: 5, basis: "higher_of_balance_or_equity" },
    maxLoss: { mode: "pct", value: 10, kind: "trailing", trailingBase: "highest_equity" },
  },
};

/** Typed at 10:42 UK, six minutes before the lab clock: an open loss of $1,200. */
const ENTRY: OpenEntry = { pnl: -1_200, at: new Date(LAB_INSTANT.getTime() - 6 * 60_000).toISOString(), dayStartEquity: null, highestEquityToday: null, highestEquity: null };

const at = (account: AccountForm, open: OpenEntry | null): TodayAccount => ({
  id: account.id,
  name: account.name,
  currency: account.currency,
  active: true,
  view: challengeView({ account, balance: 100_400, equity: 100_400, dayStartBalance: 100_000, highestBalance: 100_400, tradingDays: 2, now: LAB_INSTANT, maxRiskPct: LAB_SETTINGS.risk.maxRiskPct, open }),
});

/** A second account on the same rules, its open P&L not typed yet. */
const BEFORE = at({ ...PROP, id: "lab-prop-equity-2", name: "Second prop 100k" }, null);
const AFTER = at(PROP, ENTRY);
/** A larger open loss ($4,000), so the firm's daily loss binds, not your own stop: fresh, and typed 45 minutes before the lab clock. */
const DEEP = at({ ...PROP, id: "lab-prop-equity-deep" }, { ...ENTRY, pnl: -4_000 });
const STALE_ENTRY = { ...ENTRY, pnl: -4_000, at: new Date(LAB_INSTANT.getTime() - 45 * 60_000).toISOString() };
const STALE = at({ ...PROP, id: "lab-prop-equity-stale" }, STALE_ENTRY);
const HIT = at({ ...PROP, id: "lab-prop-equity-hit" }, { ...STALE_ENTRY, pnl: -5_500 });

/** The Dashboard's Today banner on one account: the room "up to" and "as of" the typed open P&L (Codex review W1). */
function Banner({ account, label }: { account: TodayAccount; label: string }) {
  const b = tightestBuffer(todayView({ now: LAB_NOW, settings: LAB_SETTINGS, accounts: [account], tradesToday: 1 }));
  return (
    <TodayBanner
      label={label}
      prepared
      graded={false}
      closed={false}
      ungraded={1}
      href="/lab/app-shell/day"
      gradeHref="/lab/grade"
      room={b ? { buffer: b, account: null, timeZone: LAB_SETTINGS.timeZone, nowMs: LAB_INSTANT.getTime() } : null}
    />
  );
}

/**
 * Audit P0-5: open P&L typed by hand for a firm limit measured from equity. Before (needs your open
 * P&L, Enter open P&L), and after (the room from balance + open P&L; the max loss's high assumed, so
 * "up to"). Sample data; nothing is kept in the lab.
 */
export default function LabTodayOpenPnl() {
  return (
    <AppDashboard
      now={LAB_NOW}
      account={null}
      viewMode={<ViewModeSwitch currency="USD" />}
      today={
        <div className="flex flex-col gap-6">
          <Banner account={DEEP} label="Today, open P&L just typed" />
          <Banner account={STALE} label="Today, open P&L 45 minutes old" />
          <Banner account={HIT} label="Today, daily loss limit reached" />
          <TodayCard settings={LAB_SETTINGS} accounts={[AFTER, BEFORE]} now={LAB_NOW} links={LAB_TODAY_LINKS} tradesToday={1} limitsOpen openNowMs={LAB_INSTANT.getTime()} />
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <ChallengeCard
              name={BEFORE.name}
              subtitle="Sample firm · Evaluation · USD"
              currency="USD"
              view={BEFORE.view}
              accountId={BEFORE.id}
              timeZone={LAB_SETTINGS.timeZone}
              openNowMs={LAB_INSTANT.getTime()}
              sample
            />
            <ChallengeCard
              name={PROP.name}
              subtitle="Sample firm · Evaluation · USD"
              currency="USD"
              view={AFTER.view}
              accountId={AFTER.id}
              timeZone={LAB_SETTINGS.timeZone}
              openNowMs={LAB_INSTANT.getTime()}
              sample
            />
          </div>
        </div>
      }
      nextStep={null}
    />
  );
}
