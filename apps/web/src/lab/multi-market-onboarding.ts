import type { InstrumentChecked } from "@chartemis/core";
import type { ContractContext, ContractExampleDraft } from "@/components/trading-settings/contract-check";

export type OnboardingPlatform = "ctrader-csv" | "mt5-csv" | "generic-csv";

export interface OnboardingPlatformOption {
  readonly id: OnboardingPlatform;
  readonly label: string;
  readonly supported: boolean;
  readonly note: string;
}

export const ONBOARDING_PLATFORMS: readonly OnboardingPlatformOption[] = [
  {
    id: "ctrader-csv",
    label: "cTrader history CSV",
    supported: true,
    note: "Supported · 18-column closed deals export (Europe/Athens server time).",
  },
  {
    id: "mt5-csv",
    label: "MetaTrader 5 export",
    supported: false,
    note: "Unsupported export · MT5 needs demand confirmation and a sanitised export before parser work.",
  },
  {
    id: "generic-csv",
    label: "Generic CSV",
    supported: false,
    note: "Unsupported export · Generic CSV needs format approval before parser work.",
  },
];

export interface MarketOnboardingFixture {
  readonly id: "eurusd" | "es-futures" | "xauusd-mismatch";
  readonly title: string;
  readonly marketLabel: string;
  readonly rawSymbol: string;
  readonly serverZone: string;
  readonly userZone: string;
  readonly context: ContractContext;
  readonly accountLabel: string;
  readonly instrument: InstrumentChecked;
  readonly draft: ContractExampleDraft;
  readonly note: string;
}

export const MARKET_ONBOARDING_FIXTURES: readonly MarketOnboardingFixture[] = [
  {
    id: "eurusd",
    title: "EUR/USD · FX",
    marketLabel: "Forex",
    rawSymbol: "EURUSD.raw",
    serverZone: "Europe/Athens",
    userZone: "Europe/London",
    context: "live",
    accountLabel: "FTMO 100k · Live (USD)",
    instrument: {
      id: "inst-eurusd",
      symbol: "EURUSD",
      label: "EUR/USD",
      pipSize: 0.0001,
      pipValue: { kind: "fixed", amount: 10, currency: "USD" },
      sizeStep: 0.01,
      minSize: 0.01,
      unit: "lot",
      stepName: "pip",
    },
    draft: {
      accountCurrency: "USD",
      conversionRate: "",
      direction: "long",
      entry: "1.1000",
      exit: "1.1010",
      size: "0.25",
      expectedGross: "25",
      stop: "1.0990",
      commission: "1.25",
      swap: "0",
    },
    note: "Trailing .raw stripped on import. 10 pips × 0.25 lots × $10 = +$25.00 gross (+0.95R net).",
  },
  {
    id: "es-futures",
    title: "ES · Index futures",
    marketLabel: "Futures",
    rawSymbol: "ES",
    serverZone: "Europe/Athens",
    userZone: "America/New_York",
    context: "backtest-session",
    accountLabel: "US Futures Study · Backtest session (GBP)",
    instrument: {
      id: "inst-es",
      symbol: "ES",
      label: "E-mini S&P 500",
      pipSize: 0.25,
      pipValue: { kind: "fixed", amount: 12.5, currency: "USD" },
      sizeStep: 1,
      minSize: 1,
      unit: "contract",
      stepName: "tick",
    },
    draft: {
      accountCurrency: "GBP",
      conversionRate: "0.79",
      direction: "short",
      entry: "6000",
      exit: "6001",
      size: "2",
      expectedGross: "-79",
      stop: "6002",
      commission: "4.50",
      swap: "0",
    },
    note: "Session conversion rate (1 USD = 0.79 GBP) takes precedence over live FX. Short 4 ticks × 2 contracts = −£79.00 gross.",
  },
  {
    id: "xauusd-mismatch",
    title: "XAU/USD · Gold CFD (mismatch)",
    marketLabel: "Commodity",
    rawSymbol: "XAUUSD.raw",
    serverZone: "Europe/Athens",
    userZone: "Europe/London",
    context: "live",
    accountLabel: "Personal 50k · Live (USD)",
    instrument: {
      id: "inst-xauusd",
      symbol: "XAUUSD",
      label: "Gold / USD",
      pipSize: 0.01,
      pipValue: { kind: "fixed", amount: 1, currency: "USD" },
      sizeStep: 0.05,
      minSize: 0.1,
      unit: "lot",
      stepName: "point",
    },
    draft: {
      accountCurrency: "USD",
      conversionRate: "",
      direction: "long",
      entry: "2300",
      exit: "2301.5",
      size: "0.15",
      expectedGross: "225",
      stop: "2297",
      commission: "1.50",
      swap: "0",
    },
    note: "Broker contract size check: expected $225.00 vs spec $22.50 flags a 10× mismatch so you fix the spec before importing.",
  },
];
