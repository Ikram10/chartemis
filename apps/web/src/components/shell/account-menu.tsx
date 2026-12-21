"use client";

import { LogOut, Settings } from "lucide-react";
import Link from "next/link";
import { startTransition } from "react";
import {
  DropdownMenuCheckboxItem,
  DropdownMenuItem,
  DropdownMenuSeparator,
} from "@/components/ui/dropdown-menu";
import { useCanSignOut } from "@/components/notebook/use-saved-doc";
import { signOut } from "@/lib/auth/actions";
import { setColourBlindPnl, useColourBlindPnl } from "@/lib/pnl-palette";
import type { ShellVariant } from "./app-shell";
import { useIsLabRoute } from "./lab-route";

/** Shared account menu entries used by both TopBar and the Premium sidebar footer. */
export function AccountMenuItems({
  variant = "lab",
  onNavigate,
}: {
  readonly variant?: ShellVariant;
  readonly onNavigate?: () => void;
}) {
  const canSignOut = useCanSignOut();
  const colourBlind = useColourBlindPnl();
  const isLabRoute = useIsLabRoute();
  // Never allow `/lab/*` routes (including `/lab/app-shell/*` with variant="app") to trigger real auth or live settings.
  const isLiveApp = variant === "app" && !isLabRoute;
  return (
    <>
      <DropdownMenuItem
        render={<Link href={isLiveApp ? "/settings/accounts" : "/lab/settings/accounts"} onClick={onNavigate} />}
      >
        <Settings aria-hidden strokeWidth={1.5} /> Settings
      </DropdownMenuItem>
      <DropdownMenuCheckboxItem checked={colourBlind} onCheckedChange={(v) => setColourBlindPnl(!!v)}>
        Colour-blind gains and losses
      </DropdownMenuCheckboxItem>
      <DropdownMenuSeparator />
      <DropdownMenuItem onClick={isLiveApp ? () => { if (canSignOut()) startTransition(() => signOut()); } : undefined}>
        <LogOut aria-hidden strokeWidth={1.5} /> Sign out
      </DropdownMenuItem>
    </>
  );
}
