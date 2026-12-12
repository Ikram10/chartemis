/**
 * A trade's stored grade as the pages read it (4C-ii), and the pure checks on it. The server read
 * is `reviews.ts`; this file has no database access, so it is tested on its own.
 */
import type { GradeSnapshot, Verdict } from "@chartemis/core";

export interface StoredTag {
  readonly id: string;
  readonly value: string;
  readonly category: string;
  readonly description: string | null;
}

export interface StoredReview {
  /** Null for a discretionary trade graded with no model. */
  readonly snapshot: GradeSnapshot | null;
  /** A saved grade always has a verdict ("open" is the panel's state before one). */
  readonly verdict: SavedVerdict;
  readonly aPlus: boolean;
  readonly score: { readonly basis: string; readonly passed: number; readonly total: number } | null;
  readonly discretionary: boolean;
  readonly modelId: string | null;
  readonly emotion: string | null;
  /** The trader's own 1–5 execution rating (0036), or none. Never part of the verdict. */
  readonly executionStars: number | null;
  readonly gradedAt: string;
  readonly tags: readonly StoredTag[];
  /** Reasons by rule id (a missed hard rule's reason, and any other the grader wrote). */
  readonly reasons: Readonly<Record<string, string>>;
  /** The trade as it was graded (Q134). */
  readonly gradedAs: { readonly r: number | null; readonly net: number | null; readonly lots: number | null; readonly closedAt: string | null };
}

export type SavedVerdict = Exclude<Verdict, "open">;
const VERDICTS: readonly SavedVerdict[] = ["ok", "rule-break", "discretionary"];
export const isVerdict = (v: string): v is SavedVerdict => (VERDICTS as readonly string[]).includes(v);

/** A stored snapshot, read back; null when it isn't schema 1 (never trusted blindly). */
export function snapshotFrom(json: unknown): GradeSnapshot | null {
  if (!json || typeof json !== "object") return null;
  const s = json as { schema?: unknown; groups?: unknown; score?: unknown };
  return s.schema === 1 && Array.isArray(s.groups) && s.score && typeof s.score === "object" ? (json as GradeSnapshot) : null;
}

const near = (a: number | null, b: number | null, eps: number) => (a === null || b === null ? a === b : Math.abs(a - b) <= eps);

/**
 * Q134: the trade changed since it was graded (new closes joined, or an edit). R to 1e-6, money to
 * the cent, lots to 1e-9, the close to the second.
 */
export function changedSince(review: Pick<StoredReview, "gradedAs">, trade: { r: number | null; net: number | null; lots: number | null; closedAt: string | null }): boolean {
  const g = review.gradedAs;
  const sameClose = g.closedAt === null || trade.closedAt === null ? g.closedAt === trade.closedAt : Math.abs(Date.parse(g.closedAt) - Date.parse(trade.closedAt)) < 1000;
  return !(near(g.r, trade.r, 1e-6) && near(g.net, trade.net, 0.005) && near(g.lots, trade.lots, 1e-9) && sameClose);
}
