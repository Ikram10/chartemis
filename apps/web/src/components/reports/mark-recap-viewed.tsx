"use client";

import { useEffect, useRef } from "react";
import { markRecapViewed } from "@/lib/reports/actions";

/**
 * Marks a recap as opened once the page has drawn in the browser (0026), never during a render, so a
 * link prefetch can't mark a recap you haven't seen. A failed mark only leaves it "New".
 */
export function MarkRecapViewed({ id }: { id: string }) {
  const done = useRef(false);
  useEffect(() => {
    if (done.current) return;
    done.current = true;
    void markRecapViewed(id).catch(() => undefined);
  }, [id]);
  return null;
}
