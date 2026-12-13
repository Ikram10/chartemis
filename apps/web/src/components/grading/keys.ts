/** The grade panel's keys (3R-iii), shown by "Keys" and "?". Enter saves even from a focused control. */
export const GRADE_KEYS: readonly (readonly [string, string])[] = [
  ["G", "Model: ← → to move, Space to pick"],
  ["↑ ↓ or J K", "Move between rule groups"],
  ["1–9", "Cycle a rule in the current group: Met, Missed, N/A"],
  ["A", "Mark every rule left to grade met"],
  ["S", "Pick the next tag that is needed (setup first)"],
  ["M", "Mistakes tags"],
  ["E", "Emotion"],
  ["R", "Execution stars: ← → or 1–5 to pick, 0 or Backspace to clear"],
  ["← →", "Move along rule options, tags, emotions or stars"],
  ["Space", "Select the focused option"],
  ["D", "Discretionary on or off"],
  ["H", "Hide or show trade results"],
  ["V", "Reveal this trade's result (when hidden)"],
  ["T", "The stop, when the trade has none"],
  ["Enter", "Save and go to the next trade"],
  ["Ctrl+Z", "Undo the last change"],
  ["Esc", "Back to the rules"],
  ["?", "Show or hide these keys"],
];

/** A field the user types in: keys there are text, never shortcuts. */
export function isTypingTarget(target: EventTarget | null): boolean {
  const el = target as HTMLElement | null;
  if (!el) return false;
  return el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.tagName === "SELECT" || el.isContentEditable;
}
