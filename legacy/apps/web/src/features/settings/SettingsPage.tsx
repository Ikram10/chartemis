import { useQuery } from "@tanstack/react-query";
import { getDoc } from "firebase/firestore";
import { RULES_VERSION, TAXONOMY_VERSION, type TagCategory } from "@chartemis/core";
import { useReady } from "../../app/session";
import { rulesRef, taxonomyRef } from "../../data/settings";

interface RuleRow {
  key: string;
  value: string;
  src: string;
}

/** Flatten the stored rules doc into { key, value, src } rows. */
function ruleRows(obj: Record<string, unknown>, prefix = ""): RuleRow[] {
  return Object.entries(obj).flatMap(([k, v]) => {
    const key = prefix ? `${prefix}.${k}` : k;
    if (v && typeof v === "object" && "value" in v && "src" in v) {
      const { value, src } = v as { value: unknown; src: string };
      return [{ key, value: typeof value === "object" ? JSON.stringify(value) : String(value), src }];
    }
    if (v && typeof v === "object" && !Array.isArray(v) && !("seconds" in v)) {
      return ruleRows(v as Record<string, unknown>, key);
    }
    return [];
  });
}

function Card({ title, children, meta }: { title: string; children: React.ReactNode; meta?: string }) {
  return (
    <section className="rounded-xl border border-night-700 bg-night-900">
      <div className="flex items-baseline justify-between border-b border-night-700 px-5 py-3">
        <h2 className="font-medium">{title}</h2>
        {meta && <span className="text-xs text-moon-500">{meta}</span>}
      </div>
      <div className="p-5">{children}</div>
    </section>
  );
}

export function SettingsPage() {
  const { user, fb } = useReady();

  const rules = useQuery({
    queryKey: ["settings", "rules", user.uid],
    queryFn: async () => (await getDoc(rulesRef(fb.db, user.uid))).data() ?? null,
  });
  const taxonomy = useQuery({
    queryKey: ["settings", "taxonomy", user.uid],
    queryFn: async () => (await getDoc(taxonomyRef(fb.db, user.uid))).data() ?? null,
  });

  const storedRulesVersion = rules.data?.["seededVersion"] as string | undefined;
  const categories = (taxonomy.data?.["categories"] ?? []) as TagCategory[];

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold">Settings</h1>

      <Card title="Rules" meta={storedRulesVersion ? `stored v${storedRulesVersion} · code v${RULES_VERSION}` : undefined}>
        <p className="mb-4 text-sm text-moon-500">
          Read-only. Every value comes from your docs; the source is shown on the right. Values marked pending are open
          questions in the spec.
        </p>
        {rules.isLoading && <p className="text-sm text-moon-500">Loading…</p>}
        {rules.error && <p className="text-sm text-loss">{String(rules.error)}</p>}
        {rules.data && (
          <table className="w-full text-sm">
            <tbody>
              {ruleRows(rules.data).map((r) => (
                <tr key={r.key} className="border-t border-night-800 align-top">
                  <td className="py-2 pr-4 font-mono text-xs text-moon-300">{r.key}</td>
                  <td className="tabular py-2 pr-4 font-mono text-xs">{r.value}</td>
                  <td className={`py-2 text-xs ${r.src.startsWith("pending") ? "text-warn" : "text-moon-500"}`}>{r.src}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Card>

      <Card title="Tag taxonomy" meta={`code v${TAXONOMY_VERSION}`}>
        {taxonomy.isLoading && <p className="text-sm text-moon-500">Loading…</p>}
        <div className="space-y-5">
          {categories.map((c) => (
            <div key={c.id}>
              <div className="flex items-baseline justify-between">
                <h3 className="text-sm font-medium">{c.label}</h3>
                <span className="text-[11px] text-moon-500">{c.src}</span>
              </div>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {c.tags.map((t) => (
                  <span
                    key={t.value}
                    title={t.description}
                    className={`rounded-md border px-2 py-0.5 text-xs ${
                      t.status === "recommended"
                        ? "border-dashed border-warn/50 text-warn"
                        : "border-night-600 text-moon-100"
                    }`}
                  >
                    {t.value}
                  </span>
                ))}
              </div>
            </div>
          ))}
        </div>
        <p className="mt-5 text-xs text-moon-500">Dashed amber tags are rubric recommendations awaiting your decision (Q9).</p>
      </Card>

      <Card title="Account">
        <dl className="grid grid-cols-[120px_1fr] gap-y-2 text-sm">
          <dt className="text-moon-500">Email</dt>
          <dd>{user.email}</dd>
          <dt className="text-moon-500">UID</dt>
          <dd className="break-all font-mono text-xs text-moon-300">{user.uid}</dd>
          <dt className="text-moon-500">Project</dt>
          <dd className="font-mono text-xs">{fb.app.options.projectId}</dd>
        </dl>
      </Card>
    </div>
  );
}
