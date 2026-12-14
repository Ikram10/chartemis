"use client";

import {
  checkContractMovement,
  importPayload,
  instrumentSpec,
  PIP_VALUE_DEFAULT_CURRENCY,
  type CurrencyRates,
  type ExportRow,
  type ImportTrade,
  type InstrumentChecked,
  type RStatus,
  type TradingSettings,
} from "@chartemis/core";
import { AlertTriangle, CheckCircle2 } from "lucide-react";
import { useId, useMemo, useState } from "react";
import { Pick } from "@/components/settings/form-parts";
import { Input } from "@/components/ui/input";
import { formatR } from "@/lib/format";
import { cn } from "@/lib/utils";

export type ContractContext = "live" | "backtest-session";

export interface ContractCheckInput {
  readonly instrument: InstrumentChecked;
  readonly accountCurrency: string;
  readonly conversionRate: number | null;
  readonly context: ContractContext;
  readonly direction: "long" | "short";
  readonly entry: number;
  readonly exit: number;
  readonly size: number;
  readonly expectedGross: number;
  readonly stop: number | null;
  readonly commission: number;
  readonly swap: number;
}

export interface ContractCheckOutput {
  readonly check: ReturnType<typeof checkContractMovement>;
  readonly netR: number | null;
  readonly risk: number | null;
  readonly net: number | null;
  readonly rStatus: RStatus | "invalid";
}

const PREVIEW_SETTINGS: Pick<TradingSettings, "timeZone" | "anchorZone" | "sessions" | "executionWindows"> = {
  timeZone: "UTC",
  anchorZone: null,
  sessions: [],
  executionWindows: [],
};

/**
 * Verify a trader-supplied gross cash movement with core `checkContractMovement` and preview net R
 * via `importPayload`. Never duplicates contract or currency conversion rules in UI components.
 */
export function verifyContractAndR(input: ContractCheckInput): ContractCheckOutput {
  const accountCurrency = input.accountCurrency.trim().toUpperCase();
  const spec = instrumentSpec(input.instrument);
  const pipCurrency = (input.instrument.pipValue.currency ?? PIP_VALUE_DEFAULT_CURRENCY).toUpperCase();
  const instrument: InstrumentChecked = {
    ...input.instrument,
    pipValue: { ...input.instrument.pipValue, currency: pipCurrency },
    sizeStep: input.instrument.sizeStep ?? spec.sizeStep,
    minSize: input.instrument.minSize ?? spec.minSize,
  };
  const needsConversion = Boolean(pipCurrency && accountCurrency && pipCurrency !== accountCurrency);
  const validRate = input.conversionRate !== null && Number.isFinite(input.conversionRate) && input.conversionRate > 0;
  const rates: CurrencyRates | undefined = needsConversion
    ? validRate && pipCurrency
      ? { [pipCurrency]: input.conversionRate as number }
      : {}
    : undefined;

  const check = checkContractMovement({
    instrument,
    accountCurrency,
    rates,
    direction: input.direction,
    entry: input.entry,
    exit: input.exit,
    size: input.size,
    expectedGross: input.expectedGross,
  });

  const canPreviewR =
    Number.isFinite(input.entry) &&
    input.entry > 0 &&
    Number.isFinite(input.exit) &&
    input.exit > 0 &&
    Number.isFinite(input.size) &&
    input.size > 0 &&
    Number.isFinite(input.expectedGross) &&
    Number.isFinite(input.commission) &&
    input.commission >= 0 &&
    Number.isFinite(input.swap);

  if (!canPreviewR || !/^[A-Z]{3}$/.test(accountCurrency)) {
    return { check, netR: null, risk: null, net: null, rStatus: "invalid" };
  }

  const openAt = new Date("2026-11-19T08:00:00Z");
  const closeAt = new Date("2026-11-19T09:00:00Z");
  const closeRow: ExportRow = {
    line: 2,
    positionId: "preview-1",
    symbol: input.instrument.symbol,
    side: input.direction === "long" ? "Buy" : "Sell",
    volume: input.size,
    openAt,
    closeAt,
    openWall: "2026-11-19T08:00:00",
    closeWall: "2026-11-19T09:00:00",
    openPrice: input.entry,
    closePrice: input.exit,
    profit: input.expectedGross,
    commission: -input.commission,
    swap: -input.swap,
    net: input.expectedGross - input.commission - input.swap,
    stop: input.stop,
    target: null,
    key: "preview-1:close",
  };
  const trade: ImportTrade = {
    positionId: "preview-1",
    symbol: input.instrument.symbol,
    direction: input.direction,
    openAt,
    openWall: "2026-11-19T08:00:00",
    entry: input.entry,
    closes: [closeRow],
    lots: input.size,
    gross: input.expectedGross,
    commission: input.commission,
    swap: input.swap,
    net: closeRow.net,
    target: null,
    stop: input.stop !== null ? { kind: "given", stop: input.stop } : { kind: "none" },
    keys: [closeRow.key],
    openLots: 0,
  };

  // Session rates take precedence over live FX, even when the session lacks the needed rate.
  const payload = importPayload({
    id: "preview-trade",
    accountId: "preview-account",
    accountCurrency,
    instrument: input.instrument,
    settings: PREVIEW_SETTINGS,
    trade,
    stop: input.stop,
    target: null,
    session: input.context === "backtest-session" ? { rates: rates ?? {}, sizedBalance: null } : null,
    fx:
      input.context === "live" && needsConversion && validRate && pipCurrency
        ? { from: pipCurrency, rate: input.conversionRate as number, date: "2026-11-18", source: "ecb" }
        : null,
  });

  return {
    check,
    netR: payload.r,
    risk: payload.risk,
    net: payload.net,
    rStatus: payload.rStatus,
  };
}

export interface ContractExampleDraft {
  readonly accountCurrency?: string;
  readonly conversionRate?: string;
  readonly direction?: "long" | "short";
  readonly entry?: string;
  readonly exit?: string;
  readonly size?: string;
  readonly expectedGross?: string;
  readonly stop?: string;
  readonly commission?: string;
  readonly swap?: string;
}

const DIRECTIONS = [
  { value: "long", label: "Long" },
  { value: "short", label: "Short" },
] as const;

const moneySymbol = (ccy: string) => (ccy === "USD" ? "$" : ccy === "GBP" ? "£" : ccy === "EUR" ? "€" : `${ccy} `);

export function formatSignedMoney(amount: number, currency: string): string {
  const sym = moneySymbol(currency.toUpperCase());
  const sign = amount > 0 ? "+" : amount < 0 ? "−" : "";
  return `${sign}${sym}${Math.abs(amount).toFixed(2)}`;
}

function parseOptionalNumber(raw: string): number | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const n = Number(trimmed);
  return Number.isFinite(n) ? n : Number.NaN;
}

/**
 * Interactive contract check against a known broker cash movement, plus optional Net R preview.
 */
export function ContractCheck({
  instrument,
  context = "live",
  initial,
  className,
}: {
  instrument: InstrumentChecked;
  context?: ContractContext;
  initial?: ContractExampleDraft;
  className?: string;
}) {
  const id = useId();
  const spec = instrumentSpec(instrument);
  const pipCurrency = (instrument.pipValue.currency ?? PIP_VALUE_DEFAULT_CURRENCY).toUpperCase();

  const [accountCurrency, setAccountCurrency] = useState(initial?.accountCurrency ?? pipCurrency);
  const [conversionRate, setConversionRate] = useState(initial?.conversionRate ?? "");
  const [direction, setDirection] = useState<"long" | "short">(initial?.direction ?? "long");
  const [entry, setEntry] = useState(initial?.entry ?? "1.1000");
  const [exit, setExit] = useState(initial?.exit ?? "1.1010");
  const [size, setSize] = useState(initial?.size ?? String(spec.minSize));
  const [expectedGross, setExpectedGross] = useState(initial?.expectedGross ?? "");
  const [stop, setStop] = useState(initial?.stop ?? "");
  const [commission, setCommission] = useState(initial?.commission ?? "0");
  const [swap, setSwap] = useState(initial?.swap ?? "0");

  const normalizedAccCcy = accountCurrency.trim().toUpperCase();
  const needsConversion = Boolean(pipCurrency && normalizedAccCcy && pipCurrency !== normalizedAccCcy);

  const result = useMemo(() => {
    const parsedEntry = Number(entry);
    const parsedExit = Number(exit);
    const parsedSize = Number(size);
    const parsedGross = expectedGross.trim() === "" ? Number.NaN : Number(expectedGross);
    const parsedRate = parseOptionalNumber(conversionRate);
    const parsedStop = parseOptionalNumber(stop);
    const parsedCommission = commission.trim() === "" ? 0 : Number(commission);
    const parsedSwap = swap.trim() === "" ? 0 : Number(swap);

    return verifyContractAndR({
      instrument,
      accountCurrency: normalizedAccCcy,
      conversionRate: parsedRate,
      context,
      direction,
      entry: parsedEntry,
      exit: parsedExit,
      size: parsedSize,
      expectedGross: parsedGross,
      stop: parsedStop !== null && Number.isFinite(parsedStop) && parsedStop > 0 ? parsedStop : null,
      commission: parsedCommission,
      swap: parsedSwap,
    });
  }, [instrument, normalizedAccCcy, conversionRate, context, direction, entry, exit, size, expectedGross, stop, commission, swap]);

  const hasExpectedInput = expectedGross.trim().length > 0;

  return (
    <div className={cn("flex flex-col gap-3 rounded-md border border-border/70 bg-surface p-3", className)}>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <p className="type-label font-medium text-foreground">Verify contract movement</p>
        <p className="type-micro text-muted-foreground">
          Enter a known trade from your broker to verify gross cash movement before importing.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="flex flex-col gap-1">
          <label htmlFor={`${id}-acc-ccy`} className="type-micro text-muted-foreground">
            Account currency
          </label>
          <Input
            id={`${id}-acc-ccy`}
            value={accountCurrency}
            onChange={(e) => setAccountCurrency(e.target.value.toUpperCase())}
            maxLength={3}
            className="h-8 font-mono uppercase"
          />
        </div>

        <div className="flex flex-col gap-1">
          <span aria-hidden className="type-micro text-muted-foreground">
            Direction
          </span>
          <Pick
            id={`${id}-dir`}
            label="Test trade direction"
            value={direction}
            options={DIRECTIONS}
            onChange={setDirection}
          />
        </div>

        <div className="flex flex-col gap-1">
          <label htmlFor={`${id}-size`} className="type-micro text-muted-foreground">
            Size ({spec.unit}s)
          </label>
          <Input
            id={`${id}-size`}
            inputMode="decimal"
            value={size}
            onChange={(e) => setSize(e.target.value)}
            className="h-8 font-mono tabular-nums"
          />
        </div>

        <div className="flex flex-col gap-1">
          <label htmlFor={`${id}-gross`} className="type-micro text-muted-foreground">
            Expected gross ({normalizedAccCcy || "CCY"})
          </label>
          <Input
            id={`${id}-gross`}
            inputMode="decimal"
            placeholder="e.g. 25.00"
            value={expectedGross}
            onChange={(e) => setExpectedGross(e.target.value)}
            className="h-8 font-mono tabular-nums"
          />
        </div>

        <div className="flex flex-col gap-1">
          <label htmlFor={`${id}-entry`} className="type-micro text-muted-foreground">
            Entry price
          </label>
          <Input
            id={`${id}-entry`}
            inputMode="decimal"
            value={entry}
            onChange={(e) => setEntry(e.target.value)}
            className="h-8 font-mono tabular-nums"
          />
        </div>

        <div className="flex flex-col gap-1">
          <label htmlFor={`${id}-exit`} className="type-micro text-muted-foreground">
            Exit price
          </label>
          <Input
            id={`${id}-exit`}
            inputMode="decimal"
            value={exit}
            onChange={(e) => setExit(e.target.value)}
            className="h-8 font-mono tabular-nums"
          />
        </div>

        <div className="flex flex-col gap-1">
          <label htmlFor={`${id}-stop`} className="type-micro text-muted-foreground">
            Initial stop (optional, for R)
          </label>
          <Input
            id={`${id}-stop`}
            inputMode="decimal"
            placeholder="Optional"
            value={stop}
            onChange={(e) => setStop(e.target.value)}
            className="h-8 font-mono tabular-nums"
          />
        </div>

        <div className="flex flex-col gap-1">
          <label htmlFor={`${id}-comm`} className="type-micro text-muted-foreground">
            Costs ({normalizedAccCcy || "CCY"})
          </label>
          <div className="flex gap-1.5">
            <Input
              id={`${id}-comm`}
              aria-label={`Commission in ${normalizedAccCcy || "account currency"}`}
              inputMode="decimal"
              placeholder="Comm"
              value={commission}
              onChange={(e) => setCommission(e.target.value)}
              className="h-8 font-mono tabular-nums"
            />
            <Input
              id={`${id}-swap`}
              aria-label={`Swap in ${normalizedAccCcy || "account currency"}`}
              inputMode="decimal"
              placeholder="Swap"
              value={swap}
              onChange={(e) => setSwap(e.target.value)}
              className="h-8 font-mono tabular-nums"
            />
          </div>
        </div>

        {needsConversion ? (
          <div className="flex flex-col gap-1 sm:col-span-2">
            <label htmlFor={`${id}-rate`} className="type-micro text-muted-foreground">
              {context === "backtest-session" ? "Session conversion rate" : "Conversion rate"} (1 {pipCurrency} in {normalizedAccCcy})
            </label>
            <Input
              id={`${id}-rate`}
              inputMode="decimal"
              placeholder="e.g. 0.79"
              value={conversionRate}
              onChange={(e) => setConversionRate(e.target.value)}
              className="h-8 max-w-44 font-mono tabular-nums"
            />
          </div>
        ) : null}
      </div>

      {hasExpectedInput ? (
        <div role="status" aria-live="polite" className="flex flex-wrap items-center justify-between gap-2 rounded-sm bg-raised px-3 py-2">
          <div className="flex min-w-0 items-center gap-2 type-label">
            {result.check.kind === "match" ? (
              <>
                <CheckCircle2 aria-hidden strokeWidth={1.75} className="size-4 shrink-0 text-laurel" />
                <span className="text-foreground">
                  Matches broker spec · {formatSignedMoney(result.check.gross, normalizedAccCcy)} gross
                </span>
              </>
            ) : result.check.kind === "mismatch" ? (
              <>
                <AlertTriangle aria-hidden strokeWidth={1.75} className="size-4 shrink-0 text-ochre" />
                <span className="text-foreground">
                  Mismatch · expected {formatSignedMoney(Number(expectedGross), normalizedAccCcy)}, spec gives{" "}
                  {formatSignedMoney(result.check.gross, normalizedAccCcy)}. Check step size, value per step, or size.
                </span>
              </>
            ) : result.check.kind === "missing-conversion" ? (
              <>
                <AlertTriangle aria-hidden strokeWidth={1.75} className="size-4 shrink-0 text-ochre" />
                <span className="text-foreground">
                  Missing {pipCurrency} to {normalizedAccCcy} conversion rate.
                </span>
              </>
            ) : (
              <>
                <AlertTriangle aria-hidden strokeWidth={1.75} className="size-4 shrink-0 text-ochre" />
                <span className="text-foreground">
                  Enter valid prices, size ({spec.sizeStep} steps, min {spec.minSize}), and expected gross.
                </span>
              </>
            )}
          </div>

          <div className="type-label tabular-nums text-muted-foreground">
            {result.net !== null ? (
              <>
                Net {formatSignedMoney(result.net, normalizedAccCcy)}
                {result.netR !== null ? (
                  <>
                    {" "}
                    · <span className="font-medium text-foreground">{formatR(result.netR)}</span>
                  </>
                ) : result.rStatus === "no-stop" ? (
                  " · No R (add initial stop)"
                ) : result.rStatus === "no-pip-value" ? (
                  " · No R (missing conversion)"
                ) : result.rStatus === "invalid-stop" ? (
                  " · No R (invalid stop)"
                ) : null}
              </>
            ) : null}
          </div>
        </div>
      ) : null}
    </div>
  );
}
