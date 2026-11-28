/**
 * Attachments (Phase 4E-ii): screenshots on a trade, a journal day or a note, in migration 0025's
 * words (a drift test runs the owner check against its SQL helper). Files are PNG or JPG, at most
 * 10 MB; at most 20 on one trade, day or note; 900 MB in all per user.
 */

export type AttachmentOwner = { readonly kind: "trade"; readonly id: string } | { readonly kind: "day"; readonly id: string } | { readonly kind: "note"; readonly id: string };

export const ATTACHMENT_LIMITS = {
  bytes: 10 * 1024 * 1024,
  perOwner: 20,
  totalBytes: 900 * 1024 * 1024,
} as const;

export const ATTACHMENT_TYPES = { "image/png": "png", "image/jpeg": "jpg" } as const;
export type AttachmentMime = keyof typeof ATTACHMENT_TYPES;

export const ATTACHMENT_PROBLEMS = {
  owner: "A screenshot belongs to a trade, a day or a note.",
  type: "A screenshot is a PNG or JPG image.",
  size: "A screenshot is at most 10 MB.",
  perOwner: "This already has 20 screenshots, the most there can be.",
  missing: "The screenshot didn't upload. Try again.",
} as const;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DAY = /^\d{4}-\d{2}-\d{2}$/;

/** What's wrong with an owner, or null: as 0025's `attachment_owner_problem` (shape only). */
export function attachmentOwnerProblem(owner: unknown): string | null {
  if (typeof owner !== "object" || owner === null || Array.isArray(owner)) return ATTACHMENT_PROBLEMS.owner;
  const o = owner as Record<string, unknown>;
  if ((o.kind !== "trade" && o.kind !== "day" && o.kind !== "note") || typeof o.id !== "string") return ATTACHMENT_PROBLEMS.owner;
  if (o.kind === "day" ? !DAY.test(o.id) : !UUID.test(o.id)) return ATTACHMENT_PROBLEMS.owner;
  return null;
}

/** What's wrong with a file before it is uploaded, or null. */
export function attachmentFileProblem(file: { readonly type: string; readonly size: number }): string | null {
  if (!(file.type in ATTACHMENT_TYPES)) return ATTACHMENT_PROBLEMS.type;
  if (!(file.size >= 1) || file.size > ATTACHMENT_LIMITS.bytes) return ATTACHMENT_PROBLEMS.size;
  return null;
}

export const attachmentExt = (mime: AttachmentMime): "png" | "jpg" => ATTACHMENT_TYPES[mime];

/** Where a file goes in the bucket: your folder, the attachment's id, its extension. */
export const attachmentPath = (userId: string, id: string, mime: AttachmentMime) => `${userId}/${id}.${attachmentExt(mime)}`;
