import type { DebriefFailure } from "./local-model";

/** What went wrong and the one thing to do about it, in the same words on Grade and in Settings. */
export function failureText(reason: DebriefFailure, model: string): string {
  switch (reason) {
    case "address":
      return "The address must be on this PC, such as http://127.0.0.1:11434.";
    case "closed":
      return "Nothing answered. Open Ollama on this PC, and choose Allow if the browser asks about apps on this device.";
    case "not-allowed":
      return "Ollama is running but doesn't accept this page. Add the page's address to OLLAMA_ORIGINS, then restart Ollama.";
    case "blocked":
      return "The browser is blocking apps on this device for this site. Allow it in the site's settings, beside the address bar.";
    case "no-model":
      return `Ollama doesn't have ${model.trim() || "that model"} yet. Run: ollama pull ${model.trim() || "gemma4:12b"}`;
    case "slow":
      return "No answer after 2 minutes. Try again, or use a smaller model.";
    case "unusable":
      return "The answer couldn't be used. Try again, or add a little more detail.";
    case "failed":
      return "Ollama had a problem. Restart it, then try again.";
    case "cancelled":
      return "Stopped.";
  }
}
