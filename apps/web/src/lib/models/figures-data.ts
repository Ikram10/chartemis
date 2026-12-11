/**
 * A model's figures as the server hands them to the Models pages (4C-ii): plain data, so it can
 * cross to the client, where the provider turns it into the store's `ModelFigures`.
 */
import type { FigureStats, MissedTradeFigure, RuleFigure, TradeFigure } from "@/components/models-next/store";

/** A model's Trades and Missed tabs list its newest trades, up to this many. */
export const MODEL_TRADES_SHOWN = 100;

export interface ModelFiguresData {
  readonly stats: FigureStats | null;
  readonly discipline: { readonly score: number | null; readonly graded: number };
  readonly rules: readonly (readonly [string, RuleFigure])[];
  readonly sections: Readonly<Record<string, { readonly passed: number; readonly decided: number }>>;
  readonly trades: readonly TradeFigure[];
  readonly missed: readonly MissedTradeFigure[];
}
