/**
 * The economic calendar (Phase 4D-ii): release times from the official agency schedules
 * (docs/research/price-and-calendar-sources.md, decided 26 Nov 2026). A daily job reads each
 * source, these parsers turn its file into events, and `economic_events` stores them for everyone.
 *
 * Event titles are written so the news catalogue's patterns find them (e.g. BLS "Employment
 * Situation" is stored as "Non-farm payrolls (Employment Situation)"), because a user's news rules
 * match line-item names, never the calendar's impact label (risk_management.md §4).
 */

export type CalendarSourceId = "bls" | "bea" | "census" | "fed" | "boc" | "ecb" | "statcan";

/** One release from one source, at a known instant. */
export interface SourceEvent {
  readonly source: CalendarSourceId;
  /** Stable within the source (the file's UID, or the title and date when it has none). */
  readonly sourceId: string;
  /** The name the news rules read, e.g. "CPI (Consumer Price Index), November 2026". */
  readonly title: string;
  /** ISO currency the release moves: USD, CAD or EUR. */
  readonly currency: string;
  readonly at: Date;
  /**
   * "published": the source gives the time. "usual": the source gives only the date, and the time is
   * the institution's stated standing time (ECB 14:15 Frankfurt; StatCan 08:30 Eastern).
   */
  readonly timeBasis: "published" | "usual";
}

/** An item the parser read but left out, with the reason (logged by the job, never stored). */
export interface SkippedItem {
  readonly reason: string;
  readonly text: string;
}

export interface ParseResult {
  readonly events: readonly SourceEvent[];
  readonly skipped: readonly SkippedItem[];
}
