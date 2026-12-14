"use client";

import { attachmentFileProblem, type AttachmentMime } from "@chartemis/core";
import { deleteAttachment, listAttachments, prepareAttachment, registerAttachment } from "@/lib/attachments/actions";
import type { AttachmentBackend } from "@/lib/attachments/types";
import { createClient } from "@/lib/supabase/client";

/**
 * The app's attachments: the file goes from this browser straight to your folder in the private
 * bucket (signed in, so the Storage policies apply), then the server records it through 0025.
 */
export const APP_ATTACHMENTS: AttachmentBackend = {
  list: (owner) => listAttachments(owner),
  upload: async (owner, file, options) => {
    const problem = attachmentFileProblem(file);
    if (problem) return { ok: false, message: problem };
    const prepared = await prepareAttachment(owner, { type: file.type, size: file.size });
    if (!prepared.ok) return prepared;
    const supabase = createClient();
    const { error } = await supabase.storage.from("attachments").upload(prepared.path, file, { contentType: file.type, upsert: false });
    if (error) return { ok: false, message: "The screenshot didn't upload. Check your connection and try again." };
    return registerAttachment(prepared.id, file.type as AttachmentMime, owner, options);
  },
  remove: (owner, id) => deleteAttachment(id, owner),
};
