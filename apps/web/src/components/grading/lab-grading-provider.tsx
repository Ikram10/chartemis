"use client";

import { useEffect, useState, type ReactNode } from "react";
import { AttachmentGallery } from "@/components/attachments/attachment-gallery";
import { LAB_NOW } from "@/components/dashboard/dashboard-page";
import type { AttachmentBackend } from "@/lib/attachments/types";
import { createGrading, type GradingSource } from "@/lib/grading/engine";
import { readHideResultsPreference } from "@/lib/grading/hidden-projection";
import { LAB_SOURCE, SCOPED_LAB_SOURCE } from "@/lab/grading-lab";
import { labAttachments } from "@/lab/lab-attachments";
import { GradingProvider } from "./grading-context";

const BASE_SHELL = {
  shell: { variant: "lab" as const, now: LAB_NOW },
  homeHref: "/lab/dashboard",
  homeLabel: "Back to the Dashboard",
  closeHref: "/lab/app-shell/day/close",
  note: "In the lab, grades are kept in this tab only.",
} as const;

const PREATTACHED_TRADES: Readonly<Record<string, readonly { label: string; hue: string }[]>> = {
  "trade:19-nov": [{ label: "19 Nov, M15 setup", hue: "lightsteelblue" }],
  "trade:9-nov": [{ label: "9 Nov, M15 setup", hue: "silver" }],
  "trade:11-nov": [{ label: "11 Nov, M15 setup", hue: "lightsteelblue" }],
  "trade:12-oct": [{ label: "12 Oct, M15 setup", hue: "silver" }],
};

/**
 * Wraps a lab attachment backend to record `list()` calls on a read-only DOM attribute so Playwright
 * can verify zero signed-URL reads fire while `AttachmentGallery` is veiled (H3 = A).
 */
function TrackedLabGallery({ tradeId, veiled }: { tradeId: string; veiled?: boolean }) {
  const [listCalls, setListCalls] = useState(0);
  const [backend] = useState<AttachmentBackend>(() => {
    const inner = labAttachments(PREATTACHED_TRADES);
    return {
      list: async (owner) => {
        setListCalls((n) => n + 1);
        return inner.list(owner);
      },
      upload: (owner, file) => inner.upload(owner, file),
      remove: (owner, id) => inner.remove(owner, id),
    };
  });
  const count = PREATTACHED_TRADES[`trade:${tradeId}`]?.length ?? null;
  return (
    <div data-lab-attachments-list-calls={listCalls}>
      <AttachmentGallery
        owner={{ kind: "trade", id: tradeId }}
        backend={backend}
        label="Screenshots"
        paste
        veiled={veiled}
        veiledCount={count}
        className="card-surface p-4"
      />
    </div>
  );
}

/**
 * The grading lab's routes run on the fixture month. With `back`, one trade on its own, as a backtest
 * session's grade page opens it (`returnPath`): Save returns there, and the frame leads back to it.
 */
export function LabGradingProvider({
  back,
  trade,
  initialHideResults,
  syncPreference = false,
  scoped = false,
  withAttachments = false,
  persistKey,
  children,
}: {
  back?: { readonly href: string; readonly label: string };
  trade?: string;
  initialHideResults?: boolean;
  /** Syncs the browser's Hide results cookie/localStorage on mount when no explicit SSR prop was supplied. */
  syncPreference?: boolean;
  /** Uses the labelled outcome-scoped sample model (`SCOPED_LAB_SOURCE`) for hidden-scoped previews. */
  scoped?: boolean;
  /** Wires the real `AttachmentGallery` with lab fixtures to preview/verify H3 veiled attachments. */
  withAttachments?: boolean;
  /** Optional localStorage key so drafts survive a reload in lab verification tests. */
  persistKey?: string;
  children: ReactNode;
}) {
  const [value] = useState(() => {
    const base: GradingSource = scoped ? SCOPED_LAB_SOURCE : LAB_SOURCE;
    const withGallery: GradingSource = withAttachments
      ? {
          ...base,
          screenshots: false,
          attachments: (tradeId, opts) => <TrackedLabGallery key={tradeId} tradeId={tradeId} veiled={opts?.veiled} />,
        }
      : base;
    const src: GradingSource = back
      ? { ...withGallery, queue: trade ? [trade] : withGallery.queue, queueTotal: 1, practiceQueue: undefined, returnPath: back.href }
      : withGallery;
    const store = createGrading(src, { persistKey, initialHideResults });
    return {
      ...BASE_SHELL,
      src,
      useGrading: store,
      homeHref: back?.href ?? BASE_SHELL.homeHref,
      homeLabel: back?.label ?? BASE_SHELL.homeLabel,
    };
  });

  useEffect(() => {
    if (persistKey) void value.useGrading.persist?.rehydrate();
    if (syncPreference && initialHideResults === undefined) {
      const pref = readHideResultsPreference();
      if (pref && !value.useGrading.getState().hideResults) value.useGrading.getState().setHideResults(true);
    }
  }, [value, persistKey, syncPreference, initialHideResults]);

  return <GradingProvider value={value}>{children}</GradingProvider>;
}
