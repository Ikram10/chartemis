"use client";

import { createContext } from "react";

/** Tells the trade page a trade was removed (true) or restored (false) on it, so the header and body follow (audit P0-1). */
export const TradeRemovedContext = createContext<((removed: boolean) => void) | null>(null);
