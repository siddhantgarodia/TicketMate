import { useId } from "react";
import { cx } from "./primitives";

// The app icon: a blue squircle with a soft top sheen and a white, slightly tilted ticket, drawn like an Apple app icon.
export function LogoMark({ className = "h-8 w-8" }) {
  const id = useId().replace(/:/g, "");
  return (
    <svg viewBox="0 0 40 40" className={cx("shrink-0 drop-shadow-[0_2px_4px_rgb(0_80_200/0.25)]", className)} aria-hidden>
      <defs>
        <linearGradient id={`${id}bg`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#5AB8FF" />
          <stop offset="1" stopColor="#0066F5" />
        </linearGradient>
        <linearGradient id={`${id}sheen`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#fff" stopOpacity="0.32" />
          <stop offset="0.55" stopColor="#fff" stopOpacity="0" />
        </linearGradient>
      </defs>
      <rect width="40" height="40" rx="9.5" fill={`url(#${id}bg)`} />
      <rect width="40" height="40" rx="9.5" fill={`url(#${id}sheen)`} />
      <rect x="0.5" y="0.5" width="39" height="39" rx="9" fill="none" stroke="#fff" strokeOpacity="0.25" />
      <g transform="rotate(-14 20 20)">
        <path d="M11.6 13.2H28.4A2.4 2.4 0 0 1 30.8 15.6V17.5A2.5 2.5 0 0 0 30.8 22.5V24.4A2.4 2.4 0 0 1 28.4 26.8H11.6A2.4 2.4 0 0 1 9.2 24.4V22.5A2.5 2.5 0 0 0 9.2 17.5V15.6A2.4 2.4 0 0 1 11.6 13.2Z" fill="#fff" />
        <path d="M24.4 15.6V24.4" stroke="#1F86FF" strokeWidth="1.5" strokeLinecap="round" strokeDasharray="0.1 2.8" />
      </g>
    </svg>
  );
}

export default function Logo({ className, subtitle }) {
  return (
    <div className={cx("flex items-center gap-2.5", className)}>
      <LogoMark />
      <div className="leading-tight">
        <p className="text-[15px] font-semibold tracking-[-0.015em] text-zinc-900">TicketMate</p>
        {subtitle && <p className="text-2xs text-zinc-500">{subtitle}</p>}
      </div>
    </div>
  );
}
