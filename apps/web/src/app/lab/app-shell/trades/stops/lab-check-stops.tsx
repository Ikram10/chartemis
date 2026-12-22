"use client";

import { useState } from "react";
import { CheckStops } from "@/components/trades/check-stops";
import type { MissingStopRow, MovedStopRow } from "@/lib/trades/moved-stop-rows";

const wait = () => new Promise<void>((r) => setTimeout(r, 150));

/**
 * In memory: Confirm and Correct succeed and nothing is saved. As the live page's refresh does, a
 * saved row then leaves the list the page is given (a confirmed or corrected stop is no longer
 * unconfirmed), so the page must keep its result in place. 3 unconfirmed stops in the checked window
 * don't look moved, and 2 older ones weren't checked.
 */
export function LabCheckStops({ rows: initial, missing: initialMissing }: { rows: readonly MovedStopRow[]; missing: readonly MissingStopRow[] }) {
  const [rows, setRows] = useState(initial);
  const [missing, setMissing] = useState(initialMissing);
  // After the save returns, as the live page's router.refresh() does.
  const drop = (id: string) => void setTimeout(() => {
    setRows((r) => r.filter((x) => x.id !== id));
    setMissing((r) => r.filter((x) => x.id !== id));
  }, 50);
  return (
    <CheckStops
      rows={rows}
      checked={500}
      unconfirmed={rows.length + 5}
      unconfirmedChecked={rows.length + 3}
      missing={missing}
      actions={{
        confirm: async (id) => (await wait(), drop(id), { ok: true }),
        correct: async (id) => (await wait(), drop(id), { ok: true, rev: 99 }),
      }}
    />
  );
}
