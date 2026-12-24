"use client";

import { CircleAlert, Undo2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { undoImport } from "@/lib/imports/actions";
import type { ImportRow } from "@/lib/imports/data";

/**
 * Import history (Settings): every import, newest first. Only the newest one not undone can be undone,
 * so later imports never lose what they built on; Undo asks first.
 */
export function ImportHistoryList({ rows, timeZone }: { rows: readonly ImportRow[]; timeZone: string }) {
  const when = new Intl.DateTimeFormat("en-GB", { timeZone, day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
  if (!rows.length) return <p className="type-body text-muted-foreground">No imports yet. Import a cTrader history export from Trades.</p>;
  return (
    <Table scrollLabel="Import history table">
      <caption className="sr-only">Import history, newest first</caption>
      <TableHeader>
        <TableRow>
          <TableHead>File</TableHead>
          <TableHead>Account</TableHead>
          <TableHead>Imported</TableHead>
          <TableHead className="text-right">New trades</TableHead>
          <TableHead className="text-right">Closes added</TableHead>
          <TableHead className="text-right">Skipped</TableHead>
          <TableHead>Status</TableHead>
          <TableHead>
            <span className="sr-only">Undo</span>
          </TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {rows.map((r) => (
          <TableRow key={r.id}>
            <TableCell className="font-medium">{r.fileName}</TableCell>
            <TableCell>{r.accountName}</TableCell>
            <TableCell className="tabular-nums">{when.format(new Date(r.createdAt))}</TableCell>
            <TableCell className="text-right tabular-nums">{r.added}</TableCell>
            <TableCell className="text-right tabular-nums">{r.closesAdded}</TableCell>
            <TableCell className="text-right tabular-nums">{r.skipped}</TableCell>
            <TableCell>
              <span className="type-label rounded-sm bg-raised px-2 py-0.5 text-muted-foreground">{r.undone ? "Undone" : r.blocked ? `${r.blocked} left out` : "Imported"}</span>
            </TableCell>
            <TableCell className="text-right">{r.undoable ? <UndoButton row={r} /> : null}</TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}

function UndoButton({ row }: { row: ImportRow }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const undo = async () => {
    setBusy(true);
    setError(null);
    try {
      const result = await undoImport(row.id);
      if (result.ok) router.refresh();
      else setError(result.message);
    } catch {
      setError("That didn't work. Check your connection and try again.");
    } finally {
      setBusy(false);
    }
  };
  return (
    <Dialog onOpenChange={(open) => open && setError(null)}>
      <DialogTrigger render={<Button variant="outline" size="sm" aria-label={`Undo ${row.fileName}`} />}>
        <Undo2 aria-hidden strokeWidth={1.5} />
        Undo
      </DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Undo this import?</DialogTitle>
          <DialogDescription>
            The {row.added} {row.added === 1 ? "trade" : "trades"} it added are removed, and trades it added closes to go back to how they were. This can&rsquo;t be undone, but you can import the file again.
          </DialogDescription>
        </DialogHeader>
        {error ? (
          <p role="alert" className="type-label inline-flex items-center gap-1 text-warn">
            <CircleAlert aria-hidden strokeWidth={2} className="size-3.5" /> {error}
          </p>
        ) : null}
        <DialogFooter>
          <DialogClose render={<Button variant="secondary" />}>Keep it</DialogClose>
          <Button variant="outline" onClick={undo} disabled={busy}>
            <Undo2 aria-hidden strokeWidth={1.5} /> {busy ? "Undoing…" : "Undo import"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
