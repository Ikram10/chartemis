"use server";

import { unstable_rethrow } from "next/navigation";
import { requireUser } from "@/lib/auth/user";
import { isUuid } from "@/lib/backtest/input";
import { loadGradingData, type LiveGradingData } from "@/lib/grading/data";
import { createClient } from "@/lib/supabase/server";

export type SessionGradingResult = { readonly ok: true; readonly data: LiveGradingData } | { readonly ok: false; readonly message: string };

/**
 * One of a session's trades, read for the grading drawer (V1.2 P1): what `/backtest/[session]/grade/[id]`
 * reads, checked the same way. The trade must be in this session; the model is the session's
 * (guardrail 6) and the risk is checked on the balance it was sized on (Q183), as on that page.
 */
export async function loadSessionGrading(session: unknown, id: unknown): Promise<SessionGradingResult> {
  if (typeof session !== "string" || typeof id !== "string" || !isUuid(session) || !isUuid(id)) return { ok: false, message: "That trade can't be graded here." };
  await requireUser("/backtest");
  try {
    const supabase = await createClient();
    const [data, owner] = await Promise.all([loadGradingData(id), supabase.from("trades").select("backtest_session_id").eq("id", id).maybeSingle()]);
    if (owner.error) return { ok: false, message: "The trade couldn't be read just now. Close and try again." };
    if (!owner.data || owner.data.backtest_session_id !== session) return { ok: false, message: "This trade isn't in this session." };
    if (!data.trades[id]) {
      return { ok: false, message: data.needPipValue ? "It waits for a pip value in its account's currency (Settings → Instruments)." : "It may be archived or no longer in this session." };
    }
    return { ok: true, data };
  } catch (error) {
    unstable_rethrow(error);
    return { ok: false, message: "The trade couldn't be read just now. Close and try again." };
  }
}
