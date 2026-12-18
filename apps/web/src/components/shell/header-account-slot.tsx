"use client";

import { createContext, useContext, type ReactNode } from "react";
import type { SelectionValue } from "@/lib/accounts/selection";

interface HeaderAccountSlotState {
  /** True while AppShell has mounted the account selector in TopBar (Premium ON + headerAccount provided). */
  readonly relocated: boolean;
  /** Screen-scoped fixture selection preserved across Premium switch toggles within the same AppShell mount. */
  readonly selection: SelectionValue | null;
  readonly setSelection: (next: SelectionValue) => void;
}

const noop = () => {};

const HeaderAccountSlotContext = createContext<HeaderAccountSlotState>({
  relocated: false,
  selection: null,
  setSelection: noop,
});

export function HeaderAccountSlotProvider({
  relocated,
  selection,
  setSelection,
  children,
}: HeaderAccountSlotState & { readonly children: ReactNode }) {
  return (
    <HeaderAccountSlotContext.Provider value={{ relocated, selection, setSelection }}>
      {children}
    </HeaderAccountSlotContext.Provider>
  );
}

export function useHeaderAccountRelocated(): boolean {
  return useContext(HeaderAccountSlotContext).relocated;
}

export function useScreenAccountSelection() {
  const { selection, setSelection } = useContext(HeaderAccountSlotContext);
  return { selection, setSelection };
}
