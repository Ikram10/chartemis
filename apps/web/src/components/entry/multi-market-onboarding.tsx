"use client";

import { PIP_VALUE_DEFAULT_CURRENCY, type InstrumentChecked } from "@chartemis/core";
import { AlertTriangle, ArrowLeft, CheckCircle2 } from "lucide-react";
import Link from "next/link";
import { useId, useState } from "react";
import { ContractCheck } from "@/components/trading-settings/contract-check";
import { Pick } from "@/components/settings/form-parts";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  MARKET_ONBOARDING_FIXTURES,
  ONBOARDING_PLATFORMS,
  type MarketOnboardingFixture,
  type OnboardingPlatform,
} from "@/lab/multi-market-onboarding";
import { cn } from "@/lib/utils";

const ZONES = [
  { value: "Europe/London", label: "Europe/London" },
  { value: "America/New_York", label: "America/New_York" },
  { value: "Europe/Frankfurt", label: "Europe/Frankfurt" },
  { value: "UTC", label: "UTC" },
] as const;

/**
 * Multi-market onboarding and contract verification flow (#177):
 * platform, timezone, currency, symbol mapping, known cash movement check, and net R preview.
 */
export function MultiMarketOnboarding() {
  const id = useId();
  const [platformId, setPlatformId] = useState<OnboardingPlatform>("ctrader-csv");
  const [fixtureId, setFixtureId] = useState<MarketOnboardingFixture["id"]>("eurusd");
  const fixture = MARKET_ONBOARDING_FIXTURES.find((f) => f.id === fixtureId) ?? MARKET_ONBOARDING_FIXTURES[0]!;

  const [userZone, setUserZone] = useState(fixture.userZone);
  const [rawSymbol, setRawSymbol] = useState(fixture.rawSymbol);
  const [pipSize, setPipSize] = useState(String(fixture.instrument.pipSize));
  const [pipValueAmount, setPipValueAmount] = useState(String(fixture.instrument.pipValue.amount));
  const [pipValueCurrency, setPipValueCurrency] = useState(fixture.instrument.pipValue.currency ?? PIP_VALUE_DEFAULT_CURRENCY);
  const [sizeStep, setSizeStep] = useState(String(fixture.instrument.sizeStep ?? 0.01));
  const [minSize, setMinSize] = useState(String(fixture.instrument.minSize ?? 0.01));

  const selectFixture = (next: MarketOnboardingFixture) => {
    setFixtureId(next.id);
    setUserZone(next.userZone);
    setRawSymbol(next.rawSymbol);
    setPipSize(String(next.instrument.pipSize));
    setPipValueAmount(String(next.instrument.pipValue.amount));
    setPipValueCurrency(next.instrument.pipValue.currency ?? PIP_VALUE_DEFAULT_CURRENCY);
    setSizeStep(String(next.instrument.sizeStep ?? 0.01));
    setMinSize(String(next.instrument.minSize ?? 0.01));
  };

  const platform = ONBOARDING_PLATFORMS.find((p) => p.id === platformId) ?? ONBOARDING_PLATFORMS[0]!;

  const liveInstrument: InstrumentChecked = {
    ...fixture.instrument,
    pipSize: Number(pipSize),
    pipValue: {
      ...fixture.instrument.pipValue,
      amount: Number(pipValueAmount),
      currency: pipValueCurrency.trim().toUpperCase(),
    },
    sizeStep: Number(sizeStep),
    minSize: Number(minSize),
  };

  const mappedSymbol = rawSymbol.trim().replace(/\.raw$/i, "").replace(/\//g, "").toUpperCase();
  const symbolMatches = mappedSymbol === fixture.instrument.symbol.toUpperCase();

  return (
    <div className="flex flex-col gap-6">
      <Link
        href="/lab/import"
        className="type-label inline-flex items-center gap-1.5 self-start rounded-sm text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
      >
        <ArrowLeft aria-hidden strokeWidth={1.5} className="size-4" /> Import
      </Link>

      <section aria-labelledby={`${id}-fixtures`} className="card-surface flex flex-col gap-4 p-5">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <div>
            <h2 id={`${id}-fixtures`} className="type-card-title">
              Market fixtures
            </h2>
            <p className="type-label text-muted-foreground">
              Walk FX, index futures, and gold CFD specs with trader-provided broker values before importing.
            </p>
          </div>
          <span className="type-micro rounded-sm bg-raised px-2 py-1 text-muted-foreground">
            {fixture.context === "backtest-session" ? "Backtest session · isolated" : "Live account · isolated"}
          </span>
        </div>

        <div role="tablist" aria-label="Market fixtures" className="flex flex-wrap gap-2">
          {MARKET_ONBOARDING_FIXTURES.map((item) => {
            const active = item.id === fixture.id;
            return (
              <Button
                key={item.id}
                role="tab"
                aria-selected={active}
                size="sm"
                variant={active ? "default" : "secondary"}
                onClick={() => selectFixture(item)}
              >
                {item.title}
              </Button>
            );
          })}
        </div>
        <p className="type-label text-muted-foreground">{fixture.note}</p>
      </section>

      <section aria-labelledby={`${id}-setup`} className="card-surface flex flex-col gap-4 p-5">
        <h2 id={`${id}-setup`} className="type-card-title">
          1. Platform, time zone, currency and symbol mapping
        </h2>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="flex flex-col gap-1.5">
            <span aria-hidden className="type-label text-muted-foreground">
              Platform / export
            </span>
            <Pick
              id={`${id}-platform`}
              label="Import platform"
              value={platformId}
              options={ONBOARDING_PLATFORMS.map((p) => ({ value: p.id, label: p.label }))}
              onChange={(v) => setPlatformId(v)}
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <span aria-hidden className="type-label text-muted-foreground">
              Display time zone
            </span>
            <Pick
              id={`${id}-zone`}
              label="Trader time zone"
              value={userZone}
              options={ZONES}
              onChange={(v) => setUserZone(v)}
            />
            <span className="type-micro text-muted-foreground">Server: {fixture.serverZone}</span>
          </div>

          <div className="flex flex-col gap-1.5">
            <span className="type-label text-muted-foreground">Account context</span>
            <p className="type-body font-medium text-foreground">{fixture.accountLabel}</p>
            <span className="type-micro text-muted-foreground">
              Instrument valued in {pipValueCurrency.toUpperCase() || "—"}
            </span>
          </div>

          <div className="flex flex-col gap-1.5">
            <label htmlFor={`${id}-raw-symbol`} className="type-label text-muted-foreground">
              Export symbol → Instrument
            </label>
            <Input
              id={`${id}-raw-symbol`}
              value={rawSymbol}
              onChange={(e) => setRawSymbol(e.target.value)}
              className="h-9 font-mono"
            />
            <span className="type-micro flex items-center gap-1.5 text-muted-foreground">
              {symbolMatches ? (
                <>
                  <CheckCircle2 aria-hidden strokeWidth={1.75} className="size-3.5 shrink-0 text-laurel" />
                  <span className="text-foreground">Maps to {fixture.instrument.symbol} ({fixture.instrument.label})</span>
                </>
              ) : (
                <>
                  <AlertTriangle aria-hidden strokeWidth={1.75} className="size-3.5 shrink-0 text-ochre" />
                  <span className="text-foreground">Unmapped symbol ({mappedSymbol || "blank"})</span>
                </>
              )}
            </span>
          </div>
        </div>

        {!platform.supported ? (
          <div role="alert" className="flex items-start gap-2 rounded-md border border-border bg-raised p-3 type-label">
            <AlertTriangle aria-hidden strokeWidth={1.75} className="mt-0.5 size-4 shrink-0 text-ochre" />
            <span className="text-foreground">{platform.note}</span>
          </div>
        ) : (
          <p className="type-label text-muted-foreground">{platform.note}</p>
        )}

        <div className="grid grid-cols-2 gap-3 border-t border-border/60 pt-4 sm:grid-cols-3 lg:grid-cols-5">
          <div className="flex flex-col gap-1">
            <label htmlFor={`${id}-pip-size`} className="type-micro text-muted-foreground">
              Step size ({fixture.instrument.stepName ?? "pip"})
            </label>
            <Input
              id={`${id}-pip-size`}
              inputMode="decimal"
              value={pipSize}
              onChange={(e) => setPipSize(e.target.value)}
              className="h-8 font-mono tabular-nums"
            />
          </div>
          <div className="flex flex-col gap-1">
            <label htmlFor={`${id}-pip-val`} className="type-micro text-muted-foreground">
              Value per step
            </label>
            <Input
              id={`${id}-pip-val`}
              inputMode="decimal"
              value={pipValueAmount}
              onChange={(e) => setPipValueAmount(e.target.value)}
              className="h-8 font-mono tabular-nums"
            />
          </div>
          <div className="flex flex-col gap-1">
            <label htmlFor={`${id}-pip-ccy`} className="type-micro text-muted-foreground">
              Value currency
            </label>
            <Input
              id={`${id}-pip-ccy`}
              value={pipValueCurrency}
              maxLength={3}
              onChange={(e) => setPipValueCurrency(e.target.value.toUpperCase())}
              className="h-8 font-mono uppercase"
            />
          </div>
          <div className="flex flex-col gap-1">
            <label htmlFor={`${id}-size-step`} className="type-micro text-muted-foreground">
              Size step ({fixture.instrument.unit ?? "lot"})
            </label>
            <Input
              id={`${id}-size-step`}
              inputMode="decimal"
              value={sizeStep}
              onChange={(e) => setSizeStep(e.target.value)}
              className="h-8 font-mono tabular-nums"
            />
          </div>
          <div className="flex flex-col gap-1">
            <label htmlFor={`${id}-min-size`} className="type-micro text-muted-foreground">
              Smallest size
            </label>
            <Input
              id={`${id}-min-size`}
              inputMode="decimal"
              value={minSize}
              onChange={(e) => setMinSize(e.target.value)}
              className="h-8 font-mono tabular-nums"
            />
          </div>
        </div>
      </section>

      <section aria-labelledby={`${id}-verify`} className="card-surface flex flex-col gap-4 p-5">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 id={`${id}-verify`} className="type-card-title">
            2. Known cash movement &amp; net R preview
          </h2>
          <span className="type-micro text-muted-foreground">
            Checked via core contract &amp; import payload rules
          </span>
        </div>

        <div className={cn(!platform.supported && "pointer-events-none opacity-60")} aria-disabled={!platform.supported || undefined}>
          <ContractCheck
            key={fixture.id}
            instrument={liveInstrument}
            context={fixture.context}
            initial={fixture.draft}
          />
        </div>

        <div className="flex flex-wrap items-center justify-end gap-3 border-t border-border/60 pt-4">
          <Link href="/lab/settings/instruments/open" className={buttonVariants({ variant: "secondary", size: "sm" })}>
            Open Instrument settings
          </Link>
          <Link
            href="/lab/import/preview"
            aria-disabled={!platform.supported || undefined}
            className={cn(buttonVariants({ size: "sm" }), !platform.supported && "pointer-events-none opacity-50")}
          >
            Continue to import preview
          </Link>
        </div>
      </section>
    </div>
  );
}
