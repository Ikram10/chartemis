import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { isLabEnabled } from "@/lib/auth/access";
import { LabTitleFont } from "./title-font";

export const metadata: Metadata = { title: "Design lab · Chartemis", robots: { index: false } };

/**
 * Applies a stored Q-E title-font choice before the lab page paints, so Inter titles never flash
 * Cinzel first. The key matches `title-font.tsx`.
 */
const EARLY_TITLE_FONT = `try{var f=localStorage.getItem("chartemis-lab-title-font");if(f==="inter"||f==="inter-24")document.documentElement.dataset.titleFont=f}catch(e){}`;

/**
 * The design lab: fixture data only, no database. Open on localhost and Vercel previews;
 * it does not exist on the production site.
 */
export default function LabLayout({ children }: LayoutProps<"/lab">) {
  if (!isLabEnabled()) notFound();
  return (
    <>
      <script dangerouslySetInnerHTML={{ __html: EARLY_TITLE_FONT }} />
      <LabTitleFont />
      {children}
    </>
  );
}
