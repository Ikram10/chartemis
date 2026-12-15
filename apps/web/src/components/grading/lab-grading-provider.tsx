"use client";

import { snapshotOf } from "@chartemis/core";
import { useEffect, useState, type ReactNode } from "react";
import { AttachmentGallery } from "@/components/attachments/attachment-gallery";
import { LAB_NOW } from "@/components/dashboard/dashboard-page";
import type { AttachmentBackend } from "@/lib/attachments/types";
import { createGrading, type GradingSource } from "@/lib/grading/engine";
import { LAB_SOURCE, SCOPED_LAB_SOURCE } from "@/lab/grading-lab";
import { labAttachments } from "@/lab/lab-attachments";
import { GradingProvider } from "./grading-context";

const BASE_SHELL = {
  shell: { variant: "lab" as const, now: LAB_NOW },
  homeHref: "/lab/dashboard",
  homeLabel: "Back to the Dashboard",
  closeHref: "/lab/app-shell/day/close",
  note: "In the lab, grades are kept in this tab only.",
  allowHideResults: true,
  allowResumableDrafts: true,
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
  initialHideResults = false,
  scoped = false,
  withAttachments = false,
  persistKey,
  seedConflict,
  children,
}: {
  back?: { readonly href: string; readonly label: string };
  trade?: string;
  /** Resolved before first render (from SSR cookie in layout.tsx or synchronously on drawer open). */
  initialHideResults?: boolean;
  /** Uses the labelled outcome-scoped sample model (`SCOPED_LAB_SOURCE`) for hidden-scoped previews. */
  scoped?: boolean;
  /** Wires the real `AttachmentGallery` with lab fixtures to preview/verify H3 veiled attachments. */
  withAttachments?: boolean;
  /** Optional localStorage key so drafts survive a reload in lab verification tests. */
  persistKey?: string;
  /** Lab-only conflict state (#179): simulates a cross-device draft conflict or a saved grade winning. */
  seedConflict?: "changed" | "saved-won";
  children: ReactNode;
}) {
  const [value] = useState(() => {
    const base: GradingSource = scoped ? SCOPED_LAB_SOURCE : LAB_SOURCE;
    const withPrevious: GradingSource =
      seedConflict === "saved-won" && base.trades["19-nov"]
        ? {
            ...base,
            trades: {
              ...base.trades,
              "19-nov": {
                ...base.trades["19-nov"],
                previous: {
                  modelId: "slq",
                  discretionary: false,
                  results: {},
                  reasons: {},
                  tagIds: [],
                  emotion: "Calm",
                  executionStars: 5,
                  gradedOn: "19 Nov 2026",
                  changedSince: false,
                },
              },
            },
          }
        : base;
    const withGallery: GradingSource = withAttachments
      ? {
          ...withPrevious,
          screenshots: false,
          attachments: (tradeId, opts) => <TrackedLabGallery key={tradeId} tradeId={tradeId} veiled={opts?.veiled} />,
        }
      : withPrevious;
    const src: GradingSource = back
      ? { ...withGallery, queue: trade ? [trade] : withGallery.queue, queueTotal: 1, practiceQueue: undefined, returnPath: back.href }
      : withGallery;
    const store = createGrading(src, { persistKey, initialHideResults });
    if (seedConflict && src.trades["19-nov"]) {
      const slq = src.models.find((m) => m.id === "slq");
      const ruleIds = slq?.groups.flatMap((g) => g.rules.filter((r) => r.kind !== "info").map((r) => r.id)) ?? [];
      const mineResults = Object.fromEntries(ruleIds.slice(0, 2).map((id) => [id, "met" as const]));
      const theirsResults = Object.fromEntries(ruleIds.slice(0, 4).map((id) => [id, "met" as const]));
      const seededSnapshot = slq
        ? snapshotOf({
            model: slq,
            results: theirsResults,
            reasons: {},
            outcome: "winner",
            discretionary: false,
            gradedAt: "2026-11-19T10:00:00Z",
            riskCapPct: src.risk.maxRiskPct,
            riskPct: 1,
            r: 1.95,
            tagValue: () => "",
          })
        : null;
      store.setState((s) => ({
        saved:
          seedConflict === "saved-won" && seededSnapshot
            ? {
                ...s.saved,
                "19-nov": {
                  snapshot: seededSnapshot,
                  verdict: "ok",
                  aPlus: false,
                  tagIds: ["slq-lull-sweep-london"],
                  emotion: "Calm",
                  executionStars: 5,
                  seconds: 42,
                  gradedAt: "2026-11-19T10:00:00Z",
                },
              }
            : s.saved,
        drafts: {
          ...s.drafts,
          "19-nov": {
            modelId: "slq",
            discretionary: false,
            results: mineResults,
            reasons: {},
            tagIds: [],
            emotion: null,
            executionStars: null,
            stopText: "",
          },
        },
        conflicts: {
          ...s.conflicts,
          "19-nov":
            seedConflict === "changed"
              ? {
                  rev: 3,
                  theirs: {
                    modelId: "slq",
                    discretionary: false,
                    results: theirsResults,
                    reasons: {},
                    tagIds: ["slq-lull-sweep-london"],
                    emotion: "Calm",
                    executionStars: 4,
                    stopText: "",
                  },
                }
              : { rev: 4, theirs: null },
        },
      }));
    }
    return {
      ...BASE_SHELL,
      src,
      useGrading: store,
      homeHref: back?.href ?? BASE_SHELL.homeHref,
      homeLabel: back?.label ?? BASE_SHELL.homeLabel,
    };
  });

  useEffect(() => {
    if (persistKey && !value.useGrading.persist?.hasHydrated?.()) {
      void value.useGrading.persist?.rehydrate();
    }
  }, [value, persistKey]);

  // Other tabs' writes are followed only while this provider is mounted (#205 review).
  const watched = value.useGrading;
  useEffect(() => watched.watchStorage?.(), [watched]);

  const targetSlug = trade ?? "19-nov";
  const saved = value.useGrading((s) => s.saved[targetSlug] ?? null);

  return (
    <GradingProvider value={value}>
      <div data-saved-snapshot={saved ? JSON.stringify(saved) : ""}>{children}</div>
    </GradingProvider>
  );
}
