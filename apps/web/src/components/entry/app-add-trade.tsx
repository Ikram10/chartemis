"use client";

import { useState } from "react";
import { saveTrade } from "@/lib/trades/actions";
import { AddTrade } from "./add-trade";
import { EMPTY_FORM, type EntryContext } from "./entry-context";

/**
 * Add trade in the app: the shared form on the user's own accounts, instruments, models and settings,
 * saved through `saveTrade`. The trade's id is made once per form, so a retry or a double click saves
 * it once (save_trade is idempotent on it).
 */
export function AppAddTrade({ context, accountId, session }: { context: EntryContext; accountId: string | null; session?: { id: string; modelId: string; startDate?: string } }) {
  const [id] = useState(() => crypto.randomUUID());
  return (
    <AddTrade
      initial={{ ...EMPTY_FORM, accountId, ...(session ? { backtestSessionId: session.id, model: session.modelId, pair: context.sessions?.find((s) => s.id === session.id)?.pair ?? null } : {}) }}
      context={context}
      startDate={session?.startDate}
      note={`Times in your time zone (${context.zoneLabel}).`}
      onSave={(form) => saveTrade(form, id)}
    />
  );
}
