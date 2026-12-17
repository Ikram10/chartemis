"use client";

import { CheckStops } from "@/components/trades/check-stops";
import type { MovedStopRow } from "@/lib/trades/moved-stop-rows";

const wait = () => new Promise<void>((r) => setTimeout(r, 150));

/** In memory: Keep and Correct succeed and nothing is saved. */
export function LabCheckStops({ rows }: { rows: readonly MovedStopRow[] }) {
  return (
    <CheckStops
      rows={rows}
      checked={500}
      unconfirmed={rows.length + 3}
      actions={{
        confirm: async () => (await wait(), { ok: true }),
        correct: async () => (await wait(), { ok: true, rev: 99 }),
      }}
    />
  );
}
