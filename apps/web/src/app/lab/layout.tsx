import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { isLabEnabled } from "@/lib/auth/access";

export const metadata: Metadata = { title: "Design lab · Chartemis", robots: { index: false } };

/**
 * The design lab: fixture data only, no database. Open on localhost and Vercel previews;
 * it does not exist on the production site.
 */
export default function LabLayout({ children }: LayoutProps<"/lab">) {
  if (!isLabEnabled()) notFound();
  return <>{children}</>;
}
