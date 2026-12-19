"use client";

import { createContext, useContext, useEffect, type ReactNode } from "react";
import type { Currency } from "@/lib/accounts/model";
import type { SelectionValue } from "@/lib/accounts/selection";

export interface ResolvedAccountMeta {
  readonly currency: Currency | "mixed" | null;
  readonly currencies: readonly Currency[];
}

interface HeaderAccountSlotState {
  /** True while AppShell has mounted an account selector or scope pill in TopBar (Premium ON). */
  readonly relocated: boolean;
  readonly setEmpty: (empty: boolean) => void;
  /** Screen-scoped fixture selection preserved across Premium switch toggles within the same AppShell mount. */
  readonly selection: SelectionValue | null;
  readonly setSelection: (next: SelectionValue) => void;
  /** Resolved currency metadata reported by the header AccountSelector so default ViewModeSwitch stays in sync. */
  readonly resolved: ResolvedAccountMeta | null;
  readonly setResolved: (next: ResolvedAccountMeta | null) => void;
}

const noop = () => {};

const HeaderAccountSlotContext = createContext<HeaderAccountSlotState>({
  relocated: false,
  setEmpty: noop,
  selection: null,
  setSelection: noop,
  resolved: null,
  setResolved: noop,
});

export function HeaderAccountSlotProvider({
  relocated,
  setEmpty,
  selection,
  setSelection,
  resolved,
  setResolved,
  children,
}: HeaderAccountSlotState & { readonly children: ReactNode }) {
  return (
    <HeaderAccountSlotContext.Provider value={{ relocated, setEmpty, selection, setSelection, resolved, setResolved }}>
      {children}
    </HeaderAccountSlotContext.Provider>
  );
}

export function useHeaderAccountSlot(): HeaderAccountSlotState {
  return useContext(HeaderAccountSlotContext);
}

export function useHeaderAccountRelocated(): boolean {
  return useContext(HeaderAccountSlotContext).relocated;
}

export function useScreenAccountSelection() {
  const { selection, setSelection, setResolved } = useContext(HeaderAccountSlotContext);
  return { selection, setSelection, setResolved };
}

/** A streamed live selection can resolve to no accounts. Release header space until it changes. */
export function EmptyHeaderAccount() {
  const { setEmpty } = useHeaderAccountSlot();
  useEffect(() => {
    setEmpty(true);
    return () => setEmpty(false);
  }, [setEmpty]);
  return null;
}
