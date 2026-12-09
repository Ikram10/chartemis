import { TodayBanner } from "@/components/today/today-banner";
import { stopSignals, tightestBuffer, todayView } from "@/lib/today/today";
import { LAB_NOW } from "@/components/dashboard/dashboard-page";
import { AppDashboard, DashboardNextStep } from "@/components/dashboard/app-dashboard";
import { TodayCard } from "@/components/dashboard/today-card";
import { ViewModeSwitch } from "@/components/view-mode-switch";
import { challengeView } from "@/lib/accounts/challenge";
import type { AccountForm } from "@/lib/accounts/model";
import type { TodayAccount } from "@/lib/today/today";
import { LAB_TODAY_LINKS } from "@/lab/app-shell-data";
import { LAB_INSTANT } from "@/lab/challenge-data";
import { FTMO_ACCOUNT } from "@/lab/settings-data";
import { LAB_SETTINGS } from "@/lab/trading-settings";

const RISK = LAB_SETTINGS.risk.maxRiskPct;

const at = (account: AccountForm, balance: number, low = balance): TodayAccount => ({
  id: account.id,
  name: account.name,
  currency: account.currency,
  active: true,
  view: challengeView({
    account,
    balance,
    equity: balance,
    dayStartBalance: account.baseBalance,
    ownDay: { startBalance: account.baseBalance, lowBalance: low },
    highestBalance: account.baseBalance,
    tradingDays: 1,
    now: LAB_INSTANT,
    maxRiskPct: RISK,
  }),
});

/** The FTMO account after a −2,200 day: past your −2% daily stop. */
const FTMO_HIT = at(FTMO_ACCOUNT, 97_800);
/** A personal account with no firm limit: only your own daily stop applies. */
const PERSONAL = at({ ...FTMO_ACCOUNT, id: "lab-personal", name: "Personal 50k", firm: "", baseBalance: 50_000, initialBalance: 50_000, rules: {} }, 49_600);
/** A prop account whose daily loss is measured from equity: it needs live prices. */
const EQUITY = at({
  ...FTMO_ACCOUNT,
  id: "lab-equity",
  name: "Prop 25k",
  baseBalance: 25_000,
  initialBalance: 25_000,
  rules: { dailyLoss: { ...FTMO_ACCOUNT.rules.dailyLoss!, basis: "start_of_day_equity" } },
}, 25_000);

/**
 * The Today card's states no other lab page shows (ui-reviewer, V1.1 P0-7): a hit hero with other
 * accounts and a needs-equity line, All limits open, trades over the limit, and every limit hit.
 */
const SEVERAL = todayView({ now: LAB_NOW, settings: LAB_SETTINGS, accounts: [FTMO_HIT, PERSONAL, EQUITY], tradesToday: 5 });

export default function LabTodayStates() {
  return (
    <AppDashboard
      now={LAB_NOW}
      account={null}
      viewMode={<ViewModeSwitch currency="USD" />}
      today={
        <div className="flex flex-col gap-6">
          {/* V1.1 P1-12 (F8): the banner's stop signal, worked out from the same accounts as the card below. */}
          <TodayBanner
            prepared
            graded={false}
            closed={false}
            ungraded={1}
            href="/lab/app-shell/day"
            gradeHref="/lab/grade"
            stop={stopSignals(SEVERAL)}
            room={(() => {
              const b = tightestBuffer(SEVERAL);
              return b ? { buffer: b, account: b.name } : null;
            })()}
          />
          <TodayCard id="today-several" settings={LAB_SETTINGS} accounts={[FTMO_HIT, PERSONAL, EQUITY]} now={LAB_NOW} links={LAB_TODAY_LINKS} tradesToday={5} limitsOpen />
          <TodayCard id="today-all-hit" settings={LAB_SETTINGS} accounts={[FTMO_HIT]} now={LAB_NOW} links={LAB_TODAY_LINKS} tradesToday={2} />
        </div>
      }
      nextStep={<DashboardNextStep activeAccounts={3} totalAccounts={3} accountsPath="/lab/app-shell/accounts" />}
    />
  );
}
