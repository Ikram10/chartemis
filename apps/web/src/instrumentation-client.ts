import { historyGuard } from "@/lib/history-guard";

// Runs before the app starts, so this listener comes before the router's own.
window.addEventListener("popstate", (e) => historyGuard.ask?.(e));
