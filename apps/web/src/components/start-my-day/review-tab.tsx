"use client";

import { useId, useState } from "react";
import { RichTextToolbar } from "@/components/rich-text-toolbar";
import { TradeTable } from "@/components/trades/trade-table";
import { toneOf } from "@/components/trades/trades-parts";
import { RULES } from "@chartemis/core";
import { Select, SelectContent, SelectGroup, SelectItem, SelectLabel, SelectSeparator, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { unitFor, useViewMode } from "@/lib/view-mode";
import { LAB_NOW_UK, SESSION_START, sessionLength, TODAY } from "@/lab/start-my-day-data";
import { inMode } from "@/lab/trades-data";

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

const EMOTIONS = RULES.emotions.value;
const EMOTION_ITEMS = [...EMOTIONS.positive, ...EMOTIONS.negative].map((e) => ({ value: e, label: e }));

/** One emotion tag per trade (master-plan §1; list by Ikram, 18 Nov 2026). Empty until chosen. */
function EmotionPicker({ time }: { time: string }) {
  const id = useId();
  return (
    <div className="flex flex-wrap items-center gap-3">
      <label htmlFor={id} className="type-label text-muted-foreground">
        Emotion for the {time} trade
      </label>
      <Select items={EMOTION_ITEMS}>
        <SelectTrigger id={id} className="h-9 w-44">
          <SelectValue placeholder="Choose emotion" />
        </SelectTrigger>
        <SelectContent>
          <SelectGroup>
            <SelectLabel>Positive</SelectLabel>
            {EMOTIONS.positive.map((e) => (
              <SelectItem key={e} value={e}>
                {e}
              </SelectItem>
            ))}
          </SelectGroup>
          <SelectSeparator />
          <SelectGroup>
            <SelectLabel>Negative</SelectLabel>
            {EMOTIONS.negative.map((e) => (
              <SelectItem key={e} value={e}>
                {e}
              </SelectItem>
            ))}
          </SelectGroup>
        </SelectContent>
      </Select>
    </div>
  );
}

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

function Kpi({ label, children, note, muted = false }: { label: string; children: React.ReactNode; note?: string; muted?: boolean }) {
  return (
    <div className="card-surface flex flex-col gap-1 p-5">
      <h2 className="type-label text-muted-foreground">{label}</h2>
      <p className={cn("text-2xl font-semibold tabular-nums", muted && "text-muted-foreground")}>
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
  const notesId = useId();

  return (
    <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_260px_300px]">
      <section aria-labelledby="your-trades" className="card-surface flex flex-col gap-3 p-5 xl:row-span-1">
        <div className="flex items-center gap-2">
          <h2 id="your-trades" className="type-card-title">
            Your trades
          </h2>
          <span className="type-label rounded-full bg-raised px-2 tabular-nums">{stats.trades}</span>
        </div>
        <TradeTable rows={TODAY.rows} columns={["time", "pair", "side", "setup", "net", "r", "stars", "reviewed"]} caption="Today's trades" />
        <div className="flex flex-col gap-2 border-t border-border pt-3">
          {TODAY.rows.map((row) => (
            <EmotionPicker key={row.slug} time={row.fixture.time} />
          ))}
        </div>
      </section>

      <div className="flex flex-col gap-4">
        <section aria-labelledby="today-net" className="card-surface flex flex-col gap-1 p-5">
          <h2 id="today-net" className="type-label text-muted-foreground">
            {mode === "pips" ? "Today's gross pips" : "Today's result"}
          </h2>
          <p className={cn("type-kpi-hero tabular-nums", unit.masked ? undefined : toneOf(stats.net.r))}>{unit.full(inMode(stats.net, mode))}</p>
        </section>
        {/* Under ~10 trades a rate is shown muted with its count (design-direction §4, §8). */}
        <Kpi label="Win rate" note={`of ${plural(stats.trades, "trade")}`} muted={stats.trades < 10}>
          {Math.round(stats.winRatePct)}%
        </Kpi>
        <Kpi label="Session length" note={`since ${SESSION_START}`}>
          {sessionLength(SESSION_START, LAB_NOW_UK)}
        </Kpi>
      </div>

      <section aria-labelledby="check-in" className="card-surface flex flex-col gap-4 p-5 xl:row-span-2">
        <h2 id="check-in" className="type-card-title">
          How was this trading day?
        </h2>
        <Scale label="Mood" hint="1 low · 10 high" />
        <Scale label="Sleep" hint="1 poor · 10 rested" />
        <Scale label="Confidence" hint="1 low · 10 high" />
      </section>

      <section aria-labelledby="session-review" className="card-surface flex flex-col gap-3 p-5 xl:col-span-2">
        <h2 id="session-review" className="type-card-title">
          <label htmlFor={notesId}>Session review</label>
        </h2>
        <RichTextToolbar />
        <textarea
          id={notesId}
          placeholder="Add a reflection on this session…"
          className="min-h-[200px] resize-y rounded-md border border-input bg-surface p-4 text-sm outline-none placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring"
        />
      </section>
    </div>
  );
}
