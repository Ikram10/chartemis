import type { ReactNode } from "react";
import { Logo } from "@/components/glyphs/logo-mark";
import { ThemeToggle } from "@/components/theme-toggle";

/** A small deterministic generator, so the star field is the same on every render (no hydration drift). */
function stars(count: number, seed: number) {
  let x = seed;
  const next = () => {
    x = (x * 1664525 + 1013904223) % 4294967296;
    return x / 4294967296;
  };
  return Array.from({ length: count }, () => ({ cx: next() * 1600, cy: next() * 1000, r: 0.4 + next() * 1.1, o: 0.25 + next() * 0.5 }));
}

/** Stars are kept out of the text column (right half, middle band) so none sits inside the headline or the message. */
const FIELD = stars(170, 23).filter((s) => !(s.cx > 780 && s.cx < 1300 && s.cy > 280 && s.cy < 720));

/**
 * The bow as a constellation, on a 24-unit grid scaled up: each limb curves through two stars to
 * the grip, the string is drawn back to a deep nock, and the arrow runs from the nock to a head,
 * with fletching at the nock.
 */
const P = {
  tipTop: [8, 2],
  limbTop1: [12.5, 3.8],
  limbTop2: [15.4, 7.4],
  grip: [16.4, 12],
  limbBottom2: [15.4, 16.6],
  limbBottom1: [12.5, 20.2],
  tipBottom: [8, 22],
  nock: [3, 12],
  arrowTip: [22.5, 12],
  headUp: [20.8, 10.7],
  headDown: [20.8, 13.3],
  fletchUp: [1.6, 10.8],
  fletchDown: [1.6, 13.2],
} as const;
type Point = keyof typeof P;

/** Lines: limbs, string, arrow shaft, head and fletching. Stars mark only the bow's main points. */
const LINES: readonly { readonly path: readonly Point[]; readonly strength: number }[] = [
  { path: ["tipTop", "limbTop1", "limbTop2", "grip", "limbBottom2", "limbBottom1", "tipBottom"], strength: 0.75 },
  { path: ["tipTop", "nock", "tipBottom"], strength: 0.35 },
  { path: ["nock", "arrowTip"], strength: 0.75 },
  { path: ["headUp", "arrowTip", "headDown"], strength: 0.75 },
  { path: ["fletchUp", "nock", "fletchDown"], strength: 0.5 },
];
const STARS: readonly Point[] = ["tipTop", "limbTop1", "limbTop2", "grip", "limbBottom2", "limbBottom1", "tipBottom", "nock", "arrowTip"];

function Constellation() {
  const scale = 18;
  const at = (k: Point) => P[k].map((v) => v * scale + 8) as [number, number];
  return (
    <svg viewBox="0 0 440 440" aria-hidden className="constellation-drift h-auto w-[min(70vw,440px)] text-bronze">
      {LINES.map((line, i) => (
        <polyline key={i} points={line.path.map((k) => at(k).join(",")).join(" ")} fill="none" stroke="currentColor" strokeWidth={1.25} strokeOpacity={line.strength} strokeLinejoin="round" />
      ))}
      {STARS.map((k) => {
        const [cx, cy] = at(k);
        return (
          <g key={k}>
            <circle cx={cx} cy={cy} r={7} fill="currentColor" opacity={0.14} />
            <circle cx={cx} cy={cy} r={2.4} className="fill-foreground" />
          </g>
        );
      })}
    </svg>
  );
}

/**
 * Sign-in (design-direction §6, §2.12): full-bleed night sky in both themes (the page is pinned to
 * Midnight), a constellation forming a bow, the Cinzel headline in its one home, and a single
 * Google button (the one gold action). The same screen serves the lab and the real /sign-in.
 */
export function SignInScreen({ action }: { action: ReactNode }) {
  return (
    <main data-theme="midnight" className="relative isolate flex min-h-screen flex-1 items-center justify-center overflow-hidden bg-background px-6 py-16 text-foreground">
      <svg aria-hidden viewBox="0 0 1600 1000" preserveAspectRatio="xMidYMid slice" className="absolute inset-0 -z-10 h-full w-full">
        {FIELD.map((s, i) => (
          <circle key={i} cx={s.cx} cy={s.cy} r={s.r} className="fill-foreground" opacity={s.o} />
        ))}
      </svg>
      <div className="flex w-full max-w-4xl flex-col items-center gap-10 md:flex-row md:justify-between">
        <Constellation />
        <div className="flex w-full max-w-sm flex-col items-center gap-8 text-center md:items-start md:text-left">
          <Logo size={32} />
          <h1 className="font-display text-[34px] leading-[42px] font-semibold tracking-[0.03em]">The anatomy of a perfect trade.</h1>
          <div className="flex w-full flex-col gap-4">{action}</div>
        </div>
      </div>
      {/* After the content in the DOM, so the Google button is the first stop on Tab. The sky stays dark in both themes; the toggle sets the app's theme. */}
      <div className="absolute top-4 right-6">
        <ThemeToggle />
      </div>
    </main>
  );
}
