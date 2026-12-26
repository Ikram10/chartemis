"use client";

import { LogOut, Settings } from "lucide-react";
import Link from "@/components/ui/link";
import { startTransition } from "react";
import {
  DropdownMenuCheckboxItem,
  DropdownMenuItem,
  DropdownMenuSeparator,
} from "@/components/ui/dropdown-menu";
import { notifyNotebookSignOut, useCanSignOut } from "@/components/notebook/use-saved-doc";
import { signOut } from "@/lib/auth/actions";
import { setColourBlindPnl, useColourBlindPnl } from "@/lib/pnl-palette";
import type { ShellVariant } from "./app-shell";
import { useIsLabRoute } from "./lab-route";

/** The account menu's entries, in the top bar. It is the only one: the sidebar's Profile repeated it (design plan step 4). */
export function AccountMenuItems({
  variant = "lab",
}: {
  readonly variant?: ShellVariant;
}) {
  const canSignOut = useCanSignOut();
  const requestSignOut = () => {
    if (!canSignOut()) return;
    notifyNotebookSignOut();
    startTransition(async () => {
      try {
        await signOut();
      } finally {
        // A check made before the server cleared the cookie is no longer valid.
        notifyNotebookSignOut();
      }
    });
  };
  const colourBlind = useColourBlindPnl();
  const isLabRoute = useIsLabRoute();
  // Never allow `/lab/*` routes (including `/lab/app-shell/*` with variant="app") to trigger real auth or live settings.
  const isLiveApp = variant === "app" && !isLabRoute;
  return (
    <>
      <DropdownMenuItem
        render={<Link href={isLiveApp ? "/settings/accounts" : "/lab/settings/accounts"} />}
      >
        <Settings aria-hidden strokeWidth={1.5} /> Settings
      </DropdownMenuItem>
      <DropdownMenuCheckboxItem checked={colourBlind} onCheckedChange={(v) => setColourBlindPnl(!!v)}>
        Colour-blind gains and losses
      </DropdownMenuCheckboxItem>
      <DropdownMenuSeparator />
      <DropdownMenuItem onClick={isLiveApp ? requestSignOut : undefined}>
        <LogOut aria-hidden strokeWidth={1.5} /> Sign out
      </DropdownMenuItem>
    </>
  );
}
