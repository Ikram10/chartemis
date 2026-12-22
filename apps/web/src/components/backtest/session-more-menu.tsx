"use client";

import { Ellipsis } from "lucide-react";
import type { Route } from "next";
import Link from "@/components/ui/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Button, buttonVariants } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import type { SessionResult } from "@/lib/backtest/actions";

/** The session's less used and destructive actions behind ⋯ (P2-1): full Add trade form and Archive. */
export function SessionMoreMenu({
  addTrade,
  archive,
}: {
  addTrade: string;
  archive?: { readonly id: string; readonly rev: number; readonly act: (id: unknown, archived: unknown, rev: unknown) => Promise<SessionResult> };
}) {
  const router = useRouter();
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const doArchive = () => {
    if (!archive) return;
    setError(null);
    start(async () => {
      const res = await archive.act(archive.id, true, archive.rev);
      if (res.ok) {
        setConfirmOpen(false);
        router.refresh();
      } else {
        setError(res.message);
      }
    });
  };

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger aria-label="More session actions" className={buttonVariants({ size: "icon-sm", variant: "ghost" })}>
          <Ellipsis aria-hidden strokeWidth={1.5} />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-48">
          <DropdownMenuItem render={<Link href={addTrade as Route} />}>Add trade (full form)</DropdownMenuItem>
          {archive ? (
            <>
              <DropdownMenuSeparator />
              <DropdownMenuItem onClick={() => { setError(null); setConfirmOpen(true); }}>Archive session</DropdownMenuItem>
            </>
          ) : null}
        </DropdownMenuContent>
      </DropdownMenu>
      {archive ? (
        <Dialog open={confirmOpen} onOpenChange={setConfirmOpen}>
          <DialogContent className="sm:max-w-md">
            <DialogHeader>
              <DialogTitle>Archive this session?</DialogTitle>
              <DialogDescription>It takes no new trades until restored. Existing trades stay and can still be graded.</DialogDescription>
            </DialogHeader>
            {error ? <p role="alert" className="type-label text-warn">{error}</p> : null}
            <DialogFooter>
              <DialogClose render={<Button variant="secondary" disabled={pending} />}>Keep it</DialogClose>
              <Button variant="outline" onClick={doArchive} disabled={pending}>
                {pending ? "Archiving…" : "Archive"}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      ) : null}
    </>
  );
}
