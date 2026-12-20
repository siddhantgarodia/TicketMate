import { useEffect, useRef } from "react";
import { Outlet, useLocation } from "react-router-dom";
import Sidebar from "./Sidebar";

export default function AppLayout() {
  const { pathname } = useLocation();
  const main = useRef(null);
  const fullBleed = pathname.startsWith("/tickets");

  // Each page opens at its top, not at the scroll position of the page before.
  useEffect(() => {
    if (main.current) main.current.scrollTop = 0;
  }, [pathname]);

  return (
    <div className="relative flex h-screen gap-2.5 overflow-hidden p-2.5">
      {/* The desktop the glass panels float on */}
      <div className="wallpaper pointer-events-none fixed inset-0 -z-10" aria-hidden />
      <Sidebar />
      <main ref={main} className={fullBleed ? "relative min-w-0 flex-1 overflow-hidden" : "relative min-w-0 flex-1 overflow-y-auto rounded-[22px]"}>
        {/* Keyed on the route so each page eases in */}
        <div key={pathname} className={fullBleed ? "h-full animate-fade-in" : "mx-auto max-w-6xl px-4 pb-12 pt-8 lg:px-8 animate-fade-in"}>
          <Outlet />
        </div>
      </main>
    </div>
  );
}
