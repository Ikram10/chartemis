"use client";

import type { ComponentProps } from "react";
import { SessionForm } from "@/components/backtest/session-form";
import { LAB_BACKTEST, LAB_BT_BASE } from "@/lab/app-shell-backtest";

type Props = ComponentProps<typeof SessionForm>;

/** The session form in the lab: it pretends to save and opens the sample session. */
export function LabSessionForm({ initial, accounts, models, yourRiskPct, instruments, autoAccount, locked = false }: Pick<Props, "initial" | "accounts" | "models" | "yourRiskPct" | "instruments" | "autoAccount"> & { locked?: boolean }) {
  return (
    <SessionForm
      mode={locked ? "edit" : "new"}
      id="00000000-0000-4000-b000-000000000099"
      rev={0}
      initial={initial}
      accounts={accounts}
      models={models}
      locked={locked}
      yourRiskPct={yourRiskPct}
      instruments={instruments}
      yourZone={LAB_BACKTEST.timeZone}
      cancelHref={LAB_BT_BASE}
      // Nothing is saved: the lab opens its sample session.
      save={async () => ({ ok: true, id: "mar", rev: 1 })}
      doneBase={LAB_BT_BASE}
      autoAccount={autoAccount}
    />
  );
}
