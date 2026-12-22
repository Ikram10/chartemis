import type { ImportedStopCheck, NoRWinners } from "@/lib/trades/moved-stop-rows";

/** What the browser sees of an import: plain data, no file rows beyond what the preview lists. */

export interface PreviewTrade {
  readonly positionId: string;
  readonly symbol: string;
  readonly direction: "long" | "short";
  /** Wall time in the user's zone, "YYYY-MM-DDTHH:MM:SS". */
  readonly openWall: string;
  readonly entry: number;
  readonly lots: number;
  readonly closes: number;
  readonly net: number;
  /** given = the file's stop; needs-initial = the stop was moved, type the initial one; none = no stop. */
  readonly stop: { readonly kind: "given"; readonly stop: number } | { readonly kind: "needs-initial"; readonly fileStops: readonly number[] } | { readonly kind: "none" };
  /** For a position already in the journal: how many of its closes this file adds. */
  readonly newCloses?: number;
  /** Its stop was set by hand in Chartemis, or graded on, and is kept. */
  readonly keptStop?: boolean;
  /** For a position already in the journal: the stop it has now (kept unless another is typed). */
  readonly currentStop?: number | null;
  /** The file's stop looks moved (premium plan D4): why, and what a typed one would change. A question, never a block. */
  readonly moved?: ImportedStopCheck;
}

export interface PreviewProblem {
  readonly line: number;
  readonly positionId: string;
  readonly message: string;
}

export interface ImportPreviewView {
  readonly accountId: string;
  readonly currency: string;
  readonly fresh: readonly PreviewTrade[];
  readonly additions: readonly PreviewTrade[];
  readonly duplicates: number;
  readonly problems: readonly PreviewProblem[];
  readonly blocked: readonly string[];
  readonly netMismatches: number;
}

export type PreviewResult = { readonly ok: true; readonly preview: ImportPreviewView } | { readonly ok: false; readonly message: string };
export type ImportResult =
  | { readonly ok: true; readonly importId: string; readonly added: number; readonly closesAdded: number; readonly skipped: number; /** Winners saved with no R, and why; null with none. */ readonly noRWinners: NoRWinners | null }
  | { readonly ok: false; readonly message: string };
export type UndoResult = { readonly ok: true } | { readonly ok: false; readonly message: string };

/**
 * A file this large is not a trade history export (500 positions are about 50 KB). Kept under Next's
 * 1 MB server-action body limit, so the cap the page checks is the one the server accepts.
 */
export const MAX_FILE_CHARS = 900_000;
/** import_trades takes at most this many positions at once. */
export const MAX_POSITIONS = 500;
