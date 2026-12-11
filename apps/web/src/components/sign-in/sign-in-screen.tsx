import type { ReactNode } from "react";
import { Logo } from "@/components/glyphs/logo-mark";

const VALUE_LINES = [
  "R after commissions, fees, and swap",
  "Rule-by-rule grading with locked snapshots",
  "Live prop-firm loss buffers and backtest drift",
] as const;

/**
 * Sign-in (design-direction §2.12; V1.1 P1-1; P2-2): the wordmark, one plain line in Inter, three
 * concise value lines, and a single Google button on a calm Midnight ground.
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
        <ul className="type-label flex flex-col gap-1.5 border-l-2 border-primary/50 pl-3 text-muted-foreground">
          {VALUE_LINES.map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>
        <div className="flex w-full flex-col gap-4">{action}</div>
      </div>
    </main>
  );
}
