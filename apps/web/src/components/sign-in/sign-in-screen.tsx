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

const FIELD = stars(140, 23);

/**
 * The bow as a constellation: the star points of BowGlyph's limbs, string and arrow, on a
 * 24-unit grid scaled up. Lines join them in drawing order.
 */
const BOW_POINTS = {
  limbTop: [8, 2.5],
  limbUpper: [9.5, 5.2],
  grip: [16.4, 12],
  limbLower: [9.5, 18.8],
  limbBottom: [8, 21.5],
  nock: [5.5, 12],
  arrowMid: [13, 12],
  arrowTip: [22, 12],
} as const;
const BOW_LINES: readonly (readonly (keyof typeof BOW_POINTS)[])[] = [
  ["limbTop", "limbUpper", "grip", "limbLower", "limbBottom"],
  ["limbTop", "nock", "limbBottom"],
  ["nock", "arrowMid", "arrowTip"],
];

function Constellation() {
  const scale = 18;
  const p = (k: keyof typeof BOW_POINTS) => BOW_POINTS[k].map((v) => v * scale) as [number, number];
  return (
    <svg viewBox="0 0 440 440" aria-hidden className="constellation-drift h-auto w-[min(70vw,440px)] text-bronze">
      {BOW_LINES.map((line, i) => (
        <polyline key={i} points={line.map((k) => p(k).join(",")).join(" ")} fill="none" stroke="currentColor" strokeWidth={1} strokeOpacity={0.55} strokeDasharray={i === 1 ? "3 5" : undefined} />
      ))}
      {(Object.keys(BOW_POINTS) as (keyof typeof BOW_POINTS)[]).map((k) => {
        const [cx, cy] = p(k);
        return (
          <g key={k}>
            <circle cx={cx} cy={cy} r={7} fill="currentColor" opacity={0.12} />
            <circle cx={cx} cy={cy} r={2.4} className="fill-foreground" />
          </g>
        );
      })}
    </svg>
  );
}

/**
 * Sign-in (design-direction §6, §2.12): full-bleed night sky, a constellation forming a bow, the
 * Cinzel headline in its one home, and a single Google button (the one gold action). The same
 * screen serves the lab and the real /sign-in; the action slot carries the working button there.
 */
export function SignInScreen({ action, note }: { action: ReactNode; note?: ReactNode }) {
  return (
    <main className="relative isolate flex min-h-screen flex-1 items-center justify-center overflow-hidden px-6 py-16">
      <svg aria-hidden viewBox="0 0 1600 1000" preserveAspectRatio="xMidYMid slice" className="absolute inset-0 -z-10 h-full w-full">
        {FIELD.map((s, i) => (
          <circle key={i} cx={s.cx} cy={s.cy} r={s.r} className="fill-foreground" opacity={s.o} />
        ))}
      </svg>
      <div className="absolute top-4 right-6">
        <ThemeToggle />
      </div>
      <div className="flex w-full max-w-4xl flex-col items-center gap-10 md:flex-row md:justify-between">
        <Constellation />
        <div className="flex w-full max-w-sm flex-col items-center gap-8 text-center md:items-start md:text-left">
          <Logo size={32} />
          <h1 className="font-display text-[34px] leading-[42px] font-semibold tracking-[0.03em]">The anatomy of a perfect trade.</h1>
          <div className="flex w-full flex-col gap-4">{action}</div>
          {note}
        </div>
      </div>
    </main>
  );
}
