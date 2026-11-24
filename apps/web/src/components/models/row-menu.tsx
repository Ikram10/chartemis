"use client";

import { MoreVertical } from "lucide-react";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";

export function RowMenu({ name }: { name: string }) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger aria-label={`${name} actions`} className="inline-flex size-8 items-center justify-center rounded-md text-muted-foreground outline-none hover:bg-raised focus-visible:ring-2 focus-visible:ring-ring">
        <MoreVertical aria-hidden strokeWidth={1.5} className="size-4" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-44">
        <DropdownMenuItem disabled>Rename · Soon</DropdownMenuItem>
        <DropdownMenuItem disabled>Colour · Soon</DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
