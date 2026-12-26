"use client";

import type { DebriefRequest } from "@chartemis/core";
import { Check, Copy } from "lucide-react";
import { useState, useSyncExternalStore } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { DEBRIEF_DEFAULTS, saveDebriefSettings, useDebriefSettings, type DebriefSettings } from "@/lib/ai/debrief-settings";
import { failureText } from "@/lib/ai/debrief-words";
import { addressProblem, testLocalModel, type DebriefAnswer } from "@/lib/ai/local-model";

const nothing = () => () => {};
const usePageAddress = () => useSyncExternalStore(nothing, () => window.location.origin, () => "");

/** One value to paste elsewhere, with a Copy button. */
function CopyLine({ value, label }: { value: string; label: string }) {
  const [copied, setCopied] = useState<"no" | "yes" | "failed">("no");
  return (
    <span className="card-well mt-2 flex items-center justify-between gap-3 rounded-md px-3 py-1.5 max-sm:flex-col max-sm:items-start max-sm:gap-1">
      <code className="min-w-0 font-mono text-[13px] [overflow-wrap:anywhere] select-all">{value}</code>
      <Button
        variant="ghost"
        size="sm"
        onClick={() =>
          void navigator.clipboard.writeText(value).then(
            () => setCopied("yes"),
            () => setCopied("failed"),
          )
        }
      >
        {copied === "yes" ? <Check aria-hidden strokeWidth={1.5} className="size-4" /> : <Copy aria-hidden strokeWidth={1.5} className="size-4" />}
        <span aria-live="polite">{copied === "yes" ? "Copied" : copied === "failed" ? "Select and copy" : "Copy"}</span>
        <span className="sr-only"> {label}</span>
      </Button>
    </span>
  );
}

/** Settings → Debrief: on or off, the model on this PC, a real test, and how to set it up. */
export function DebriefPanel({ sample }: { sample: { readonly request: DebriefRequest; readonly lines: string } }) {
  const settings = useDebriefSettings();
  const address = usePageAddress();
  const [keeps, setKeeps] = useState(true);
  const [busy, setBusy] = useState(false);
  const [tested, setTested] = useState<{ readonly settings: DebriefSettings; readonly answer: DebriefAnswer } | null>(null);
  const save = (next: DebriefSettings) => setKeeps(saveDebriefSettings(next));
  const wrongAddress = addressProblem(settings.address);
  // A result only counts for the model and address it was run on.
  const result = tested && tested.settings.model === settings.model && tested.settings.address === settings.address ? tested.answer : null;
  const test = async () => {
    if (busy) return;
    setBusy(true);
    setTested(null);
    const answer = await testLocalModel(settings, sample);
    setTested({ settings, answer });
    setBusy(false);
  };
  return (
    <div className="flex flex-col gap-6">
      <section aria-labelledby="debrief-model" className="card-surface flex flex-col gap-4 p-5">
        <div className="flex items-start justify-between gap-4">
          <div className="flex flex-col gap-1">
            <h2 id="debrief-model" className="type-card-title">
              Debrief on Grade
            </h2>
            <p className="type-body max-w-prose text-muted-foreground">Type rough lines about a trade and get missed rules, tags and a note to choose from. It never grades a trade for you.</p>
          </div>
          <Switch aria-label="Debrief on Grade" checked={settings.on} onCheckedChange={(on) => save({ ...settings, on })} />
        </div>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <label className="type-label flex flex-col gap-1.5">
            Model
            <Input value={settings.model} spellCheck={false} autoComplete="off" placeholder={DEBRIEF_DEFAULTS.model} onChange={(e) => save({ ...settings, model: e.target.value })} />
          </label>
          <label className="type-label flex flex-col gap-1.5">
            Ollama address
            <Input
              value={settings.address}
              spellCheck={false}
              autoComplete="off"
              inputMode="url"
              aria-invalid={wrongAddress ? true : undefined}
              aria-describedby={wrongAddress ? "debrief-address-problem" : undefined}
              onChange={(e) => save({ ...settings, address: e.target.value })}
            />
          </label>
        </div>
        {wrongAddress ? (
          <p id="debrief-address-problem" className="type-label text-warn">
            {wrongAddress}
          </p>
        ) : null}
        {keeps ? null : (
          <p role="alert" className="type-label text-warn">
            This browser isn&apos;t keeping settings, so Debrief will be off when you leave.
          </p>
        )}
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-hairline pt-4">
          <Button onClick={() => void test()} aria-disabled={busy || undefined} disabled={!settings.model.trim() || wrongAddress !== null}>
            {busy ? "Testing…" : "Test"}
          </Button>
          <p role="status" className={`type-body min-w-0 flex-1 basis-60 ${result && !result.ok ? "text-warn" : "text-muted-foreground"}`}>
            {busy
              ? "The first answer can take up to a minute while the model loads."
              : result
                ? result.ok
                  ? `It works. ${settings.model.trim()} read a sample trade in ${result.seconds.toFixed(1)} seconds.${settings.on ? "" : " Now turn on Debrief on Grade."}`
                  : failureText(result.reason, settings.model)
                : "Sends a made-up trade to the model on this PC."}
          </p>
        </div>
      </section>
      <section aria-labelledby="debrief-setup" className="card-surface flex flex-col gap-3 p-5">
        <h2 id="debrief-setup" className="type-card-title">
          Set up this PC (Windows)
        </h2>
        <ol className="type-body flex max-w-prose list-decimal flex-col gap-4 pl-5 marker:text-muted-foreground">
          <li>
            Install Ollama from ollama.com. Then press Start, type PowerShell, open it, and run this to download the model:
            <CopyLine key={settings.model} label="the download command" value={`ollama pull ${settings.model.trim() || DEBRIEF_DEFAULTS.model}`} />
          </li>
          <li>
            Let this page reach Ollama. In the same window, run this. It should answer SUCCESS.
            <CopyLine label="the command that allows this page" value={`setx OLLAMA_ORIGINS "${address}"`} />
            <span className="type-label mt-2 block text-muted-foreground">This replaces any addresses you set there before. To allow several, separate them with commas.</span>
          </li>
          <li>Quit Ollama from its icon beside the clock (it may be under the ^ arrow), then open it again from the Start menu.</li>
          <li>Press Test. Chrome asks once about apps on this device: choose Allow.</li>
          <li>Turn on Debrief on Grade above.</li>
        </ol>
        <p className="type-label max-w-prose text-muted-foreground">Your lines go only to the model on this PC. These settings stay in this browser, so on your phone grading is unchanged.</p>
      </section>
    </div>
  );
}
