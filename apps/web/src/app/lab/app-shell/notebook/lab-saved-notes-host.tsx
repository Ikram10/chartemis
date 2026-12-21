"use client";

import { SavedNotesHost } from "@/components/notebook/use-saved-doc";
import { useLabPremiumPreview } from "@/components/shell/use-premium-design";

/** Only in the premium preview, as the save coordinator's notice is part of S3 Live. */
export function LabSavedNotesHost() {
  return useLabPremiumPreview() ? <SavedNotesHost /> : null;
}
