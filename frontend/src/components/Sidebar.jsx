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

export default function Sidebar() {
  const user = getUser();
  const navigate = useNavigate();
  const role = ROLE[user?.role] || ROLE.specialist;

  function handleLogout() {
    clearAuth();
    navigate("/login");
  }

  return (
    <aside className="flex w-[68px] shrink-0 flex-col border-r border-zinc-200/80 bg-white lg:w-[244px]">
      {/* Brand */}
      <div className="flex h-16 items-center gap-2.5 px-4 lg:px-5">
        <LogoMark className="h-8 w-8" />
        <div className="hidden leading-tight lg:block">
          <p className="text-[15px] font-semibold tracking-[-0.01em] text-zinc-900">SupportTriangle</p>
          <p className="text-2xs text-zinc-500">Support workspace</p>
        </div>
      </div>

      {/* Navigation */}
      <nav className="flex-1 space-y-0.5 px-3 pt-3">
        <p className="eyebrow hidden px-2 pb-2 lg:block">Workspace</p>
        {NAV.filter((item) => item.roles.includes(user?.role)).map(({ to, label, icon: Icon }) => (
          <NavLink
            key={to}
            to={to}
            title={label}
            className={({ isActive }) =>
              cx(
                "group relative flex h-9 items-center gap-2.5 rounded-lg px-2.5 text-[13px] font-medium transition-colors duration-150",
                "justify-center lg:justify-start",
                isActive ? "bg-zinc-100 text-zinc-900" : "text-zinc-500 hover:bg-zinc-50 hover:text-zinc-900",
              )
            }
          >
            {({ isActive }) => (
              <>
                <span
                  className={cx(
                    "absolute -left-3 top-1/2 h-5 w-[3px] -translate-y-1/2 rounded-r-full bg-brand-500 transition-all duration-300 ease-out-expo",
                    isActive ? "opacity-100 scale-y-100" : "opacity-0 scale-y-50",
                  )}
                />
                <Icon
                  className={cx("h-[18px] w-[18px] shrink-0 transition-colors", isActive ? "text-brand-600" : "text-zinc-400 group-hover:text-zinc-600")}
                  strokeWidth={2}
                />
                <span className="hidden lg:inline">{label}</span>
              </>
            )}
          </NavLink>
        ))}
      </nav>

      {/* Signed-in user */}
      <div className="border-t border-zinc-100 p-3">
        <div className="flex items-center gap-2.5 rounded-xl p-1.5 lg:p-2">
          <Avatar name={user?.full_name || user?.email || "?"} size="sm" className="mx-auto lg:mx-0" />
          <div className="hidden min-w-0 flex-1 lg:block">
            <p className="truncate text-[13px] font-medium text-zinc-900">{user?.full_name}</p>
            <div className="mt-0.5 flex items-center gap-1.5">
              <span className={cx("rounded px-1.5 py-px text-[10px] font-semibold ring-1 ring-inset", role.chip)}>{role.label}</span>
              {user?.assigned_category && <span className="truncate text-2xs capitalize text-zinc-500">{user.assigned_category} queue</span>}
            </div>
          </div>
          <button
            onClick={handleLogout}
            title="Sign out"
            aria-label="Sign out"
            className="hidden rounded-lg p-1.5 text-zinc-400 transition-colors hover:bg-zinc-100 hover:text-zinc-700 lg:block"
          >
            <LogOut className="h-4 w-4" />
          </button>
        </div>
        <button
          onClick={handleLogout}
          title="Sign out"
          aria-label="Sign out"
          className="mt-1 flex w-full justify-center rounded-lg p-2 text-zinc-400 transition-colors hover:bg-zinc-100 hover:text-zinc-700 lg:hidden"
        >
          <LogOut className="h-4 w-4" />
        </button>
      </div>
    </aside>
  );
}
