import type { Metadata } from "next";
import type { Route } from "next";
import Link from "next/link";
import { Logo } from "@/components/glyphs/logo-mark";
import { ThemeToggle } from "@/components/theme-toggle";

export const metadata: Metadata = { title: "3R-i-b choices · Design lab" };

/** The nine choices the docs don't decide (docs/phases/phase-3r.md), each with where to see it. */
const CHOICES: readonly { q: string; built: string; options: string; see: readonly { label: string; href: string }[] }[] = [
  {
    q: "Where does the `discretion` tag live?",
    built: "Its own \"Discretion\" category, for any trade, with or without a model.",
    options: "Keep its own category · Back in Setups (then Setups can't be pick-one beside a model's setup) · Drop the tag (the trade's Discretionary flag is enough).",
    see: [{ label: "Tag library", href: "/lab/next/settings/tags" }],
  },
  {
    q: "Names for the SLQ context categories",
    built: "\"SLQ trend\" (`pro trend` / `counter trend`, pick one, required) and \"SLQ context\" (`pd swept`, optional).",
    options: "Keep these names · Other names · Back inside Setups as playbook §8 has them.",
    see: [{ label: "Tag library", href: "/lab/next/settings/tags" }],
  },
  {
    q: "Pick one on Trend, Premium/Discount, Point of Interest and News?",
    built: "Not set, so `premium` and `discount` can both be on one trade.",
    options: "Make them pick one · Leave as many.",
    see: [{ label: "Tag library", href: "/lab/next/settings/tags" }],
  },
  {
    q: "Rules that apply to only some trades",
    built: "\"V2: M5 manipulation…\", \"London: profit plan…\", \"NY: fixed 2R.\" and \"M1 BOS only after a CHoCH…\" are marked not applicable by hand while grading.",
    options: "Keep as is · Add a detail such as \"Variation 2 only\" · A future per-setup applies-to.",
    see: [{ label: "SLQ rules", href: "/lab/next/models/slq/rules" }],
  },
  {
    q: "Pass mark as a fraction",
    built: "0.8 (\"4 of 5\"). With a section not applicable, 3 of 4 is a rule break and 4 of 4 is A+.",
    options: "Keep the fraction · A fixed count of sections.",
    see: [{ label: "SLQ settings row", href: "/lab/next/models/slq/rules" }],
  },
  {
    q: "Link Mistakes tags to Check rules?",
    built: "Only the three hard rules add a tag.",
    options: "Link \"Limit order\" → `market chased`, \"No early exit\" → `pre-target exit`, \"No breakeven before target\" → `premature breakeven`, \"≥ 2R / 5R unobstructed\" → `counter htf fade` · Leave tags manual.",
    see: [{ label: "SLQ rules", href: "/lab/next/models/slq/rules" }],
  },
  {
    q: "The reworded rules and playbook details",
    built: "Seven rules marked Reworded (hover the i for the source): \"Not a dual sweep…\", \"Trigger matches the logged model.\" ×3, the A+ notes ×3.",
    options: "Approve the wording · Change it. Also: add playbook details (SLQ Option 2 runner to BE after 4R, §5; SMC trail only after the 5R partial, §6)?",
    see: [
      { label: "SLQ rules", href: "/lab/next/models/slq/rules" },
      { label: "Traditional SMC rules", href: "/lab/next/models/smc/rules" },
    ],
  },
  {
    q: "Check rules in a group that isn't graded",
    built: "They don't count toward the score but keep the verdict open until ticked.",
    options: "Keep · Warn in the editor · Treat them as Info.",
    see: [{ label: "SLQ Notes group", href: "/lab/next/models/slq/rules" }],
  },
  {
    q: "\"≤ 1% risk.\" in the templates",
    built: "Fixed text, while risk % becomes your own setting in 3R-ii-a.",
    options: "Keep the text · Point the rule at your risk setting.",
    see: [{ label: "SLQ Execution & Risk", href: "/lab/next/models/slq/rules" }],
  },
  {
    q: "Discipline for a model with no graded sections",
    built: "Shows \"—\": Discipline is the mean of graded-section pass rates.",
    options: "Keep \"—\" with a note · Use rules met ÷ applicable rules.",
    see: [{ label: "New model (blank)", href: "/lab/next/models/new" }],
  },
  {
    q: "The rule cost figure",
    built: "Cost of missing = (average net R when missed − when kept) × misses; when missing did better it says \"Outperformed when missed\".",
    options: "Approve · Use the clean-trade baseline of mistake cost instead · Other wording.",
    see: [{ label: "SLQ rules, Cost of missing column", href: "/lab/next/models/slq/rules" }],
  },
];

const code = (s: string) =>
  s.split(/(`[^`]+`)/).map((part, i) =>
    part.startsWith("`") ? (
      <code key={i} className="rounded-sm bg-raised px-1 font-mono text-[12px]">
        {part.slice(1, -1)}
      </code>
    ) : (
      part
    ),
  );

export default function DecisionsPage() {
  return (
    <main className="mx-auto flex w-full max-w-4xl flex-1 flex-col gap-8 px-6 py-10">
      <header className="flex items-center justify-between">
        <Logo />
        <ThemeToggle />
      </header>
      <div className="flex flex-col gap-2">
        <Link href="/lab" className="type-label text-muted-foreground hover:text-foreground">
          Design lab
        </Link>
        <h1 className="type-page-title">Your choices for 3R-i-b</h1>
        <p className="type-body text-muted-foreground">
          Eleven things the trading docs don&apos;t decide. Each says what is built now, the options, and where to see it.
        </p>
      </div>
      <section aria-labelledby="choices" className="flex flex-col gap-4">
        <h2 id="choices" className="sr-only">
          Choices
        </h2>
        <ol className="flex flex-col gap-4">
          {CHOICES.map((c, i) => (
            <li key={c.q} className="card-surface flex flex-col gap-2 p-5">
              <p className="type-card-title">
                {i + 1}. {code(c.q)}
              </p>
              <p className="type-body">
                <span className="text-muted-foreground">Built: </span>
                {code(c.built)}
              </p>
              <p className="type-body">
                <span className="text-muted-foreground">Options: </span>
                {code(c.options)}
              </p>
              <p className="flex flex-wrap gap-3 type-label">
                {c.see.map((s) => (
                  <Link key={s.href + s.label} href={s.href as Route} className="text-foreground underline underline-offset-4">
                    See: {s.label}
                  </Link>
                ))}
              </p>
            </li>
          ))}
        </ol>
      </section>
    </main>
  );
}
