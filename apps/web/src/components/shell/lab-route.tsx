"use client";

import { createContext, useContext, type ReactNode } from "react";

const LabRouteContext = createContext(false);

/** Marks the `/lab/*` tree so fixture-only screens never invoke real auth actions or live settings links. */
export function LabRouteProvider({ children }: { readonly children: ReactNode }) {
  return <LabRouteContext.Provider value={true}>{children}</LabRouteContext.Provider>;
}

export function useIsLabRoute(): boolean {
  return useContext(LabRouteContext);
}
