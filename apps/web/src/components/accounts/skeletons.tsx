"use client";

import { useEffect, useSyncExternalStore } from "react";
import { TableRowsSkeleton } from "@/components/states";
import { Skeleton } from "@/components/ui/skeleton";

/**
 * Loading placeholders the same size as what they stand in for, so nothing jumps when data
 * arrives. They are hidden from screen readers; the streamed content speaks for itself.
 *
 * The Dashboard's frame is prerendered, so it can't know how many cards a user has. The browser
 * remembers what the last visit showed (`DashboardHint`), and the placeholders draw that much.
 */

const HINT_KEY = "chartemis.dashboard";
interface Hint {
  readonly cards: number;
  readonly accounts: boolean;
}
/** No hint yet: assume one account with one card, the usual case. */
const DEFAULT_HINT: Hint = { cards: 1, accounts: true };

const readHint = (): string => {
  try {
    return window.localStorage.getItem(HINT_KEY) ?? "";
  } catch {
    return "";
  }
};
const parseHint = (raw: string): Hint => {
  const [cards, accounts] = raw.split(".");
  const n = Number(cards);
  return raw && Number.isInteger(n) && n >= 0 && n <= 6 ? { cards: n, accounts: accounts === "1" } : DEFAULT_HINT;
};
const noSubscribe = () => () => {};
const useHint = () => parseHint(useSyncExternalStore(noSubscribe, readHint, () => ""));

/** Written by the loaded Dashboard, for the next visit's placeholders. Renders nothing. */
export function DashboardHint({ cards, accounts }: Hint) {
  useEffect(() => {
    try {
      window.localStorage.setItem(HINT_KEY, `${Math.min(cards, 6)}.${accounts ? 1 : 0}`);
    } catch {
      // Not remembered; the default shapes are used next time.
    }
  }, [cards, accounts]);
  return null;
}

/** Same width as the selector button, which truncates its label. */
export function SelectorSkeleton() {
  const { accounts } = useHint();
  return accounts ? <Skeleton variant="outline" aria-hidden className="h-8 w-48 rounded-md" /> : null;
}

function CardSkeleton() {
  return (
    <div aria-hidden className="card-surface flex flex-col gap-4 p-5">
      <div className="flex flex-col gap-1.5">
        <Skeleton className="h-6 w-48" />
        <Skeleton className="my-1 h-2.5 w-36" />
      </div>
      <div className="flex flex-col gap-1.5 border-t border-border pt-3">
        <Skeleton className="my-1 h-2.5 w-52" />
        <Skeleton className="h-6 w-32" />
      </div>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        {[2, 3, 1, 1].map((lines, i) => (
          <div key={i} className="flex flex-col gap-1.5 border-t border-border pt-3">
            <Skeleton className="my-1 h-2.5 w-24" />
            <Skeleton className="h-6 w-32" />
            {Array.from({ length: lines }, (_, l) => (
              <Skeleton key={l} className="my-1 h-2.5 w-full max-w-56" />
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}

/** As many challenge cards as the last visit showed, in the same grid. */
export function ChallengeCardSkeleton() {
  const { cards } = useHint();
  if (cards === 0) return null;
  return (
    <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
      {Array.from({ length: cards }, (_, i) => (
        <CardSkeleton key={i} />
      ))}
    </div>
  );
}

/** The "No trades yet" card: column, title, two lines of text, one button. */
export function NextStepSkeleton() {
  return (
    <div aria-hidden className="flex flex-col items-center gap-4 px-6 py-10">
      <Skeleton className="size-24 rounded-md" />
      <div className="flex w-full flex-col items-center gap-1.5">
        <Skeleton className="my-[5px] h-2.5 w-40" />
        <Skeleton className="my-[5px] h-2.5 w-96 max-w-full" />
        <Skeleton className="my-[5px] h-2.5 w-72 max-w-full" />
      </div>
      <Skeleton variant="outline" className="h-8 w-36" />
    </div>
  );
}

/** A settings card with a title, a line of description and a table. */
export function TableCardSkeleton({ rows = 3 }: { rows?: number }) {
  return (
    <div aria-hidden className="card-surface flex flex-col gap-4 p-5">
      <div className="flex items-start justify-between gap-3">
        <div className="flex flex-col gap-1.5">
          <Skeleton className="my-[5px] h-2.5 w-28" />
          <Skeleton className="my-[5px] h-2.5 w-80 max-w-full" />
        </div>
        <Skeleton variant="outline" className="h-8 w-32" />
      </div>
      <TableRowsSkeleton rows={rows} />
    </div>
  );
}

/** The Account types card: chips, a divider, then the add row. */
export function ChipsCardSkeleton() {
  return (
    <div aria-hidden className="card-surface flex flex-col gap-4 p-5">
      <div className="flex flex-col gap-1.5">
        <Skeleton className="my-[5px] h-2.5 w-32" />
        <Skeleton className="my-[5px] h-2.5 w-72 max-w-full" />
      </div>
      <div className="flex flex-wrap gap-2">
        {[0, 1, 2, 3, 4].map((i) => (
          <Skeleton variant="outline" key={i} className="h-7 w-24 rounded-sm" />
        ))}
      </div>
      <div className="flex items-end gap-3 border-t border-border pt-4">
        <div className="flex flex-1 flex-col gap-1.5">
          <Skeleton className="my-1 h-2.5 w-20" />
          <Skeleton variant="outline" className="h-9 w-full" />
        </div>
        <Skeleton variant="outline" className="h-9 w-28" />
      </div>
    </div>
  );
}

/** The account form: two cards of labelled fields in two columns. */
export function FormSkeleton() {
  return (
    <div className="flex flex-col gap-6">
      {[9, 10].map((fields, card) => (
        <div key={card} aria-hidden className="card-surface flex flex-col gap-4 p-5">
          <div className="flex flex-col gap-1.5">
            <Skeleton className="my-[5px] h-2.5 w-28" />
            <Skeleton className="my-[5px] h-2.5 w-64 max-w-full" />
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            {Array.from({ length: fields }, (_, i) => (
              <div key={i} className="flex flex-col gap-1.5">
                <Skeleton className="my-1 h-2.5 w-24" />
                <Skeleton variant="outline" className="h-9 w-full" />
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

/** The Trading card: markets, then one threshold field per account. */
export function TradingSkeleton() {
  return (
    <div aria-hidden className="card-surface flex flex-col gap-5 p-5">
      <div className="flex flex-col gap-3">
        <Skeleton className="my-[5px] h-2.5 w-20" />
        <div className="flex gap-2">
          {[0, 1, 2, 3, 4].map((i) => (
            <Skeleton variant="outline" key={i} className="h-9 w-20 rounded-full" />
          ))}
        </div>
      </div>
      <div className="flex flex-col gap-3 border-t border-border pt-5">
        <Skeleton className="my-[5px] h-2.5 w-40" />
        <Skeleton className="my-[5px] h-2.5 w-full max-w-md" />
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Skeleton variant="outline" className="h-9 w-full" />
        </div>
      </div>
    </div>
  );
}
