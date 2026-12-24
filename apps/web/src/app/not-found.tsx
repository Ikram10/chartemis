import type { Metadata } from "next";
import Link from "@/components/ui/link";
import { Logo } from "@/components/glyphs/logo-mark";
import { ProblemMessage } from "@/components/shell/page-problem";
import { buttonVariants } from "@/components/ui/button";

export const metadata: Metadata = { title: "Page not found" };

/** An address that matches no page. It sits outside the signed-in app, so it has the logo and one way back. */
export default function NotFound() {
  return (
    <main className="flex min-h-screen flex-col">
      <div className="flex h-14 items-center px-4">
        <Logo size={24} />
      </div>
      <ProblemMessage
        title="Page not found"
        action={
          <Link href="/" className={buttonVariants({ variant: "outline" })}>
            Back to the Dashboard
          </Link>
        }
      >
        The link is wrong, or the page has moved.
      </ProblemMessage>
    </main>
  );
}
