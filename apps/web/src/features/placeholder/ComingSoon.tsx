import type { NavItem } from "../../app/nav";

export function ComingSoon({ item }: { item: NavItem }) {
  return (
    <div>
      <h1 className="text-2xl font-semibold">{item.label}</h1>
      <div className="mt-6 rounded-xl border border-dashed border-night-600 bg-night-900 p-8">
        <div className="text-sm font-medium text-arrow-400">Arrives in Phase {item.phase}</div>
        <p className="mt-2 max-w-xl text-moon-500">{item.summary}</p>
      </div>
    </div>
  );
}
