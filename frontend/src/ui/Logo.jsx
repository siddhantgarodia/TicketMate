import { useId } from "react";
import { cx } from "./primitives";

// The app icon: a blue squircle with a soft top sheen and a white triangle, drawn like an Apple app icon.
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
      <path d="M20 11.2 29.6 27.6H10.4z" fill="#fff" stroke="#fff" strokeWidth="3.2" strokeLinejoin="round" />
      <circle cx="20" cy="22.3" r="2.6" fill="#1F86FF" />
    </svg>
  );
}

export default function Logo({ className, subtitle }) {
  return (
    <div className={cx("flex items-center gap-2.5", className)}>
      <LogoMark />
      <div className="leading-tight">
        <p className="text-[15px] font-semibold tracking-[-0.015em] text-zinc-900">SupportTriangle</p>
        {subtitle && <p className="text-2xs text-zinc-500">{subtitle}</p>}
      </div>
    </div>
  );
}
