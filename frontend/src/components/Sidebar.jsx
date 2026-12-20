import { NavLink, useNavigate } from "react-router-dom";
import { BarChart3, Inbox, LogOut, ScrollText, Users } from "lucide-react";
import { getUser, clearAuth } from "../auth";
import { LogoMark } from "../ui/Logo";
import { Avatar, cx } from "../ui/primitives";
import { ROLE } from "../ui/tokens";

const NAV = [
  { to: "/tickets", label: "Inbox", icon: Inbox, roles: ["specialist", "senior", "admin"] },
  { to: "/analytics", label: "Analytics", icon: BarChart3, roles: ["senior", "admin"] },
  { to: "/personas", label: "Personas", icon: ScrollText, roles: ["senior", "admin"] },
  { to: "/users", label: "Team", icon: Users, roles: ["admin"] },
];

// A floating glass sidebar, like the ones in macOS: blue symbols, a soft grey selection.
export default function Sidebar() {
  const user = getUser();
  const navigate = useNavigate();
  const role = ROLE[user?.role] || ROLE.specialist;

  function handleLogout() {
    clearAuth();
    navigate("/login");
  }

  return (
    <aside className="glass relative z-10 flex w-[64px] shrink-0 flex-col rounded-[22px] lg:w-[232px]">
      {/* Brand */}
      <div className="flex h-[68px] items-center gap-2.5 px-3.5 lg:px-4">
        <LogoMark className="h-9 w-9" />
        <p className="hidden text-[15px] font-semibold tracking-[-0.015em] text-zinc-900 lg:block">SupportTriangle</p>
      </div>

      {/* Navigation */}
      <nav className="flex-1 space-y-0.5 px-2.5">
        <p className="hidden px-2.5 pb-1.5 text-[11px] font-semibold text-zinc-400 lg:block">Workspace</p>
        {NAV.filter((item) => item.roles.includes(user?.role)).map(({ to, label, icon: Icon }) => (
          <NavLink
            key={to}
            to={to}
            title={label}
            className={({ isActive }) =>
              cx(
                "group flex h-9 items-center gap-2.5 rounded-[10px] px-2.5 text-[14px] transition-colors duration-150",
                "justify-center lg:justify-start",
                isActive ? "bg-black/[0.07] font-semibold text-zinc-900" : "text-zinc-700 hover:bg-black/[0.04]",
              )
            }
          >
            <Icon className="h-[18px] w-[18px] shrink-0 text-ios-blue" strokeWidth={2} />
            <span className="hidden lg:inline">{label}</span>
          </NavLink>
        ))}
      </nav>

      {/* Signed-in user */}
      <div className="p-2.5">
        <div className="flex items-center gap-2.5 rounded-[14px] p-1.5 lg:bg-white/50 lg:shadow-[0_0_0_0.5px_rgb(0_0_0/0.06)]">
          <Avatar name={user?.full_name || user?.email || "?"} size="sm" className="mx-auto lg:mx-0" />
          <div className="hidden min-w-0 flex-1 lg:block">
            <p className="truncate text-[13px] font-semibold text-zinc-900">{user?.full_name}</p>
            <p className="truncate text-[11px] text-zinc-500">
              {role.label}
              {user?.assigned_category && <span className="capitalize"> · {user.assigned_category} queue</span>}
            </p>
          </div>
          <button
            onClick={handleLogout}
            title="Sign out"
            aria-label="Sign out"
            className="hidden rounded-full p-1.5 text-zinc-400 transition-colors hover:bg-black/[0.05] hover:text-zinc-800 lg:block"
          >
            <LogOut className="h-4 w-4" />
          </button>
        </div>
        <button
          onClick={handleLogout}
          title="Sign out"
          aria-label="Sign out"
          className="mt-1 flex w-full justify-center rounded-[10px] p-2 text-zinc-400 transition-colors hover:bg-black/[0.05] hover:text-zinc-800 lg:hidden"
        >
          <LogOut className="h-4 w-4" />
        </button>
      </div>
    </aside>
  );
}
