"use client";

import type { AttachmentOwner } from "@chartemis/core";
import { AttachmentGallery } from "./attachment-gallery";

/** The gallery for server pages to place by owner: your own files (Storage and 0025), or the lab's. */
export function AppAttachmentGallery({ owner, label, paste, className }: { owner: AttachmentOwner; label?: string; paste?: boolean; className?: string }) {
  return <AttachmentGallery owner={owner} label={label} paste={paste} className={className} />;
}
