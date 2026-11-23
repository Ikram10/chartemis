import { sameMailbox } from "./email";

/**
 * Decides whether a signed-in email is on the allowlist, given the rows the database returned.
 * RLS already limits those rows to the user's own mailbox; this second check means the app
 * never relies on the policy alone.
 */
export function isOnAllowlist(
  email: string | null | undefined,
  rows: readonly { email: string }[] | null | undefined,
): boolean {
  return (rows ?? []).some((row) => sameMailbox(row.email, email));
}
