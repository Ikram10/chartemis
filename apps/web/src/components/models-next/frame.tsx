import { Target } from "lucide-react";
import { PageTitle } from "@/components/shell/page-title";
import type { Route } from "next";
import Link from "@/components/ui/link";
import type { ReactNode } from "react";
import { LAB_NOW } from "@/components/dashboard/dashboard-page";
import { AppShell } from "@/components/shell/app-shell";

/**
 * The Models frame: the shell with Models active, and a plain header (no filters: nothing here is
 * filtered). "lab" pins the lab's clock; "app" is the signed-in shell.
 */
export function NextModelsFrame({
  variant = "lab",
  basePath,
  title,
  back,
  actions,
  children,
}: {
  variant?: "lab" | "app";
  basePath: string;
  title?: string;
  back?: boolean;
  actions?: ReactNode;
  children: ReactNode;
}) {
  return (
    <AppShell active="strategies" variant={variant} now={variant === "lab" ? LAB_NOW : undefined}>
      <div className="flex flex-col gap-6">
        {title ? (
          <header className="flex flex-wrap items-end justify-between gap-4">
            <div className="flex flex-col gap-1">
              {back ? (
                <Link href={basePath as Route} className="type-label text-muted-foreground underline-offset-4 hover:text-foreground hover:underline">
                  Models
                </Link>
              ) : null}
              <PageTitle title={title} icon={<Target />} />
            </div>
            {actions}
          </header>
        ) : null}
        {children}
      </div>
    </AppShell>
  );
}
