import type { Page } from "@playwright/test";

/**
 * Controls whose own drawing answers for a neighbour: just inside each edge of the drawn box, the tap goes to
 * another control that isn't drawn there, because its larger tap area lies over this one (Codex, #270).
 */
export async function stolenTaps(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const CONTROL = "a[href], button, input:not([type=hidden]), select, textarea, summary, [role=button], [role=tab], [role=radio], [role=checkbox], [role=switch], [role=combobox]";
    const nameOf = (el: Element) => `${el.tagName.toLowerCase()} "${(el.getAttribute("aria-label") ?? (el as HTMLElement).innerText ?? "").trim().replace(/\s+/g, " ").slice(0, 40)}"`;
    const out: string[] = [];
    for (const el of document.querySelectorAll<HTMLElement>(CONTROL)) {
      if (el.matches(".sr-only, :disabled, [aria-disabled=true], [aria-hidden=true]") || el.closest("[inert], [aria-hidden=true]") || !el.checkVisibility({ visibilityProperty: true })) continue;
      el.scrollIntoView({ block: "center", inline: "center" });
      const r = el.getBoundingClientRect();
      if (r.width < 6 || r.height < 6 || getComputedStyle(el).display === "inline") continue;
      const [x, y] = [r.x + r.width / 2, r.y + r.height / 2];
      for (const [side, px, py] of [["left", r.left + 2, y], ["right", r.right - 2, y], ["top", x, r.top + 2], ["bottom", x, r.bottom - 2]] as const) {
        const at = document.elementFromPoint(px, py)?.closest(CONTROL);
        if (!at || el.contains(at) || at.contains(el)) continue;
        const b = at.getBoundingClientRect();
        if (px >= b.left && px <= b.right && py >= b.top && py <= b.bottom) continue;
        out.push(`${side} of ${nameOf(el)} answers for ${nameOf(at)}`);
      }
    }
    window.scrollTo(0, 0);
    return out;
  });
}

/**
 * Controls a thumb would miss: those that don't answer at `reach` px from their middle, up, down, left and
 * right (21px by default, so 42px or more, allowing for rounding). A grid of days says data-dense and is left out. A tap area may be larger than the drawing. Links inside a
 * sentence are left out, as WCAG 2.5.8 does; so is anything covered, hidden, off to the side or switched off.
 */
export async function smallTaps(page: Page, reach = 21): Promise<string[]> {
  return page.evaluate((reach) => {
    const out: string[] = [];
    const hits = (el: Element, x: number, y: number) => {
      const at = document.elementFromPoint(x, y);
      if (!at) return true;
      if (el.contains(at)) return true;
      const label = at.closest("label");
      return Boolean(label && (label.contains(el) || (el as HTMLInputElement).labels?.length && [...(el as HTMLInputElement).labels!].includes(label)));
    };
    const all = [...document.querySelectorAll<HTMLElement>("a[href], button, input:not([type=hidden]), select, textarea, summary, [role=button], [role=tab], [role=radio], [role=checkbox], [role=switch], [role=combobox]")];
    for (const el of all) {
      if (el.matches(":disabled, [aria-disabled=true], [aria-hidden=true]") || el.closest("[inert], [aria-hidden=true], [data-dense]")) continue;
      el.scrollIntoView({ block: "center", inline: "center" });
      const r = el.getBoundingClientRect();
      if (r.width < 2 || r.height < 2) continue;
      const [x, y] = [r.x + r.width / 2, r.y + r.height / 2];
      if (x < 0 || y < 0 || x > innerWidth || y > innerHeight || !el.contains(document.elementFromPoint(x, y))) continue;
      // A box inside its label is tapped through the label.
      const label = el.closest("label")?.getBoundingClientRect();
      if (label && label.width >= 2 * reach && label.height >= 2 * reach) continue;
      const parent = el.parentElement!;
      if (el.matches("a") && getComputedStyle(el).display === "inline" && [...parent.childNodes].some((n) => n.nodeType === 3 && n.textContent!.trim())) continue;
      const wide = hits(el, Math.max(1, x - reach), y) && hits(el, Math.min(innerWidth - 1, x + reach), y);
      const tall = hits(el, x, y - reach) && hits(el, x, y + reach);
      if (!wide || !tall) out.push(`${el.tagName.toLowerCase()} "${(el.getAttribute("aria-label") ?? el.innerText ?? "").trim().replace(/\s+/g, " ").slice(0, 40)}" ${Math.round(r.width)}x${Math.round(r.height)}${wide ? "" : " narrow"}${tall ? "" : " short"}`);
    }
    window.scrollTo(0, 0);
    return out;
  }, reach);
}
