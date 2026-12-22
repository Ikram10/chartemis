import Link from "@/components/ui/link";
import { Star } from "lucide-react";
import { ThemeToggle } from "@/components/theme-toggle";
import { DesignSwitch } from "@/lab/design-switch";
import { PREMIUM_TOKENS } from "@/lab/tokens";

export default function TokenSpecimen() {
  return (
    <main className="mx-auto w-full max-w-6xl space-y-6 px-5 py-8 text-sm">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <Link href="/lab" className="text-muted-foreground hover:underline">Design lab</Link>
          <h1 className="type-page-title">Colour and surfaces</h1>
        </div>
        <div className="flex items-center gap-4">
          <DesignSwitch />
          <ThemeToggle />
        </div>
      </header>

      <div className="grid gap-5 md:grid-cols-3">
        <section className="card-surface space-y-4 p-5">
          <h2 className="type-card-title">Elevation</h2>
          <div className="rounded-lg bg-background p-3">Background</div>
          <div className="border-y border-[var(--ct-hairline)] py-3">Card surface · hairline</div>
          <div className="rounded-lg bg-raised p-3 shadow-pop">Raised · popover</div>
          <div className="h-3 w-2/3 rounded bg-[var(--ct-skeleton)]" aria-label="Skeleton" />
        </section>

        <section className="card-surface space-y-3 p-5">
          <h2 className="type-card-title">Interaction</h2>
          <div className="overflow-hidden rounded-md">
            <div className="bg-[var(--ct-state-hover)] px-3 py-2">Hover</div>
            <div className="bg-[var(--ct-state-selected)] px-3 py-2">✓ Selected</div>
            <div className="border-l-[3px] border-brass bg-[var(--ct-nav-active)] px-3 py-2">Active navigation</div>
          </div>
          <div className="flex flex-wrap gap-4">
            <Link href="/lab/dashboard" className="rounded-md bg-primary px-3 py-2 text-primary-foreground outline-2 outline-offset-2 outline-ring focus-visible:outline-4 focus-visible:outline-offset-4 focus-visible:underline">Dashboard</Link>
            <button disabled className="rounded-md border border-input px-3 py-2 opacity-55">Disabled</button>
          </div>
          <p className="text-muted-foreground">Primary action with focus ring</p>
        </section>

        <section className="card-surface space-y-4 p-5">
          <h2 className="type-card-title">Trading results</h2>
          <div className="flex gap-4 font-medium tabular-nums">
            <span className="text-laurel">+2.00R</span>
            <span className="text-terracotta">−1.00R</span>
          </div>
          <div className="flex flex-wrap gap-3">
            <span className="text-muted-foreground">Colour-blind</span>
            <span className="text-[color:var(--ct-laurel-cb)]">+2.00R</span>
            <span className="text-[color:var(--ct-terracotta-cb)]">−1.00R</span>
          </div>
          <p><span className="text-ochre">⚠</span> Missing stop</p>
          <p className="text-crimson">✕ Rule break</p>
          <div className="flex items-center gap-1" role="img" aria-label="Execution, 4 out of 5">
            {[1, 2, 3, 4, 5].map((n) => (
              <Star key={n} size={18} className={n < 5 ? "fill-moonlight text-moonlight" : "text-muted-foreground"} />
            ))}
          </div>
        </section>
      </div>

      <section className="card-surface p-5">
        <h2 className="type-card-title mb-4">Semantic tokens</h2>
        <ul className="grid gap-x-6 gap-y-3 sm:grid-cols-2 lg:grid-cols-4">
          {Object.keys(PREMIUM_TOKENS.midnight).map((name) => {
            const value = `var(--ct-${name})`;
            return (
              <li key={name} data-token={name} className="flex items-center gap-3">
                <span
                  className="size-6 shrink-0 rounded-md border"
                  style={name.startsWith("shadow-") ? { boxShadow: value } : { backgroundColor: value }}
                />
                <code className="break-all text-xs">{name}</code>
              </li>
            );
          })}
        </ul>
      </section>
    </main>
  );
}
