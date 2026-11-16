/**
 * Email comparison for the allowlist.
 *
 * Google reports some accounts as name@googlemail.com and others as name@gmail.com; both are
 * the same mailbox. Emails are compared in lower case with surrounding spaces removed.
 * The same rule lives in SQL (`public.normalise_email`, migrations 0002 and 0003) and must
 * stay in step with it: same trimmed characters, and googlemail.com is rewritten only for an
 * address with exactly one "@" and a non-empty name.
 */

/** Space, tab, line breaks, form feed, vertical tab, non-breaking space: the set SQL trims. */
const EDGE_WHITESPACE = /^[ \t\n\r\f\v\u00a0]+|[ \t\n\r\f\v\u00a0]+$/g;

export function normaliseEmail(email: string): string {
  const cleaned = email.replace(EDGE_WHITESPACE, "").toLowerCase();
  const match = /^([^@]+)@googlemail\.com$/.exec(cleaned);
  return match ? `${match[1]}@gmail.com` : cleaned;
}

/** True when both addresses are the same mailbox. Missing or empty addresses never match. */
export function sameMailbox(a: string | null | undefined, b: string | null | undefined): boolean {
  if (!a || !b) return false;
  const left = normaliseEmail(a);
  return left.length > 0 && left === normaliseEmail(b);
}
