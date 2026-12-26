"use client";

import { useSyncExternalStore, type ReactNode } from "react";
import { createPortal } from "react-dom";

/** Where `PageHeader` keeps room for a tool that belongs to what the page has loaded. */
export const PAGE_TOOL_ID = "page-tool";

const noChange = () => () => {};

/** Draws its child in the page header's toolbar, beside Export PDF: for a tool that needs figures the header doesn't have. */
export function PageTool({ children }: { children: ReactNode }) {
  const host = useSyncExternalStore(noChange, () => document.getElementById(PAGE_TOOL_ID), () => null);
  return host ? createPortal(children, host) : null;
}
