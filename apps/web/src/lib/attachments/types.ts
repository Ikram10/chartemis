import type { AttachmentOwner } from "@chartemis/core";

/** A veiled upload or a failed signing has no preview URL. */
export interface AttachmentItem {
  readonly id: string;
  readonly url: string | null;
  readonly mime: string;
  readonly size: number;
  readonly createdAt: string;
}

export type AttachmentResult<T> = ({ readonly ok: true } & T) | { readonly ok: false; readonly message: string };

/** What the gallery needs; the app's goes through Storage and 0025, the lab's keeps files in the tab. */
export interface AttachmentBackend {
  readonly list: (owner: AttachmentOwner) => Promise<AttachmentResult<{ readonly items: readonly AttachmentItem[] }>>;
  readonly upload: (owner: AttachmentOwner, file: File, options?: { readonly veiled: boolean }) => Promise<AttachmentResult<{ readonly item: AttachmentItem }>>;
  readonly remove: (owner: AttachmentOwner, id: string) => Promise<AttachmentResult<object>>;
}
