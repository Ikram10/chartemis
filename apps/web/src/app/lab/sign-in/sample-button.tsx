"use client";

import { Button } from "@/components/ui/button";

/** The lab's Google button: looks like the real one, signs nobody in. */
export function SampleGoogleButton({ refused = false }: { refused?: boolean }) {
  return (
    <>
      <Button type="button" size="lg" className="w-full">
        Continue with Google
      </Button>
      {refused ? (
        <p role="alert" className="type-body text-ochre">
          This Google account does not have access to Chartemis.
          <span className="block text-muted-foreground">Use another Google account, or ask for access.</span>
        </p>
      ) : null}
    </>
  );
}
