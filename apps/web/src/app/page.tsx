import { Suspense } from "react";
import { ThemeToggle } from "@/components/theme-toggle";
import { Button } from "@/components/ui/button";
import { signOut } from "@/lib/auth/actions";
import { requireUser } from "@/lib/auth/user";

/** Phase 1A placeholder. The TradeZella-style app shell replaces this in Phase 1C. */
export default function HomePage() {
  return (
    <main className="flex flex-1 flex-col">
      <header className="flex items-center justify-between px-6 py-4">
        <p className="font-display text-[22px] leading-7 tracking-[0.08em]">Chartemis</p>
        <ThemeToggle />
      </header>
      <div className="flex flex-1 items-center justify-center p-6">
        <Suspense fallback={<p className="text-sm text-muted-foreground">Checking your session…</p>}>
          <Account />
        </Suspense>
      </div>
    </main>
  );
}

async function Account() {
  const user = await requireUser("/");

  return (
    <section className="flex w-full max-w-md flex-col gap-5 rounded-lg bg-surface p-5 shadow-card">
      <div className="flex flex-col gap-1">
        <h1 className="text-[15px] leading-[22px] font-semibold">Signed in</h1>
        <p className="text-sm text-muted-foreground">{user.email}</p>
      </div>
      <p className="text-sm">
        Foundation is in place. The app shell and the design lab arrive in the next two steps of Phase 1.
      </p>
      <p className="font-mono text-[13px] leading-5 text-muted-foreground">EUR/USD 1.08425 · +1.95R</p>
      <form action={signOut}>
        <Button type="submit" variant="outline">
          Sign out
        </Button>
      </form>
    </section>
  );
}
