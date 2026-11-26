/**
 * The model the grading panel starts on (3R-iii): the model of the latest graded trade on the same
 * pair and session, else of the latest graded trade, else none. A suggestion only: the user picks.
 * Trades graded with no model (discretionary, no model named) are skipped.
 */
export interface GradedTradeRef {
  readonly pair: string;
  /** The session id at entry, or null outside every session. */
  readonly session: string | null;
  readonly modelId: string | null;
  /** ISO instant. */
  readonly gradedAt: string;
}

export function suggestModel(history: readonly GradedTradeRef[], trade: { readonly pair: string; readonly session: string | null }): string | null {
  const withModel = history.filter((h) => h.modelId !== null).sort((a, b) => (a.gradedAt < b.gradedAt ? 1 : a.gradedAt > b.gradedAt ? -1 : 0));
  const same = withModel.find((h) => h.pair === trade.pair && h.session === trade.session);
  return (same ?? withModel[0])?.modelId ?? null;
}
