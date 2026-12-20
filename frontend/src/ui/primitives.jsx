import { forwardRef, useEffect, useLayoutEffect, useRef, useState } from "react";
import { Loader2 } from "lucide-react";

export const cx = (...parts) => parts.filter(Boolean).join(" ");

/* ---------- Button ---------- */

const VARIANTS = {
  primary:
    "bg-brand-600 text-white shadow-[0_1px_2px_rgb(16_24_40/0.12),inset_0_1px_0_rgb(255_255_255/0.16)] hover:bg-brand-700 disabled:bg-zinc-100 disabled:text-zinc-400 disabled:shadow-none",
  success:
    "bg-emerald-600 text-white shadow-[0_1px_2px_rgb(16_24_40/0.12),inset_0_1px_0_rgb(255_255_255/0.16)] hover:bg-emerald-700 disabled:bg-zinc-100 disabled:text-zinc-400 disabled:shadow-none",
  dark: "bg-zinc-900 text-white shadow-xs hover:bg-zinc-800 disabled:bg-zinc-100 disabled:text-zinc-400",
  secondary:
    "bg-white text-zinc-700 border border-zinc-200 shadow-xs hover:bg-zinc-50 hover:border-zinc-300 hover:text-zinc-900 disabled:text-zinc-400 disabled:bg-white",
  ghost: "text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900 disabled:text-zinc-300",
  danger: "bg-white text-rose-600 border border-rose-200 shadow-xs hover:bg-rose-50 hover:border-rose-300 disabled:text-zinc-400 disabled:border-zinc-200",
};
const SIZES = {
  xs: "h-7 px-2.5 text-xs gap-1.5 rounded-md",
  sm: "h-8 px-3 text-[13px] gap-1.5 rounded-lg",
  md: "h-9 px-3.5 text-sm gap-2 rounded-lg",
  lg: "h-11 px-5 text-sm gap-2 rounded-xl",
};

export const Button = forwardRef(function Button(
  { variant = "secondary", size = "md", icon: Icon, iconRight: IconRight, loading, className, children, ...rest },
  ref,
) {
  return (
    <button
      ref={ref}
      className={cx(
        "relative inline-flex select-none items-center justify-center font-medium whitespace-nowrap",
        "transition-[background-color,border-color,color,box-shadow,transform] duration-150 ease-out",
        "active:scale-[0.98] disabled:cursor-not-allowed disabled:active:scale-100",
        VARIANTS[variant], SIZES[size], className,
      )}
      {...rest}
    >
      {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : Icon ? <Icon className="h-4 w-4 shrink-0" strokeWidth={2} /> : null}
      {children}
      {IconRight && !loading && <IconRight className="h-4 w-4 shrink-0 opacity-70" strokeWidth={2} />}
    </button>
  );
});

export function IconButton({ icon: Icon, label, className, ...rest }) {
  return (
    <button
      aria-label={label}
      title={label}
      className={cx(
        "inline-flex h-8 w-8 items-center justify-center rounded-lg text-zinc-500 transition-colors duration-150",
        "hover:bg-zinc-100 hover:text-zinc-900 active:scale-95",
        className,
      )}
      {...rest}
    >
      <Icon className="h-4 w-4" strokeWidth={2} />
    </button>
  );
}

/* ---------- Badges ---------- */

export function Badge({ className, children, icon: Icon, spin }) {
  return (
    <span className={cx("inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-2xs font-medium ring-1 ring-inset", className)}>
      {Icon && <Icon className={cx("h-3 w-3", spin && "animate-spin")} strokeWidth={2.25} />}
      {children}
    </span>
  );
}

export function LiveDot({ className = "bg-brand-500" }) {
  return (
    <span className="relative inline-flex h-2 w-2">
      <span className={cx("absolute inset-0 rounded-full animate-ping-soft", className)} />
      <span className={cx("relative inline-flex h-2 w-2 rounded-full", className)} />
    </span>
  );
}

export function Kbd({ children }) {
  return <kbd className="kbd">{children}</kbd>;
}

/* ---------- Layout ---------- */

export function PageHeader({ title, description, actions, eyebrow }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4 animate-fade-up">
      <div className="min-w-0">
        {eyebrow && <p className="eyebrow mb-1.5">{eyebrow}</p>}
        <h1 className="text-[22px] font-semibold tracking-[-0.02em] text-zinc-900">{title}</h1>
        {description && <p className="mt-1 max-w-2xl text-sm text-zinc-500">{description}</p>}
      </div>
      {actions && <div className="flex items-center gap-2">{actions}</div>}
    </div>
  );
}

export function Card({ className, children, ...rest }) {
  return <div className={cx("card", className)} {...rest}>{children}</div>;
}

export function CardHeader({ title, description, icon: Icon, right, className }) {
  return (
    <div className={cx("flex items-start justify-between gap-3", className)}>
      <div className="flex min-w-0 items-start gap-2.5">
        {Icon && (
          <span className="mt-0.5 inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-zinc-50 text-zinc-500 ring-1 ring-inset ring-zinc-200/80">
            <Icon className="h-3.5 w-3.5" strokeWidth={2} />
          </span>
        )}
        <div className="min-w-0">
          <h3 className="text-sm font-semibold text-zinc-900">{title}</h3>
          {description && <p className="mt-0.5 text-xs leading-relaxed text-zinc-500">{description}</p>}
        </div>
      </div>
      {right}
    </div>
  );
}

export function Skeleton({ className }) {
  return <div className={cx("skeleton", className)} />;
}

export function EmptyState({ icon: Icon, title, children, action, className }) {
  return (
    <div className={cx("flex flex-col items-center justify-center px-6 py-12 text-center animate-fade-in", className)}>
      {Icon && (
        <div className="relative mb-4">
          <div className="absolute inset-0 rounded-2xl bg-brand-500/10 blur-xl" />
          <div className="relative flex h-12 w-12 items-center justify-center rounded-2xl bg-white text-zinc-400 shadow-raised ring-1 ring-zinc-200/80">
            <Icon className="h-5 w-5" strokeWidth={1.75} />
          </div>
        </div>
      )}
      <p className="text-sm font-medium text-zinc-800">{title}</p>
      {children && <p className="mt-1 max-w-xs text-xs leading-relaxed text-zinc-500">{children}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

/* ---------- Avatar ---------- */

const AVATAR_TONES = [
  "from-sky-400 to-blue-600", "from-violet-400 to-purple-600", "from-emerald-400 to-teal-600",
  "from-amber-400 to-orange-600", "from-rose-400 to-pink-600", "from-indigo-400 to-brand-700",
];

export function Avatar({ name = "?", size = "md", className }) {
  const initials = name.split(/\s+/).filter(Boolean).map((n) => n[0]).slice(0, 2).join("").toUpperCase() || "?";
  let h = 0;
  for (const ch of name) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  const sizes = { sm: "h-7 w-7 text-[11px]", md: "h-9 w-9 text-xs", lg: "h-11 w-11 text-sm" };
  return (
    <div
      className={cx(
        "inline-flex shrink-0 select-none items-center justify-center rounded-full bg-gradient-to-br font-semibold text-white",
        "shadow-[inset_0_1px_0_rgb(255_255_255/0.25)] ring-2 ring-white",
        AVATAR_TONES[h % AVATAR_TONES.length], sizes[size], className,
      )}
      aria-hidden
    >
      {initials}
    </div>
  );
}

/* ---------- Numbers and progress ---------- */

// Counts up to the value on first paint and eases between values afterwards.
// Large standalone numbers keep proportional figures; pass tabular for numbers that line up in columns.
export function AnimatedNumber({ value, decimals = 0, prefix = "", suffix = "", duration = 700, tabular = false }) {
  const [shown, setShown] = useState(0);
  const from = useRef(0);
  useEffect(() => {
    const target = Number(value) || 0;
    const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    if (reduce) {
      setShown(target);
      from.current = target;
      return;
    }
    const start = performance.now();
    const origin = from.current;
    let raf;
    const tick = (now) => {
      const t = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - t, 4);
      setShown(origin + (target - origin) * eased);
      if (t < 1) raf = requestAnimationFrame(tick);
      else from.current = target;
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [value, duration]);
  return (
    <span className={tabular ? "tabular" : undefined}>
      {prefix}
      {shown.toLocaleString("en-US", { minimumFractionDigits: decimals, maximumFractionDigits: decimals })}
      {suffix}
    </span>
  );
}

export function ProgressBar({ value, max = 100, tone = "bg-brand-500", color, className, delay = 0 }) {
  const [w, setW] = useState(0);
  const pct = max ? Math.max(0, Math.min(100, (100 * value) / max)) : 0;
  useEffect(() => {
    const t = setTimeout(() => setW(pct), 40 + delay);
    return () => clearTimeout(t);
  }, [pct, delay]);
  return (
    <div className={cx("h-1.5 w-full overflow-hidden rounded-full bg-zinc-100", className)}>
      <div className={cx("h-full rounded-full transition-[width] duration-700 ease-out-expo", !color && tone)} style={{ width: `${w}%`, background: color }} />
    </div>
  );
}

/* ---------- Segmented control with a sliding indicator ---------- */

export function SegmentedControl({ options, value, onChange, size = "md", className }) {
  const refs = useRef({});
  const [pill, setPill] = useState(null);
  useLayoutEffect(() => {
    const el = refs.current[value];
    if (el) setPill({ left: el.offsetLeft, width: el.offsetWidth });
  }, [value, options.length]);
  const pad = size === "sm" ? "h-7 px-2.5 text-xs" : "h-8 px-3 text-[13px]";
  return (
    <div role="tablist" className={cx("relative inline-flex rounded-lg bg-zinc-100/80 p-0.5 ring-1 ring-inset ring-zinc-200/70", className)}>
      {pill && (
        <span
          className="absolute top-0.5 bottom-0.5 rounded-md bg-white shadow-[0_1px_2px_rgb(16_24_40/0.08),0_0_0_1px_rgb(16_24_40/0.04)] transition-all duration-300 ease-out-expo"
          style={{ left: pill.left, width: pill.width }}
        />
      )}
      {options.map((o) => (
        <button
          key={o.value}
          ref={(el) => (refs.current[o.value] = el)}
          role="tab"
          aria-selected={value === o.value}
          onClick={() => onChange(o.value)}
          className={cx(
            "relative z-10 inline-flex items-center gap-1.5 rounded-md font-medium transition-colors duration-150",
            pad, value === o.value ? "text-zinc-900" : "text-zinc-500 hover:text-zinc-800",
          )}
        >
          {o.label}
          {o.count != null && (
            <span className={cx("tabular rounded px-1 text-[10px] font-semibold", value === o.value ? "bg-zinc-100 text-zinc-700" : "text-zinc-400")}>
              {o.count}
            </span>
          )}
        </button>
      ))}
    </div>
  );
}

/* ---------- Form controls ---------- */

export function Field({ label, hint, error, children, className }) {
  return (
    <label className={cx("block", className)}>
      {label && <span className="mb-1.5 block text-xs font-medium text-zinc-700">{label}</span>}
      {children}
      {hint && !error && <span className="mt-1 block text-2xs text-zinc-500">{hint}</span>}
      {error && <span className="mt-1 block text-2xs text-rose-600">{error}</span>}
    </label>
  );
}

export function Switch({ checked, onChange, disabled, label }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={cx(
        "relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors duration-200 ease-out",
        checked ? "bg-emerald-500" : "bg-zinc-200", disabled && "cursor-not-allowed opacity-50",
      )}
    >
      <span
        className={cx(
          "inline-block h-4 w-4 rounded-full bg-white shadow-[0_1px_3px_rgb(16_24_40/0.25)] transition-transform duration-200 ease-spring",
          checked ? "translate-x-[18px]" : "translate-x-0.5",
        )}
      />
    </button>
  );
}

export function Callout({ tone = "info", icon: Icon, title, children, className }) {
  const tones = {
    info: "bg-brand-50/70 text-brand-900 ring-brand-600/10 [&_svg]:text-brand-500",
    warn: "bg-amber-50 text-amber-900 ring-amber-600/15 [&_svg]:text-amber-500",
    danger: "bg-rose-50 text-rose-900 ring-rose-600/15 [&_svg]:text-rose-500",
    success: "bg-emerald-50 text-emerald-900 ring-emerald-600/15 [&_svg]:text-emerald-500",
    neutral: "bg-zinc-50 text-zinc-700 ring-zinc-500/10 [&_svg]:text-zinc-400",
  };
  return (
    <div className={cx("flex gap-2.5 rounded-xl px-3.5 py-3 text-xs leading-relaxed ring-1 ring-inset animate-fade-up", tones[tone], className)}>
      {Icon && <Icon className="mt-px h-4 w-4 shrink-0" strokeWidth={2} />}
      <div className="min-w-0">
        {title && <p className="mb-0.5 font-semibold">{title}</p>}
        {children}
      </div>
    </div>
  );
}
