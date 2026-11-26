import type { ReactNode } from "react";
import { requireUser } from "@/lib/auth/user";
import { AppSettingsPage } from "./app-provider";

/** One settings page's body (server component): checks the user, then shows the page on the shared store. */
export async function AppSettings({ pathname, children }: { pathname: string; children: ReactNode }) {
  await requireUser(pathname);
  return <AppSettingsPage>{children}</AppSettingsPage>;
}
