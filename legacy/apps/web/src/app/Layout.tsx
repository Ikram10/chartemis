import { NavLink, Outlet } from "react-router";
import { NAV, type NavItem } from "./nav";
import { Logo } from "../components/Logo";
import { useReady, useSession } from "./session";

const GROUPS: NavItem["group"][] = ["Journal", "Playbook", "Analytics", "Practice", "System"];

export function Layout() {
  const { user } = useReady();
  const { signOutUser } = useSession();

  return (
    <div className="flex h-full">
      <aside className="flex w-60 shrink-0 flex-col border-r border-night-700 bg-night-900">
        <div className="h-16 px-5 py-4">
          <Logo className="h-8" />
        </div>
        <nav className="flex-1 overflow-y-auto px-3 pb-4">
          {GROUPS.map((g) => (
            <div key={g} className="mt-4">
              <div className="px-2 pb-1 text-[11px] font-medium uppercase tracking-wider text-moon-500">{g}</div>
              {NAV.filter((n) => n.group === g).map((n) => (
                <NavLink
                  key={n.path}
                  to={n.path}
                  end={n.path === "/"}
                  className={({ isActive }) =>
                    `flex items-center justify-between rounded-md px-2 py-1.5 text-sm ${
                      isActive ? "bg-night-700 text-moon-100" : "text-moon-500 hover:bg-night-800 hover:text-moon-100"
                    }`
                  }
                >
                  {n.label}
                  {n.phase > 0 && <span className="text-[10px] text-night-600">P{n.phase}</span>}
                </NavLink>
              ))}
            </div>
          ))}
        </nav>
        <div className="border-t border-night-700 p-3 text-xs text-moon-500">
          <div className="truncate">{user.email}</div>
          <button className="mt-1 hover:text-moon-100" onClick={() => void signOutUser()}>
            Sign out
          </button>
        </div>
      </aside>
      <main className="min-w-0 flex-1 overflow-y-auto">
        <div className="mx-auto max-w-6xl px-8 py-8">
          <Outlet />
        </div>
      </main>
    </div>
  );
}
