"use client";

import { Flag } from "lucide-react";
import { useId, useState } from "react";
import { RichTextToolbar } from "@/components/rich-text-toolbar";
import { TradeTable } from "@/components/trades/trade-table";
import { toneOf } from "@/components/trades/trades-parts";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { unitFor, useViewMode } from "@/lib/view-mode";
import { LAB_NOW_UK, SESSION_START, sessionLength, TODAY } from "@/lab/start-my-day-data";
import { inMode } from "@/lab/trades-data";

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

/** A 1–10 check-in (master-plan §1: mood, sleep and confidence, not five faces). */
function Scale({ label, hint }: { label: string; hint: string }) {
  const id = useId();
  const [value, setValue] = useState("");
  const n = Number(value);
  const invalid = value !== "" && (!Number.isInteger(n) || n < 1 || n > 10);
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="type-label text-muted-foreground">
        {label}
      </label>
      <Input
        id={id}
        type="number"
        inputMode="numeric"
        min={1}
        max={10}
        step={1}
        placeholder="1–10"
        value={value}
        onChange={(e) => setValue(e.target.value)}
        aria-invalid={invalid || undefined}
        aria-describedby={`${id}-hint`}
        // Invalid in ochre, not crimson: crimson is kept for rule breaks (open question 27).
        className="h-9 w-24 tabular-nums aria-invalid:border-ochre aria-invalid:ring-ochre/30"
      />
      <p id={`${id}-hint`} className={cn("type-label", invalid ? "text-ochre" : "text-muted-foreground")}>
        {invalid ? "Enter a whole number from 1 to 10." : hint}
      </p>
    </div>
  );
}

function Kpi({ label, children, note }: { label: string; children: React.ReactNode; note?: string }) {
  return (
    <div className="card-surface flex flex-col gap-1 p-5">
      <h2 className="type-label text-muted-foreground">{label}</h2>
      <p className="text-2xl font-semibold tabular-nums">
        {children}
        {note ? <span className="type-label ml-1.5 font-normal text-muted-foreground">{note}</span> : null}
      </p>
    </div>
  );
}

/** Review your day (design-direction §2.6, `0a8b4fb9`), without TradeZella's AI panels (§4). */
export function ReviewTab() {
  const mode = useViewMode((s) => s.mode);
  const unit = unitFor(mode);
  const { stats } = TODAY;

  return (
    <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_320px]">
      <div className="flex flex-col gap-6">
        <div className="grid gap-4 md:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_minmax(0,1fr)]">
          <section aria-labelledby="today-net" className="card-surface flex flex-col gap-1 p-5">
            <h2 id="today-net" className="type-label text-muted-foreground">
              {mode === "pips" ? "Today's gross pips" : "Today's result"}
            </h2>
            <p className={cn("type-kpi-hero tabular-nums", unit.masked ? undefined : toneOf(stats.net.r))}>{unit.full(inMode(stats.net, mode))}</p>
          </section>
          <Kpi label="Win rate" note={`of ${plural(stats.trades, "trade")}`}>
            {Math.round(stats.winRatePct)}%
          </Kpi>
          <Kpi label="Session" note={`since ${SESSION_START}`}>
            {sessionLength(SESSION_START, LAB_NOW_UK)}
          </Kpi>
        </div>

        <section aria-labelledby="your-trades" className="card-surface flex flex-col gap-3 p-5">
          <div className="flex items-center gap-2">
            <h2 id="your-trades" className="type-card-title">
              Your trades
            </h2>
            <span className="type-label rounded-full bg-raised px-2 tabular-nums">{stats.trades}</span>
          </div>
          <TradeTable rows={TODAY.rows} columns={["time", "pair", "side", "setup", "net", "r", "stars", "reviewed"]} caption="Today's trades" />
          <div className="flex flex-wrap items-center gap-3 border-t border-border pt-3">
            <p className="type-label text-muted-foreground">Emotion for the 08:42 trade</p>
            <Button variant="secondary" size="sm" disabled>
              Choose emotion
            </Button>
            <p className="type-label text-muted-foreground">The emotion list will be set in Settings.</p>
          </div>
        </section>

        <section aria-labelledby="session-review" className="card-surface flex flex-col gap-3 p-5">
          <h2 id="session-review" className="type-card-title">
            Session review
          </h2>
          <RichTextToolbar />
          <div
            role="textbox"
            aria-multiline="true"
            aria-label="Session review notes"
            tabIndex={0}
            className="min-h-[200px] rounded-md border border-input bg-surface p-4 text-sm text-muted-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            Add a reflection on this session…
          </div>
        </section>
      </div>

      <div className="flex flex-col gap-6">
        <section aria-labelledby="check-in" className="card-surface flex flex-col gap-4 p-5">
          <h2 id="check-in" className="type-card-title">
            How was this trading day?
          </h2>
          <Scale label="Mood" hint="1 low · 10 high" />
          <Scale label="Sleep" hint="1 poor · 10 rested" />
          <Scale label="Confidence" hint="1 low · 10 high" />
        </section>
        <section aria-labelledby="finish-day" className="card-surface flex flex-col gap-3 p-5">
          <h2 id="finish-day" className="type-card-title">
            Finish my day
          </h2>
          <p className="type-label text-muted-foreground">Import, review and recap are still to do. Finishing closes the session and the day&rsquo;s journal.</p>
          <Button size="lg" className="self-start">
            <Flag aria-hidden strokeWidth={1.5} /> Finish my day
          </Button>
        </section>
      </div>
    </div>
  );
}
