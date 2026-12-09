"use client";

import { updateTrade } from "@/lib/trades/actions";
import { AddTrade } from "./add-trade";
import type { EntryContext, TradeForm } from "./entry-context";

/**
 * Edit a live trade you typed (roadmap P0-1): Add trade's form, filled from the stored trade and saved
 * on the rev it opened on. The account stays; a graded trade keeps its model until it is graded again (Q135).
 */
export function AppEditTrade({ id, rev, initial, context, graded }: { id: string; rev: number; initial: TradeForm; context: EntryContext; graded: boolean }) {
  return (
    <AddTrade
      initial={initial}
      context={context}
      note={`Times in your time zone (${context.zoneLabel}).`}
      edit={{ modelLocked: graded ? "Graded trades keep their model: grade it again to change it." : null }}
      onSave={(form) => updateTrade(form, id, rev)}
    />
  );
}
