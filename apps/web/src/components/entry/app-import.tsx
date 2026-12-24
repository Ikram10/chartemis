"use client";

import { validateStop } from "@chartemis/core";
import { Check, CircleAlert, FileUp, Undo2 } from "lucide-react";
import type { Route } from "next";
import Link from "@/components/ui/link";
import { useId, useRef, useState } from "react";
import { NoStopFlag } from "@/components/flags";
import { NoRWinnersLine } from "@/components/trades/no-r-winners";
import { Button, buttonVariants } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import type { SessionOption } from "@/components/entry/entry-context";
import { importFile, previewImportFile, undoImport } from "@/lib/imports/actions";
import { MAX_FILE_CHARS, type ImportPreviewView, type PreviewTrade } from "@/lib/imports/shared";
import { StopPreviewText } from "@/components/trade/stop-source";
import { correctionPreview, movedStopReason, type NoRWinners } from "@/lib/trades/moved-stop-rows";
import { cn } from "@/lib/utils";
import { formatMoney, MASK, useViewMode } from "@/lib/view-mode";
import { formatR, pairLabel } from "@/lib/format";

const SYMBOL: Record<string, string> = { USD: "$", GBP: "£", EUR: "€" };
const STEPS = ["In cTrader, open History.", "Pick the date range, then Export → CSV.", "Choose that file here."] as const;

type Stage =
  | { readonly kind: "choose" }
  | { readonly kind: "preview"; readonly text: string; readonly fileName: string; readonly preview: ImportPreviewView }
  | { readonly kind: "done"; readonly importId: string; readonly added: number; readonly closesAdded: number; readonly skipped: number; readonly undone: boolean; readonly noStop: number; readonly noRWinners: NoRWinners | null };

/**
 * Import (design-direction §2.5; Phase 4B-ii): choose the account and a cTrader history export, see
 * what it would add (new trades, new closes of trades already in, what's skipped or blocked), type
 * the initial stop where the file's was moved, then Import. The newest import can be undone. The
 * server reads the file again on Import; nothing shown here is trusted.
 */
export function AppImport({
  accounts,
  accountId: initialAccount,
  zone,
  sessions = [],
  sessionId: initialSession = null,
  newSessionHref,
}: {
  accounts: readonly { id: string; label: string; backtest?: boolean }[];
  accountId: string | null;
  zone: string;
  /** Open backtest sessions (Q181): a backtest account's import goes into one. */
  sessions?: readonly SessionOption[];
  sessionId?: string | null;
  newSessionHref?: string;
}) {
  const id = useId();
  const mode = useViewMode((s) => s.mode);
  const fileRef = useRef<HTMLInputElement>(null);
  const [accountId, setAccountId] = useState<string | null>(initialAccount);
  const [sessionId, setSessionId] = useState<string | null>(initialSession);
  const backtest = !!accounts.find((a) => a.id === accountId)?.backtest;
  const accountSessions = sessions.filter((x) => x.accountId === accountId);
  const session = backtest ? (accountSessions.find((x) => x.id === sessionId) ?? null) : null;
  const ready = !!accountId && (!backtest || !!session);
  const [stage, setStage] = useState<Stage>({ kind: "choose" });
  const [stops, setStops] = useState<Record<string, string>>({});
  // File stops that look moved and you kept as right (premium plan D4): saved as confirmed.
  const [kept, setKept] = useState<ReadonlySet<string>>(new Set());
  const [busy, setBusy] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const run = async <T,>(fn: () => Promise<T>): Promise<T | null> => {
    setBusy(true);
    setError(null);
    try {
      return await fn();
    } catch {
      setError("That didn't work. Check your connection and try again.");
      return null;
    } finally {
      setBusy(false);
    }
  };

  const chooseFile = async (file: File | undefined) => {
    if (!file || !accountId || !ready || busy) return;
    if (file.size > MAX_FILE_CHARS) return setError("That file is too large for a trade history export. Export a shorter date range.");
    const result = await run(async () => {
      const text = await file.text();
      return { text, preview: await previewImportFile(text, accountId) };
    });
    if (!result) return;
    if (!result.preview.ok) return setError(result.preview.message);
    // A trade already in starts from the initial stop it has.
    const pv = result.preview.preview;
    setKept(new Set());
    setStops(Object.fromEntries(pv.additions.flatMap((t) => (t.stop.kind === "needs-initial" && t.currentStop != null ? [[t.positionId, String(t.currentStop)]] : []))));
    setStage({ kind: "preview", text: result.text, fileName: file.name, preview: pv });
  };

  const choose = async (input: HTMLInputElement) => {
    const file = input.files?.[0];
    // Cleared at once, so choosing the same file again (after a fix, say) still fires.
    input.value = "";
    await chooseFile(file);
  };

  const doImport = async () => {
    if (stage.kind !== "preview") return;
    const typed = Object.fromEntries(Object.entries(stops).flatMap(([k, v]) => (v.trim() === "" ? [] : [[k, Number(v)]])));
    for (const t of [...stage.preview.fresh, ...stage.preview.additions]) if (t.stop.kind === "given" && kept.has(t.positionId)) typed[t.positionId] = t.stop.stop;
    const result = await run(() => importFile(stage.text, stage.preview.accountId, stage.fileName, typed, session?.id ?? null));
    if (!result) return;
    if (!result.ok) return setError(result.message);
    // V1.1 P1-7: trades left without a stop import with the No stop flag and wait first in Grade.
    const noStop = stage.preview.fresh.filter((t) => !t.keptStop && t.stop.kind !== "given" && !(t.positionId in typed)).length;
    setStage({ kind: "done", importId: result.importId, added: result.added, closesAdded: result.closesAdded, skipped: result.skipped, undone: false, noStop, noRWinners: result.noRWinners });
  };

  const undo = async () => {
    if (stage.kind !== "done") return;
    const result = await run(() => undoImport(stage.importId));
    if (!result) return;
    if (!result.ok) return setError(result.message);
    setStage({ ...stage, undone: true });
  };

  const money = (v: number, currency: string) => (mode === "privacy" ? MASK : formatMoney(v, SYMBOL[currency] ?? ""));
  const errorLine = error ? (
    <p role="alert" className="type-label inline-flex items-center gap-1 text-warn">
      <CircleAlert aria-hidden strokeWidth={2} className="size-3.5" /> {error}
    </p>
  ) : null;

  if (stage.kind === "done") {
    return (
      <section aria-labelledby={`${id}-done`} className="card-surface flex flex-col items-start gap-4 p-6">
        <h2 id={`${id}-done`} className="type-card-title">
          {stage.undone ? "Import undone" : "Imported"}
        </h2>
        <p role="status" className="type-body text-muted-foreground">
          {stage.undone
            ? "The trades it added are gone, and trades it added closes to are back as they were."
            : `${stage.added} new ${stage.added === 1 ? "trade" : "trades"}, ${stage.closesAdded} ${stage.closesAdded === 1 ? "close" : "closes"} added to trades already in, ${stage.skipped} already in and skipped.`}
        </p>
        {!stage.undone && stage.noStop > 0 && !session ? (
          <p className="type-body">
            {stage.noStop} {stage.noStop === 1 ? "trade has" : "trades have"} no stop yet. {stage.noStop === 1 ? "It waits" : "They wait"} first in Grade, where you type the stop.
          </p>
        ) : null}
        {!stage.undone && stage.noRWinners && !session ? <NoRWinnersLine n={stage.noRWinners} /> : null}
        <div className="flex flex-wrap gap-2">
          {!stage.undone && !session && (stage.added > 0 || stage.noStop > 0) ? (
            <Link href={"/grade" as Route} className={buttonVariants()}>
              {stage.added > 0
                ? `Grade ${stage.added} ${stage.added === 1 ? "trade" : "trades"}`
                : `Grade ${stage.noStop === 1 ? "it" : "them"} now`}
            </Link>
          ) : null}
          <Link
            href={(session ? `/backtest/${session.id}` : "/trades") as Route}
            className={buttonVariants({ variant: !stage.undone && !session && (stage.added > 0 || stage.noStop > 0) ? "secondary" : "default" })}
          >
            {session ? "Back to the session" : "View trades"}
          </Link>
          {stage.undone ? null : (
            <Dialog>
              <DialogTrigger render={<Button variant="outline" disabled={busy} />}>
                <Undo2 aria-hidden strokeWidth={1.5} /> Undo import
              </DialogTrigger>
              <DialogContent className="sm:max-w-md">
                <DialogHeader>
                  <DialogTitle>Undo this import?</DialogTitle>
                  <DialogDescription>The trades it added are removed, and trades it added closes to go back to how they were. You can import the file again.</DialogDescription>
                </DialogHeader>
                <DialogFooter>
                  <DialogClose render={<Button variant="secondary" />}>Keep it</DialogClose>
                  <DialogClose render={<Button variant="outline" onClick={undo} />}>
                    <Undo2 aria-hidden strokeWidth={1.5} /> Undo import
                  </DialogClose>
                </DialogFooter>
              </DialogContent>
            </Dialog>
          )}
        </div>
        {errorLine}
      </section>
    );
  }

  if (stage.kind === "preview") {
    const p = stage.preview;
    const nothing = !p.fresh.length && !p.additions.length;
    const badStop = (t: PreviewTrade) => {
      const v = stops[t.positionId]?.trim();
      if (!v) return false;
      const n = Number(v);
      return !(Number.isFinite(n) && n > 0 && validateStop(t.direction, t.entry, n).ok);
    };
    const anyBad = [...p.fresh, ...p.additions].some(badStop);
    const looksMoved = [...p.fresh, ...p.additions].filter((t) => t.moved);
    const leftOpen = looksMoved.filter((t) => !kept.has(t.positionId) && !stops[t.positionId]?.trim()).length;
    const table = (caption: string, rows: readonly PreviewTrade[]) => (
      <div className="overflow-x-auto">
        <Table className="text-[13px]">
          <caption className="type-label caption-top pb-2 text-left text-muted-foreground">{caption}</caption>
          <TableHeader>
            <TableRow>
              <TableHead className="type-micro text-muted-foreground">Opened ({zone})</TableHead>
              <TableHead className="type-micro text-muted-foreground">Pair</TableHead>
              <TableHead className="type-micro text-muted-foreground">Side</TableHead>
              <TableHead className="type-micro text-right text-muted-foreground">Entry</TableHead>
              <TableHead className="type-micro text-right text-muted-foreground">Closes</TableHead>
              <TableHead className="type-micro text-right text-muted-foreground">Net</TableHead>
              <TableHead className="type-micro text-muted-foreground">Stop</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((t) => (
              <TableRow key={t.positionId} className="h-10">
                <TableCell className="tabular-nums">{t.openWall.replace("T", " ").slice(0, 16)}</TableCell>
                <TableCell className="font-medium">{pairLabel(t.symbol)}</TableCell>
                <TableCell>{t.direction === "long" ? "Long" : "Short"}</TableCell>
                <TableCell className="text-right font-mono tabular-nums">{t.entry}</TableCell>
                <TableCell className="text-right tabular-nums">{t.newCloses === undefined ? t.closes : `${t.newCloses} new`}</TableCell>
                <TableCell className="text-right tabular-nums">{money(t.net, p.currency)}</TableCell>
                <TableCell>
                  {t.keptStop ? (
                    <span className="type-label text-muted-foreground">Your stop is kept</span>
                  ) : t.stop.kind === "given" ? (
                    t.moved ? (
                      <MovedStop
                        t={t}
                        value={stops[t.positionId] ?? ""}
                        kept={kept.has(t.positionId)}
                        onValue={(v) => {
                          setStops((s) => ({ ...s, [t.positionId]: v }));
                          if (v.trim()) setKept((k) => new Set([...k].filter((x) => x !== t.positionId)));
                        }}
                        onKeep={(on) => {
                          setKept((k) => (on ? new Set([...k, t.positionId]) : new Set([...k].filter((x) => x !== t.positionId))));
                          if (on) setStops((s) => ({ ...s, [t.positionId]: "" }));
                        }}
                      />
                    ) : (
                    <span className="flex flex-col">
                      <span className="font-mono tabular-nums">{t.stop.stop}</span>
                      {/* 0037: the file's stop is the stop at the close; it imports unconfirmed. */}
                      <span className="type-label text-muted-foreground">From a closing row · unconfirmed</span>
                    </span>
                    )
                  ) : t.stop.kind === "none" ? (
                    <NoStopFlag />
                  ) : (
                    <div className="flex flex-col gap-1">
                      <Input
                        aria-label={`Initial stop for ${t.symbol} ${t.openWall.slice(0, 16).replace("T", " ")}`}
                        aria-invalid={badStop(t) || undefined}
                        inputMode="decimal"
                        placeholder="Initial stop"
                        className="w-32 font-mono tabular-nums"
                        value={stops[t.positionId] ?? ""}
                        onChange={(e) => setStops((s) => ({ ...s, [t.positionId]: e.target.value }))}
                      />
                      <span className={cn("type-label", badStop(t) ? "text-warn" : "text-muted-foreground")}>
                        {badStop(t)
                          ? "On the loss side of the entry"
                          : t.currentStop != null
                            ? `Moved in the file (${t.stop.fileStops.join(", ")}). Your initial stop is kept unless you change it.`
                            : `Moved in the file (${t.stop.fileStops.join(", ")}). Or leave it empty and type it when you grade.`}
                      </span>
                    </div>
                  )}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    );
    return (
      <div className="flex flex-col gap-4">
        <section aria-labelledby={`${id}-summary`} className="card-surface flex flex-col gap-3 p-5">
          <h2 id={`${id}-summary`} className="type-card-title">
            {stage.fileName}
          </h2>
          <dl className="grid grid-cols-2 gap-x-6 gap-y-2 text-sm sm:grid-cols-3">
            {[
              ["New trades", p.fresh.length],
              ["Trades gaining closes", p.additions.length],
              ["Already in (skipped)", p.duplicates],
            ].map(([label, n]) => (
              <div key={label} className="flex flex-col">
                <dt className="type-label text-muted-foreground">{label}</dt>
                <dd className="font-semibold tabular-nums">{n}</dd>
              </div>
            ))}
          </dl>
          {p.problems.length ? (
            <div className="flex flex-col gap-1">
              <p className="type-label inline-flex items-center gap-1 text-warn">
                <CircleAlert aria-hidden strokeWidth={2} className="size-3.5" />
                {p.blocked.length} {p.blocked.length === 1 ? "position is" : "positions are"} left out until the file is fixed:
              </p>
              <ul className="type-label list-disc pl-5 text-muted-foreground">
                {p.problems.slice(0, 20).map((x) => (
                  <li key={`${x.line}-${x.positionId}`}>
                    Line {x.line}: {x.message}
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
          {p.netMismatches ? <p className="type-label text-warn">{p.netMismatches} rows&rsquo; Net profit doesn&rsquo;t equal Profit + Commission + Swap. Check the export.</p> : null}
        </section>
        {looksMoved.length ? (
          <p role="status" className="type-body text-warn">
            {looksMoved.length} {looksMoved.length === 1 ? "stop looks" : "stops look"} moved.{" "}
            {leftOpen ? `${leftOpen} not answered: left like that, ${leftOpen === 1 ? "it imports unconfirmed and waits" : "they import unconfirmed and wait"} on Check stops.` : "You've answered each one."}
          </p>
        ) : null}
        {p.fresh.length ? <section className="card-surface p-3">{table("New trades", p.fresh)}</section> : null}
        {p.additions.length ? <section className="card-surface p-3">{table("Trades already in that gain closes", p.additions)}</section> : null}
        <div className="flex flex-wrap items-center justify-end gap-3">
          {errorLine}
          <Button variant="secondary" onClick={() => setStage({ kind: "choose" })} disabled={busy}>
            Choose another file
          </Button>
          <Button onClick={doImport} disabled={busy || nothing || anyBad}>
            {busy ? "Importing…" : nothing ? "Nothing new to import" : "Import"}
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-[minmax(0,1fr)_320px]">
      <section aria-labelledby={`${id}-choose`} className="card-surface flex flex-col gap-5 p-6">
        <h2 id={`${id}-choose`} className="type-card-title">
          Import from cTrader
        </h2>
        <div className="flex max-w-sm flex-col gap-1.5">
          <label htmlFor={`${id}-account`} className="type-label text-muted-foreground">
            Account · required
          </label>
          <Select items={accounts.map((a) => ({ value: a.id, label: a.label }))} value={accountId} onValueChange={(v) => {
              if (!v) return;
              setAccountId(v as string);
              setSessionId(null);
            }}>
            <SelectTrigger id={`${id}-account`} className="w-full">
              <SelectValue placeholder="Choose account" />
            </SelectTrigger>
            <SelectContent>
              {accounts.map((a) => (
                <SelectItem key={a.id} value={a.id}>
                  {a.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        {backtest ? (
          accountSessions.length ? (
            <div className="flex max-w-sm flex-col gap-1.5">
              <label htmlFor={`${id}-session`} className="type-label text-muted-foreground">
                Session · required
              </label>
              <Select items={accountSessions.map((x) => ({ value: x.id, label: x.label }))} value={session?.id ?? null} onValueChange={(v) => v && setSessionId(v as string)}>
                <SelectTrigger id={`${id}-session`} className="w-full">
                  <SelectValue placeholder="Choose session" />
                </SelectTrigger>
                <SelectContent>
                  {accountSessions.map((x) => (
                    <SelectItem key={x.id} value={x.id}>
                      {x.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <span className="type-label text-muted-foreground">A backtest import goes into one session; its trades use the session&rsquo;s model.</span>
            </div>
          ) : (
            <p className="type-label text-muted-foreground">
              This is a backtest account: its trades belong to a session, and it has none open.{" "}
              {newSessionHref ? (
                <Link href={newSessionHref as Route} className="text-foreground underline underline-offset-2">
                  Start a session
                </Link>
              ) : null}
            </p>
          )
        ) : null}
        <p className="type-label text-muted-foreground">The file&rsquo;s times are cTrader server time; they&rsquo;re shown in your time zone ({zone}). Commission and swap come from the file.</p>
        <input ref={fileRef} type="file" accept=".csv,text/csv" className="sr-only" aria-label="cTrader history export (CSV)" onChange={(e) => choose(e.currentTarget)} />
        <div
          role="button"
          tabIndex={ready && !busy ? 0 : -1}
          aria-disabled={!ready || busy || undefined}
          onClick={() => ready && !busy && fileRef.current?.click()}
          onKeyDown={(e) => {
            if ((e.key === "Enter" || e.key === " ") && ready && !busy) {
              e.preventDefault();
              fileRef.current?.click();
            }
          }}
          onDragOver={(e) => {
            if (!ready || busy) return;
            e.preventDefault();
            setDragging(true);
          }}
          onDragLeave={(e) => {
            if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setDragging(false);
          }}
          onDrop={(e) => {
            e.preventDefault();
            setDragging(false);
            if (!ready || busy) return;
            void chooseFile(e.dataTransfer.files?.[0]);
          }}
          className={cn(
            "flex flex-col items-center justify-center gap-2 rounded-lg border border-dashed px-6 py-8 text-center transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring",
            dragging ? "border-primary bg-primary/5" : "border-(--control-border) bg-raised/40 hover:border-foreground/30",
            (!ready || busy) && "pointer-events-none opacity-60",
          )}
        >
          <FileUp aria-hidden strokeWidth={1.5} className="size-6 text-muted-foreground" />
          <p className="type-body font-medium">{busy ? "Reading CSV…" : "Drop your cTrader CSV here, or click to choose"}</p>
          <p className="type-label text-muted-foreground">Closed deals export (.csv)</p>
        </div>
        {errorLine}
      </section>
      <aside aria-label="How to export from cTrader" className="card-surface flex flex-col gap-3 p-5">
        <h2 className="type-card-title">How to export</h2>
        <ol className="type-body flex list-decimal flex-col gap-1.5 pl-5 text-muted-foreground">
          {STEPS.map((s) => (
            <li key={s}>{s}</li>
          ))}
        </ol>
        <p className="type-label text-muted-foreground">Re-importing a file adds only closes that aren&rsquo;t in yet.</p>
        <p className="type-label text-muted-foreground">A history export lists closed deals only: a position still partly open comes in with its closed lots, and its later closes join it when you import again.</p>
      </aside>
    </div>
  );
}

/** A file stop that looks moved (premium plan D4): type the one the trade opened with, or keep the file's. */
function MovedStop({ t, value, kept, onValue, onKeep }: { t: PreviewTrade; value: string; kept: boolean; onValue: (v: string) => void; onKeep: (on: boolean) => void }) {
  const id = useId();
  const moved = t.moved!;
  const n = value.trim() ? Number(value) : null;
  const preview = n === null ? null : correctionPreview(moved, Number.isFinite(n) ? n : null);
  const at = `${pairLabel(t.symbol)} ${t.openWall.slice(0, 16).replace("T", " ")}`;
  const fileStop = t.stop.kind === "given" ? t.stop.stop : null;
  return (
    <div className="flex min-w-64 max-w-md flex-col gap-1.5 py-2 whitespace-normal">
      <span className="font-mono tabular-nums">{fileStop}</span>
      <span id={`${id}-why`} className="type-label text-warn">
        {moved.r === null ? "" : `As it is, ${formatR(moved.r)}. `}
        {movedStopReason(moved)}
      </span>
      <div className="flex flex-wrap items-center gap-2">
        <Input
          aria-label={`Initial stop for ${at}`}
          aria-describedby={`${id}-why ${id}-preview`}
          aria-invalid={(preview && !preview.ok) || undefined}
          inputMode="decimal"
          placeholder="Initial stop"
          className="w-32 font-mono tabular-nums"
          value={value}
          onChange={(e) => onValue(e.target.value)}
        />
        <Button type="button" size="sm" variant="outline" aria-pressed={kept} aria-label={`Keep file stop for ${at}`} onClick={() => onKeep(!kept)}>
          {kept ? <Check aria-hidden strokeWidth={2} /> : null} Keep file stop
        </Button>
      </div>
      {preview ? (
        <StopPreviewText id={`${id}-preview`} r={moved.r} preview={preview} graded={false} />
      ) : (
        <span id={`${id}-preview`} className="type-label text-muted-foreground">
          {kept ? "Saved as confirmed by you." : "Or leave it: it imports unconfirmed."}
        </span>
      )}
    </div>
  );
}
