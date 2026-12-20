import { cx } from "./primitives";

export function LogoMark({ className = "h-8 w-8" }) {
  return (
    <svg viewBox="0 0 32 32" className={cx("shrink-0", className)} aria-hidden>
      <defs>
        <linearGradient id="st-g" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#6366f1" />
          <stop offset="1" stopColor="#8b5cf6" />
        </linearGradient>
      </defs>
      <rect width="32" height="32" rx="8" fill="url(#st-g)" />
      <rect width="32" height="16" rx="8" fill="white" opacity="0.08" />
      <path d="M16 8.5 24.5 23h-17z" fill="none" stroke="#fff" strokeWidth="2.4" strokeLinejoin="round" />
      <circle cx="16" cy="18.2" r="1.9" fill="#fff" />
    </svg>
  );
}

export default function Logo({ className, subtitle }) {
  return (
    <div className={cx("flex items-center gap-2.5", className)}>
      <LogoMark />
      <div className="leading-tight">
        <p className="text-[15px] font-semibold tracking-[-0.01em] text-zinc-900">SupportTriangle</p>
        {subtitle && <p className="text-2xs text-zinc-500">{subtitle}</p>}
      </div>
    </div>
  );
}
