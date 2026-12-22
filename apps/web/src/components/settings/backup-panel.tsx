"use client";

import { Download } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import type { BackupResult } from "@/lib/backup/browser";

const files = (n: number) => `${n} ${n === 1 ? "screenshot" : "screenshots"}`;
const size = (bytes: number) => (bytes < 1_000_000 ? `${Math.max(1, Math.round(bytes / 1000))} KB` : `${(bytes / 1_000_000).toFixed(1)} MB`);

/** Settings → Backup (readiness plan 2.1): the last backup, the one button, and how to keep the files. */
export function BackupPanel({ last, due, download }: { last: string; due: boolean; download?: (everything: boolean, onStep: (step: string) => void) => Promise<BackupResult> }) {
  const router = useRouter();
  const [everything, setEverything] = useState(false);
  const [step, setStep] = useState("");
  const [result, setResult] = useState<BackupResult | null>(null);
  const [saved, setSaved] = useState<"no" | "yes" | "not-noted">("no");
  const [busy, start] = useTransition();
  const [confirming, startConfirm] = useTransition();
  const run = () =>
    start(async () => {
      setResult(null);
      setSaved("no");
      // Loaded on the first click: the zip code isn't part of every Settings page.
      const make = download ?? (await import("@/lib/backup/browser")).downloadBackup;
      const done = await make(everything, setStep);
      setStep("");
      setResult(done);
    });
  const confirm = (made: Extract<BackupResult, { ok: true }>) =>
    startConfirm(async () => {
      setSaved((await made.confirm().catch(() => false)) ? "yes" : "not-noted");
      router.refresh();
    });
  return (
    <div className="flex flex-col gap-6">
      <section aria-labelledby="backup-title" className="card-surface flex flex-col gap-4 p-5">
        <div className="flex flex-col gap-1">
          <h2 id="backup-title" className="type-card-title">
            Your backup
          </h2>
          <p className={due ? "type-body text-warn" : "type-body text-muted-foreground"}>{last}</p>
        </div>
        <p className="type-body max-w-prose">One file with everything in your journal: accounts, trades, grades, notes, settings and screenshots.</p>
        <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
          <Button onClick={run} disabled={busy}>
            <Download aria-hidden strokeWidth={1.5} className="size-4" />
            {busy ? "Making your backup…" : "Download backup"}
          </Button>
          <label className="type-body flex min-h-11 items-center gap-2">
            <input type="checkbox" checked={everything} disabled={busy} onChange={(e) => setEverything(e.target.checked)} className="size-4 accent-primary" />
            Include every screenshot again
          </label>
        </div>
        <p role="status" aria-label="Progress" className="type-label text-muted-foreground empty:hidden">
          {busy ? step : result?.ok ? doneLine(result) : ""}
        </p>
        {result?.ok && !busy ? (
          saved === "no" ? (
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-md bg-raised px-3.5 py-2.5">
              <p className="type-body">Check the file is in your downloads.</p>
              <Button variant="outline" onClick={() => confirm(result)} disabled={confirming}>
                {confirming ? "Noting…" : "It's saved"}
              </Button>
            </div>
          ) : (
            <p role="status" className="type-body">
              {saved === "yes" ? "Noted. Keep the file somewhere safe." : "Keep the file somewhere safe. The reminder couldn't be updated, so it may still ask for a backup."}
            </p>
          )
        ) : null}
        {result && !result.ok ? (
          <p role="alert" className="type-body text-warn">
            {result.message}
          </p>
        ) : null}
      </section>
      <section aria-labelledby="backup-keep" className="card-surface flex flex-col gap-3 p-5">
        <h2 id="backup-keep" className="type-card-title">
          Keeping your backups
        </h2>
        <ul className="type-body flex max-w-prose list-disc flex-col gap-2 pl-5 marker:text-muted-foreground">
          <li>Keep every file. Each one has all your trades and notes, but only the screenshots added since the last backup you marked as saved in this browser.</li>
          <li>If you lose an earlier file, tick “Include every screenshot again”.</li>
          <li>Store them on your computer or a private drive. Anyone who opens one can read your journal.</li>
        </ul>
      </section>
    </div>
  );
}

function doneLine(r: Extract<BackupResult, { ok: true }>): string {
  return [
    `Backup downloaded, ${size(r.bytes)}, with ${files(r.added)}.`,
    r.earlier ? `Your earlier backups hold ${r.earlier} more.` : "",
    r.missing ? `${files(r.missing)} couldn't be found in storage, so ${r.missing === 1 ? "it isn't" : "they aren't"} in the file.` : "",
  ]
    .filter(Boolean)
    .join(" ");
}
