"use client";

import { ChevronLeft } from "lucide-react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { PROGRESS_RULES, STAGES } from "@/lab/progress-data";

const FORMAT: Record<string, string> = { "journal-by": "Time", "playbook-match": "% of trades", "stop-loss-match": "% of trades", "max-loss-trade": "Planned risk", "max-loss-day": "% of balance" };

/** The rules editor, look only: group, format, condition and on/off per rule. Saving arrives with the journal (Phase 4). */
export function ProgressRulesEditor() {
  return (
    <section aria-labelledby="progress-edit" className="card-surface flex flex-col gap-4 p-5">
      <Link href="/lab/progress" className="type-body inline-flex items-center gap-1 self-start rounded-sm text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring">
        <ChevronLeft aria-hidden strokeWidth={1.5} className="size-4" />
        Progress Tracker
      </Link>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="progress-edit" className="type-card-title">
          Edit rules
        </h2>
        <span className="flex items-center gap-3">
          <span className="type-label text-muted-foreground">Saving coming soon</span>
          <Button disabled>Save rules</Button>
        </span>
      </div>
      <Table>
        <caption className="sr-only">Progress Tracker rules</caption>
        <TableHeader>
          <TableRow>
            <TableHead>Rule</TableHead>
            <TableHead>Group</TableHead>
            <TableHead>Format</TableHead>
            <TableHead>Condition</TableHead>
            <TableHead className="text-right">On</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {PROGRESS_RULES.map((r) => (
            <TableRow key={r.id}>
              <TableCell className="font-medium">{r.title}</TableCell>
              <TableCell>{STAGES.find((s) => s.id === r.stage)!.label}</TableCell>
              <TableCell>{FORMAT[r.id]}</TableCell>
              <TableCell>{r.condition}</TableCell>
              <TableCell className="text-right">
                <Switch defaultChecked={r.enabled} aria-label={`${r.title} on`} />
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
      <p className="type-label text-muted-foreground">Reflect has no rule yet. Limits come from the trading docs; a rule you add here will not change them.</p>
    </section>
  );
}
