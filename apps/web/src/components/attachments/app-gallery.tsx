"use client";

import type { AttachmentOwner } from "@chartemis/core";
import { AttachmentGallery } from "./attachment-gallery";

/** The gallery for server pages to place by owner: your own files (Storage and 0025), or the lab's. */
export function AppAttachmentGallery({
  owner,
  label,
  paste,
  columns,
  veiled,
  veiledCount,
  heading,
  className,
}: {
  owner: AttachmentOwner;
  label?: string;
  paste?: boolean;
  columns?: "auto" | 3;
  veiled?: boolean;
  veiledCount?: number | null;
  heading?: "h2" | "h3";
  className?: string;
}) {
  return <AttachmentGallery owner={owner} label={label} paste={paste} columns={columns} veiled={veiled} veiledCount={veiledCount} heading={heading} className={className} />;
}
