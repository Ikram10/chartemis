"use client";

import { createContext, useContext, type ReactNode } from "react";
import type { AttachmentBackend } from "@/lib/attachments/types";
import { APP_ATTACHMENTS } from "./app-backend";

/** Which backend galleries use: the app's (Storage and 0025) unless the lab provides its own. */
const BackendContext = createContext<AttachmentBackend>(APP_ATTACHMENTS);

export function AttachmentBackendProvider({ backend, children }: { backend: AttachmentBackend; children: ReactNode }) {
  return <BackendContext.Provider value={backend}>{children}</BackendContext.Provider>;
}

export const useAttachmentBackend = () => useContext(BackendContext);
