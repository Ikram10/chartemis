import type { Route } from "next";
import Link from "@/components/ui/link";
import type { ReactNode } from "react";
import { AppShell } from "@/components/shell/app-shell";
import { PageTitle } from "@/components/shell/page-title";
import { PageToolbar } from "@/components/shell/page-toolbar";
import type { NavId } from "@/components/shell/sidebar";
import { EmptyState } from "@/components/states";
import { buttonVariants } from "@/components/ui/button";
import { PrivacyToggle, ViewModeSwitch } from "@/components/view-mode-switch";

/**
 * The frame of Today and Progress (4D-i): the app shell, the page title and either the full
 * view-mode switch or standalone privacy toggle (Decision C8). The content streams in behind it.
 */
export function JournalFrame({ active, title, icon, context, collapsed, privacyOnly = false, aside, children }: { active: NavId | null; title: string; icon?: ReactNode; context?: ReactNode; collapsed?: boolean; privacyOnly?: boolean; aside?: ReactNode; children: ReactNode }) {
  return (
    <AppShell active={active} variant="app" collapsed={collapsed}>
      <div className="flex flex-col gap-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <PageTitle title={title} icon={icon} context={context} />
          <div className="flex flex-wrap items-center gap-2">
            {aside}
            <PageToolbar>{privacyOnly ? <PrivacyToggle /> : <ViewModeSwitch />}</PageToolbar>
          </div>
        </div>
        {children}
      </div>
    </AppShell>
  );
}

/** Before your time zone is saved there is no "today": one next step. */
export function NeedsZone() {
  return (
    <EmptyState
      title="Set your time zone first"
      description="Your day, your plan's time and your Progress rules all follow your own clock."
      action={
        <Link href={"/settings/sessions" as Route} className={buttonVariants()}>
          Set time zone and sessions
        </Link>
      }
    />
  );
}
