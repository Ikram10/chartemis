/**
 * Sample milestones in a backtest session (audit P2-3): the counts at which a strategy's figures start
 * to be evidence. Counted over the session's rule-following graded trades with an R, as Compare counts them.
 */
export const SAMPLE_MILESTONES = [30, 50, 100] as const;
export type SampleMilestone = (typeof SAMPLE_MILESTONES)[number];

const WORDS: Record<SampleMilestone, string> = {
  30: "30 trades: enough to compare with live.",
  50: "50 trades: a fair read of these rules.",
  100: "100 trades: solid evidence for these rules.",
};

/** The highest milestone reached, with its line; null under 30. */
export function sampleMilestone(trades: number): { readonly at: SampleMilestone; readonly text: string } | null {
  const at = [...SAMPLE_MILESTONES].reverse().find((m) => trades >= m);
  return at ? { at, text: WORDS[at] } : null;
}
