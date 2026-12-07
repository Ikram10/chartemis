import type { ExitReason } from "@chartemis/core";

/** How a trade's last exit happened, in the row's and the trade page's words (V1.2 P1, 0032). */
export const EXIT_REASON_WORDS: Record<ExitReason, string> = { target: "at target", stop: "at stop", entry: "at entry", manual: "typed" };
