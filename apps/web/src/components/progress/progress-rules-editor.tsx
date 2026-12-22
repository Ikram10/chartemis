"use client";

import { ChevronLeft } from "lucide-react";
import type { Route } from "next";
import Link from "@/components/ui/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { STAGES, type ProgressRuleRow, type RuleId } from "@/lib/progress/view";

const FORMAT: Record<RuleId, string> = { "journal-by": "Time", "playbook-match": "% of trades", "stop-loss-match": "% of trades", "max-loss-trade": "Planned risk", "max-loss-day": "% of balance", "day-closed": "Closed" };

export type SaveProgressRule = (id: RuleId, enabled: boolean, limit: string | null, rev: number) => Promise<{ ok: true; rev: number } | { ok: false; message: string }>;

/**
 * The Progress Tracker's rules (4D-i): each rule on or off, and Journal by's time. Each change saves
 * at once (one rule, one rev); a refusal shows beside the table and the change is undone. The lab
 * passes no save: the change stays on the page.
 */
export function ProgressRulesEditor({ rules, backHref, save }: { rules: readonly ProgressRuleRow[]; backHref: string; save?: SaveProgressRule }) {
  const [rows, setRows] = useState(rules);
  const [status, setStatus] = useState<string>(save ? "Changes save as you make them." : "The lab keeps changes on this page only.");
  const [busy, setBusy] = useState(false);
  const [refused, setRefused] = useState(false);
  const router = useRouter();

  const change = async (id: RuleId, next: { enabled?: boolean; limit?: string }) => {
    // One change at a time; the control keeps its focus (no disabled state while saving).
    if (busy) return;
    const before = rows;
    const row = rows.find((r) => r.id === id)!;
    const updated: ProgressRuleRow = { ...row, ...(next.enabled === undefined ? {} : { enabled: next.enabled }), ...(next.limit === undefined ? {} : { limit: next.limit }) };
    setRows(rows.map((r) => (r.id === id ? updated : r)));
    if (!save) return;
    setBusy(true);
    setStatus("Saving…");
    const res = await save(id, updated.enabled, id === "journal-by" ? (updated.limit ?? null) : null, row.rev ?? 1);
    setBusy(false);
    if (res.ok) {
      setRows((now) => now.map((r) => (r.id === id ? { ...r, rev: res.rev, ...(id === "journal-by" && updated.limit ? { title: `Journal by ${updated.limit}` } : {}) } : r)));
      setStatus(`${id === "journal-by" && updated.limit ? `Journal by ${updated.limit}` : row.title} saved.`);
      setRefused(false);
      router.refresh();
    } else {
      setRows(before);
      setStatus(res.message);
      setRefused(true);
    }
  };

  return (
    <section aria-labelledby="progress-edit" className="card-surface flex flex-col gap-4 p-5">
      <Link href={backHref as Route} className="type-body inline-flex items-center gap-1 self-start rounded-sm text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring">
        <ChevronLeft aria-hidden strokeWidth={1.5} className="size-4" />
        Progress Tracker
      </Link>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="progress-edit" className="type-card-title">
          Edit rules
        </h2>
        <p role="status" aria-live="polite" className={refused ? "type-label text-warn" : "type-label text-muted-foreground"}>
          {status}
        </p>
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
          {rows.map((r) => (
            <TableRow key={r.id}>
              <TableCell className="font-medium">{r.title}</TableCell>
              <TableCell>{STAGES.find((s) => s.id === r.stage)!.label}</TableCell>
              <TableCell>{FORMAT[r.id]}</TableCell>
              <TableCell>
                {r.id === "journal-by" ? (
                  <label className="flex items-center gap-2">
                    <span>Plan saved by</span>
                    <Input
                      // Remounts on each saved or reverted value, so a refused time never stays on screen.
                      key={`${r.rev ?? 0}-${r.limit}`}
                      type="time"
                      className="h-8 w-28"
                      defaultValue={r.limit ?? "07:00"}
                      aria-label="Journal by: the time"
                      onBlur={(e) => {
                        const v = e.currentTarget.value;
                        if (/^\d{2}:\d{2}$/.test(v) && v !== r.limit) void change(r.id, { limit: v });
                      }}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") e.currentTarget.blur();
                      }}
                    />
                    <span className="text-muted-foreground">, or late but before the first entry</span>
                  </label>
                ) : (
                  r.condition
                )}
              </TableCell>
              <TableCell className="text-right">
                {/* Max loss per day needs your daily stop (Settings → Risk) to be scored. */}
                <Switch
                  checked={r.enabled}
                  disabled={r.id === "max-loss-day" && r.condition.startsWith("Off")}
                  onCheckedChange={(on) => void change(r.id, { enabled: on })}
                  aria-label={`${r.title} on`}
                />
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
      <p className="type-label text-muted-foreground">
        Max loss per day uses your daily stop (Settings → Risk). Changes re-score the last 13 weeks; saved trade grades stay locked.
      </p>
    </section>
  );
}
