"use client";

import { activeGroups, activeRules, RULE_KIND_LABELS } from "@chartemis/core";
import { ChevronRight, Copy, FilePlus2 } from "lucide-react";
import type { Route } from "next";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Field, Pick } from "@/components/settings/form-parts";
import { ColumnGlyph } from "@/components/states";
import { Button } from "@/components/ui/button";
import { useLabModels } from "@/lab/next-models-store";
import { NEXT_MODELS_PATH, NextModelIcon, passMarkLabel, plural } from "./shared";

/**
 * Start a model (3R): from one of the templates, blank, or as a copy of one of yours. Shown as its
 * own page, and as a new user's first visit to Models ("empty": no models yet, no slogan, Q20).
 */
export function NewModelChooser({ mode }: { mode: "page" | "empty" }) {
  const router = useRouter();
  const templates = useLabModels((s) => s.templates);
  const allModels = useLabModels((s) => s.models);
  const models = allModels.filter((m) => !m.model.archived);
  const addModel = useLabModels((s) => s.addModel);
  const [copyFrom, setCopyFrom] = useState(models[0]?.model.id ?? "");
  const open = (id: string) => router.push(`${NEXT_MODELS_PATH}/${id}/rules` as Route);

  return (
    <div className="flex flex-col gap-6">
      {mode === "empty" ? (
        <section aria-labelledby="models-first-visit" className="flex flex-col items-center gap-3 py-4 text-center">
          <ColumnGlyph size={72} />
          <h2 id="models-first-visit" className="type-section-title">
            Set up your first model
          </h2>
          <p className="type-body max-w-[60ch] text-muted-foreground">
            A model is the set of rules you grade a trade against. Start from a template and make it yours, or start blank. You can add as many
            models as you trade.
          </p>
        </section>
      ) : null}

      <section aria-labelledby="model-templates" className="flex flex-col gap-4">
        <h2 id="model-templates" className="type-card-title">
          Templates
        </h2>
        <ul className="grid gap-4 lg:grid-cols-3">
          {templates.map((t, ti) => {
            const groups = activeGroups(t);
            const graded = groups.filter((g) => g.graded);
            const rules = activeRules(t).filter(({ rule }) => rule.kind !== "info");
            const hard = rules.filter(({ rule }) => rule.kind === "hard").length;
            return (
              <li key={t.key} className="card-surface flex flex-col gap-3 p-5">
                <div className="flex items-center gap-2">
                  <NextModelIcon templateKey={t.key} />
                  <h3 className="type-card-title">{t.name}</h3>
                </div>
                <p className="flex flex-col type-label text-muted-foreground">
                  <span>
                    {plural(graded.length, "graded section")} · {plural(rules.length, "rule")} · {plural(hard, "hard rule")}
                  </span>
                  <span>
                    Pass mark <span className="whitespace-nowrap">{passMarkLabel(t.passMark, graded.length)}</span> · minimum reward {t.minR}R
                  </span>
                </p>
                <details className="group">
                  <summary className="inline-flex cursor-pointer list-none items-center gap-1 rounded-sm type-label text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring [&::-webkit-details-marker]:hidden">
                    <ChevronRight aria-hidden strokeWidth={1.5} className="size-3.5 transition-transform group-open:rotate-90" />
                    Preview the rules
                  </summary>
                  <ol className="mt-2 flex flex-col gap-2">
                    {groups.map((g) => (
                      <li key={g.id} className="flex flex-col gap-1">
                        <p className="type-label font-semibold">{g.title}</p>
                        <ul className="flex flex-col gap-0.5">
                          {g.rules.map((r) => (
                            <li key={r.id} className="type-label text-muted-foreground">
                              <span className="sr-only">{RULE_KIND_LABELS[r.kind]}: </span>
                              {r.kind === "hard" ? <span className="text-foreground">Hard rule · </span> : r.kind === "info" ? <span>Info · </span> : null}
                              {r.text}
                            </li>
                          ))}
                        </ul>
                      </li>
                    ))}
                  </ol>
                </details>
                <Button variant={ti === 0 ? "default" : "secondary"} className="mt-auto self-start" onClick={() => open(addModel({ kind: "template", key: t.key }))}>
                  Use {t.name}
                </Button>
              </li>
            );
          })}
        </ul>
      </section>

      <section aria-labelledby="model-other-starts" className="grid gap-4 lg:grid-cols-2">
        <h2 id="model-other-starts" className="sr-only">
          Other ways to start
        </h2>
        <div className="card-surface flex flex-col gap-3 p-5">
          <p className="flex items-center gap-2 type-card-title">
            <FilePlus2 aria-hidden strokeWidth={1.5} className="size-4 text-muted-foreground" /> Start blank
          </p>
          <p className="type-label text-muted-foreground">One empty group to add your rules to. Make groups graded sections when you want a star-style score.</p>
          <Button variant="secondary" className="self-start" onClick={() => open(addModel({ kind: "blank" }))}>
            Start blank
          </Button>
        </div>
        {mode === "page" && models.length ? (
          <div className="card-surface flex flex-col gap-3 p-5">
            <p className="flex items-center gap-2 type-card-title">
              <Copy aria-hidden strokeWidth={1.5} className="size-4 text-muted-foreground" /> Copy one of your models
            </p>
            <div className="flex flex-wrap items-end gap-2">
              <Field id="copy-from" label="Model to copy" className="min-w-56">
                <Pick id="copy-from" value={copyFrom} onChange={setCopyFrom} options={models.map((m) => ({ value: m.model.id, label: m.model.name }))} />
              </Field>
              <Button variant="secondary" disabled={!copyFrom} onClick={() => open(addModel({ kind: "duplicate", id: copyFrom }))}>
                Duplicate
              </Button>
            </div>
          </div>
        ) : null}
      </section>
    </div>
  );
}
