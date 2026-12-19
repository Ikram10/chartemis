import "server-only";
import { unstable_rethrow } from "next/navigation";
import { loadSelection } from "@/lib/accounts/data";
import { assertAllowedUser } from "@/lib/auth/user";
import { countToGradeOnce } from "./count";

/** Share the Dashboard count, independent of the queue's display limit. */
export async function loadPendingGradeCount() {
  try {
    await assertAllowedUser();
    const data = await loadSelection();
    return await countToGradeOnce(data.selection.accounts.map((a) => a.id));
  } catch (error) {
    unstable_rethrow(error);
    return null;
  }
}
