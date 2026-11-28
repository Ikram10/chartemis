/**
 * The lab's attachments (4E-ii): nothing is uploaded. 16 Nov's trade has two sample pictures (drawn
 * here as plain SVG, labelled "Sample"; `hue` is an SVG colour name, since a picture can't read the
 * theme tokens); files you add stay in this tab as local object links.
 */
import { attachmentFileProblem, type AttachmentOwner } from "@chartemis/core";
import type { AttachmentBackend, AttachmentItem } from "@/lib/attachments/types";

const sample = (label: string, hue: string) =>
  `data:image/svg+xml;utf8,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="1280" height="720" viewBox="0 0 1280 720"><rect width="1280" height="720" fill="black"/><polyline fill="none" stroke="${hue}" stroke-width="6" points="0,520 160,470 320,500 480,360 640,400 800,250 960,300 1120,180 1280,220"/><text x="40" y="80" font-family="sans-serif" font-size="72" fill="whitesmoke">Sample · ${label}</text></svg>`,
  )}`;

export function labAttachments(samples: Readonly<Record<string, readonly { label: string; hue: string }[]>>): AttachmentBackend {
  const store = new Map<string, AttachmentItem[]>();
  for (const [key, list] of Object.entries(samples))
    store.set(
      key,
      list.map((s, i) => ({ id: `${key}-sample-${i}`, url: sample(s.label, s.hue), mime: "image/png", size: 0, createdAt: "2026-11-16T13:00:00Z" })),
    );
  const key = (o: AttachmentOwner) => `${o.kind}:${o.id}`;
  return {
    list: async (owner) => ({ ok: true, items: [...(store.get(key(owner)) ?? [])] }),
    upload: async (owner, file) => {
      const problem = attachmentFileProblem(file);
      if (problem) return { ok: false, message: problem };
      const item: AttachmentItem = { id: `${key(owner)}-${Date.now()}`, url: URL.createObjectURL(file), mime: file.type, size: file.size, createdAt: new Date().toISOString() };
      store.set(key(owner), [...(store.get(key(owner)) ?? []), item]);
      return { ok: true, item };
    },
    remove: async (owner, id) => {
      store.set(key(owner), (store.get(key(owner)) ?? []).filter((x) => x.id !== id));
      return { ok: true };
    },
  };
}

import { LAB_TRADE_16 } from "./app-shell-notebook";
import { labLiveTrade } from "./app-shell-trade";

/** The lab's one store: 16 Nov's trade (as the Notebook and the trade page key it) and 19 Nov's day. */
const SIXTEEN = [{ label: "16 Nov, M15", hue: "lightsteelblue" }, { label: "16 Nov, M1 entry", hue: "silver" }];
export const LAB_ATTACHMENTS: AttachmentBackend = labAttachments({
  [`trade:${LAB_TRADE_16.id}`]: SIXTEEN,
  [`trade:${labLiveTrade("16-nov")!.id}`]: SIXTEEN,
  "day:2026-11-19": [{ label: "19 Nov, London plan", hue: "lightsteelblue" }],
});
