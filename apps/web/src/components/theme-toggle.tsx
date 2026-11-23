"use client";

import { Moon, Sun } from "lucide-react";
import { useTheme } from "next-themes";
import { Button } from "@/components/ui/button";

export function ThemeToggle() {
  const { resolvedTheme, setTheme } = useTheme();

  return (
    <Button
      type="button"
      variant="ghost"
      size="icon"
      aria-label="Switch theme"
      onClick={() => setTheme(resolvedTheme === "marble" ? "midnight" : "marble")}
    >
      {/* Both icons render; CSS shows the one for the active theme, so there is no hydration flash. */}
      <Moon strokeWidth={1.5} className="hidden dark:block" />
      <Sun strokeWidth={1.5} className="block dark:hidden" />
    </Button>
  );
}
