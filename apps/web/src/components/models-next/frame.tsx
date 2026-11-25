import type { Route } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { LAB_NOW } from "@/components/dashboard/dashboard-page";
import { AppShell } from "@/components/shell/app-shell";
import { NEXT_MODELS_PATH } from "./shared";

/** The 3R-i-b Models frame: the app shell with Models active, and a plain header (no filters: nothing here is filtered). */
export function NextModelsFrame({ title, back, actions, children }: { title?: string; back?: boolean; actions?: ReactNode; children: ReactNode }) {
  return (
    <AppShell active="strategies" now={LAB_NOW}>
      <div className="flex flex-col gap-6">
        {title ? (
          <header className="flex flex-wrap items-end justify-between gap-4">
            <div className="flex flex-col gap-1">
              {back ? (
                <Link href={NEXT_MODELS_PATH as Route} className="type-label text-muted-foreground underline-offset-4 hover:text-foreground hover:underline">
                  Models
                </Link>
              ) : (
                <p className="type-label text-muted-foreground">Tracking</p>
              )}
              <h1 className="type-page-title">{title}</h1>
            </div>
            {actions}
          </header>
        ) : null}
        {children}
      </div>
    </AppShell>
  );
}
