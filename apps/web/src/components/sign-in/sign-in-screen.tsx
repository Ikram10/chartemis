import type { ReactNode } from "react";
import { Logo } from "@/components/glyphs/logo-mark";
import { ThemeToggle } from "@/components/theme-toggle";

/**
 * Sign-in (design-direction §2.12; V1.1 P1-1, Ikram 5 Dec 2026): the wordmark, one plain line in
 * Inter and a single Google button, on a calm Midnight ground in both themes. The bow
 * constellation and the star field are gone with the rest of the mythos (logo and A+ stay). The
 * same screen serves the lab and the real /sign-in.
 */
export function SignInScreen({ action }: { action: ReactNode }) {
  return (
    <main data-theme="midnight" className="relative isolate flex min-h-screen flex-1 items-center justify-center bg-background px-6 py-16 text-foreground">
      <div className="card-surface flex w-full max-w-sm flex-col items-start gap-6 p-8">
        <Logo size={32} />
        <div className="flex flex-col gap-2">
          <h1 className="type-signin-headline">The anatomy of a perfect trade.</h1>
          <p className="type-body text-muted-foreground">Journal, grade and measure your trades against your own rules.</p>
        </div>
        <div className="flex w-full flex-col gap-4">{action}</div>
      </div>
      {/* After the content in the DOM, so the Google button is the first stop on Tab. The page stays dark in both themes; the toggle sets the app's theme. */}
      <div className="absolute top-4 right-6">
        <ThemeToggle />
      </div>
    </main>
  );
}
