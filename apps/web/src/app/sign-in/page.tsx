import type { Metadata } from "next";
import { Suspense } from "react";
import { ThemeToggle } from "@/components/theme-toggle";
import { GoogleSignIn } from "./google-sign-in";

export const metadata: Metadata = { title: "Sign in · Chartemis" };

/** Plain sign-in for Phase 1A. The signature night-sky version is built in the lab (1C). */
export default function SignInPage() {
  return (
    <main className="relative flex flex-1 items-center justify-center p-6">
      <div className="absolute top-4 right-6">
        <ThemeToggle />
      </div>
      <div className="flex w-full max-w-sm flex-col items-center gap-8 text-center">
        <div className="flex flex-col gap-3">
          <p className="font-display text-[22px] leading-7 tracking-[0.08em]">Chartemis</p>
          <h1 className="font-display text-2xl leading-8 tracking-[0.03em]">The anatomy of a perfect trade.</h1>
        </div>
        <Suspense>
          <GoogleSignIn />
        </Suspense>
      </div>
    </main>
  );
}
