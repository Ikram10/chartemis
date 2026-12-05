"use client";

import { Ellipsis } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";

/** The session's less used actions behind ⋯ (V1.1 P1-9): the full Add trade form and Edit session. */
export function SessionMoreMenu({ addTrade, edit }: { addTrade: string; edit: string }) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger aria-label="More session actions" className={buttonVariants({ size: "icon-sm", variant: "ghost" })}>
        <Ellipsis aria-hidden strokeWidth={1.5} />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-48">
        <DropdownMenuItem render={<Link href={addTrade as Route} />}>Add trade (full form)</DropdownMenuItem>
        <DropdownMenuItem render={<Link href={edit as Route} />}>Edit session</DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
