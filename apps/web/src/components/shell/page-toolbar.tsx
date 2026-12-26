import type { ReactNode } from "react";

/** The page's controls in one surface pill, as `PageHeader` draws them, for pages with a title of their own. */
export function PageToolbar({ children }: { children: ReactNode }) {
  return (
    <div role="group" aria-label="Page controls" data-tap-group className="header-toolbar max-w-full print:hidden">
      {children}
    </div>
  );
}
