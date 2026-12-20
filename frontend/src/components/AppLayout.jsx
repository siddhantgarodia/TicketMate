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
    <div className="flex h-screen overflow-hidden bg-canvas">
      <Sidebar />
      <main ref={main} className="relative min-w-0 flex-1 overflow-y-auto">
        {/* Keyed on the route so each page eases in */}
        <div key={pathname} className={fullBleed ? "h-full animate-fade-in" : "mx-auto max-w-6xl px-6 py-8 lg:px-10 animate-fade-in"}>
          <Outlet />
        </div>
      </main>
    </div>
  );
}
