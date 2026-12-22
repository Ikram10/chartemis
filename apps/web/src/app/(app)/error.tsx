"use client";

import { usePathname } from "next/navigation";
import { PageError } from "@/components/shell/page-problem";

const HOME = { href: "/", label: "Back to the Dashboard" };

/**
 * A failed read keeps the menu, says which side failed and offers a retry. A section's own error page
 * can't catch what its layout reads, so Grade's and Models' failed reads land here and are named here.
 */
export default function PageLoadError({ retry }: { error: Error; retry: () => void }) {
  const pathname = usePathname();
  if (pathname.startsWith("/grade"))
    return <PageError active="grade" title="Your trades to grade didn't load" note="Drafts you typed are kept in this browser." back={{ href: "/trades", label: "Back to Trades" }} retry={retry} />;
  if (pathname.startsWith("/models")) return <PageError active="strategies" title="Your models didn't load" back={HOME} retry={retry} />;
  return <PageError active={null} title="This page didn't load" back={HOME} retry={retry} />;
}
