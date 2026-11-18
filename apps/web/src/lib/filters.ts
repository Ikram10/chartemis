import { create } from "zustand";

/**
 * Global filters (design-direction §2.1): one selection shared by the Filters panel, the
 * "N filters" chip and the removable chips under the header. An option is "Group:Value"; a range
 * bound is "Group ≥ value" or "Group ≤ value".
 */
interface FilterState {
  readonly selected: readonly string[];
  toggle: (key: string, on: boolean) => void;
  /** Sets or clears one bound of a range group. */
  setBound: (group: string, bound: "min" | "max", value: string) => void;
  remove: (key: string) => void;
  clear: () => void;
}

export const boundKey = (group: string, bound: "min" | "max", value: string) => `${group} ${bound === "min" ? "≥" : "≤"} ${value}`;
const boundPrefix = (group: string, bound: "min" | "max") => `${group} ${bound === "min" ? "≥" : "≤"} `;

export const useFilters = create<FilterState>((set) => ({
  selected: [],
  toggle: (key, on) =>
    set((s) => ({ selected: on ? (s.selected.includes(key) ? s.selected : [...s.selected, key]) : s.selected.filter((k) => k !== key) })),
  setBound: (group, bound, value) =>
    set((s) => {
      const rest = s.selected.filter((k) => !k.startsWith(boundPrefix(group, bound)));
      return { selected: value.trim() === "" ? rest : [...rest, boundKey(group, bound, value.trim())] };
    }),
  remove: (key) => set((s) => ({ selected: s.selected.filter((k) => k !== key) })),
  clear: () => set({ selected: [] }),
}));

/** "Side:Long" → "Side: Long"; range bounds are already readable. */
export const chipLabel = (key: string) => key.replace(/^([^:≥≤]+):/, "$1: ");
