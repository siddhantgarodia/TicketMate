import { forwardRef, useEffect, useLayoutEffect, useRef, useState } from "react";
import { Loader2 } from "lucide-react";

export const cx = (...parts) => parts.filter(Boolean).join(" ");

/* ---------- Button: capsules, like Apple's ---------- */

const PRIMARY =
  "text-white bg-gradient-to-b from-[#2A8CFF] to-[#0071E3] shadow-[0_1px_2px_rgb(0_0_0/0.14),inset_0_1px_0_rgb(255_255_255/0.25)] hover:from-[#1A80F5] hover:to-[#0062C4]";
const VARIANTS = {
  primary: PRIMARY,
  secondary:
    "text-zinc-800 bg-white/75 shadow-[0_0_0_0.5px_rgb(0_0_0/0.12),0_1px_2px_rgb(0_0_0/0.06),inset_0_1px_0_rgb(255_255_255/0.9)] hover:bg-white",
  tinted: "text-brand-700 bg-brand-500/[0.12] hover:bg-brand-500/[0.18]",
  ghost: "text-zinc-600 hover:bg-black/[0.05] hover:text-zinc-900",
  plain: "text-brand-600 hover:text-brand-700 hover:bg-brand-500/[0.08]",
  danger: "text-ink-red bg-ios-red/10 hover:bg-ios-red/15",
};
const SIZES = {
  xs: "h-7 px-3 text-[12px] gap-1",
  sm: "h-8 px-3.5 text-[13px] gap-1.5",
  md: "h-9 px-4 text-[13px] gap-1.5",
  lg: "h-11 px-6 text-[15px] gap-2",
};

export const Button = forwardRef(function Button(
  { variant = "secondary", size = "md", icon: Icon, iconRight: IconRight, loading, className, children, ...rest },
  ref,
) {
  return (
    <button
      ref={ref}
      className={cx(
        "relative inline-flex select-none items-center justify-center whitespace-nowrap rounded-full font-medium",
        "transition-[background-color,color,box-shadow,transform,opacity] duration-150 ease-out",
        "active:scale-[0.97] disabled:pointer-events-none disabled:opacity-40",
        VARIANTS[variant] || VARIANTS.secondary, SIZES[size], className,
      )}
      {...rest}
    >
      {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : Icon ? <Icon className="h-[15px] w-[15px] shrink-0" strokeWidth={2.1} /> : null}
      {children}
      {IconRight && !loading && <IconRight className="h-[15px] w-[15px] shrink-0 opacity-70" strokeWidth={2.1} />}
    </button>
  );
});

export function IconButton({ icon: Icon, label, className, ...rest }) {
  return (
    <button
      aria-label={label}
      title={label}
      className={cx(
        "inline-flex h-8 w-8 items-center justify-center rounded-full text-zinc-500 transition-colors duration-150",
        "hover:bg-black/[0.05] hover:text-zinc-900 active:scale-95",
        className,
      )}
      {...rest}
    >
      <Icon className="h-[17px] w-[17px]" strokeWidth={1.9} />
    </button>
  );
}

/* ---------- Badges: soft tinted capsules ---------- */

export function Badge({ className, children, icon: Icon, spin }) {
  return (
    <span className={cx("inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2 py-[3px] text-[11px] font-medium leading-none", className)}>
      {Icon && <Icon className={cx("h-3 w-3", spin && "animate-spin")} strokeWidth={2.3} />}
      {children}
    </span>
  );
}

export function LiveDot({ className = "bg-ios-blue" }) {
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

export function PageHeader({ title, description, actions }) {
  return (
    <div className="mb-7 flex flex-wrap items-end justify-between gap-4 animate-fade-up">
      <div className="min-w-0">
        <h1 className="font-display text-[30px] font-bold leading-tight tracking-[-0.028em] text-zinc-900">{title}</h1>
        {description && <p className="mt-1 max-w-2xl text-[15px] leading-snug text-zinc-500">{description}</p>}
      </div>
      {actions && <div className="flex items-center gap-2">{actions}</div>}
    </div>
  );
}

export function Card({ className, children, ...rest }) {
  return <div className={cx("card", className)} {...rest}>{children}</div>;
}

// Plain header, or Health-app style when given a tint: a coloured symbol and title.
export function CardHeader({ title, description, icon: Icon, tint, right, className }) {
  return (
    <div className={cx("flex items-start justify-between gap-3", className)}>
      <div className="min-w-0">
        <div className="flex items-center gap-1.5">
          {Icon && <Icon className={cx("h-[15px] w-[15px] shrink-0", tint ? tint.icon : "text-zinc-400")} strokeWidth={2.2} />}
          <h3 className={cx("text-[15px] font-semibold tracking-[-0.01em]", tint ? tint.text : "text-zinc-900")}>{title}</h3>
        </div>
        {description && <p className="mt-0.5 text-[13px] leading-snug text-zinc-500">{description}</p>}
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
      {Icon && <Icon className="mb-3 h-10 w-10 text-zinc-300" strokeWidth={1.4} />}
      <p className="text-[15px] font-semibold text-zinc-800">{title}</p>
      {children && <p className="mt-1 max-w-xs text-[13px] leading-relaxed text-zinc-500">{children}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

/* ---------- Avatar: Contacts-style monogram ---------- */

export function Avatar({ name = "?", size = "md", className }) {
  const initials = name.split(/\s+/).filter(Boolean).map((n) => n[0]).slice(0, 2).join("").toUpperCase() || "?";
  const sizes = { sm: "h-7 w-7 text-[11px]", md: "h-9 w-9 text-[13px]", lg: "h-11 w-11 text-[15px]", xl: "h-16 w-16 text-[22px]" };
  return (
    <div
      className={cx(
        "inline-flex shrink-0 select-none items-center justify-center rounded-full bg-gradient-to-b from-[#A8AEBA] to-[#858A96]",
        "font-semibold tracking-[0.01em] text-white shadow-[inset_0_1px_0_rgb(255_255_255/0.25)]",
        sizes[size], className,
      )}
      aria-hidden
    >
      {initials}
    </div>
  );
}

/* ---------- Numbers and progress ---------- */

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

export function ProgressBar({ value, max = 100, tone = "bg-ios-blue", color, className, delay = 0 }) {
  const [w, setW] = useState(0);
  const pct = max ? Math.max(0, Math.min(100, (100 * value) / max)) : 0;
  useEffect(() => {
    const t = setTimeout(() => setW(pct), 40 + delay);
    return () => clearTimeout(t);
  }, [pct, delay]);
  return (
    // A width or height passed in className replaces the default, rather than fighting it.
    <div className={cx("overflow-hidden rounded-full bg-[rgb(118_118_128/0.16)]", !/(^|\s)w-/.test(className || "") && "w-full", !/(^|\s)h-/.test(className || "") && "h-1.5", className)}>
      <div className={cx("h-full rounded-full transition-[width] duration-700 ease-out-expo", !color && tone)} style={{ width: `${w}%`, background: color }} />
    </div>
  );
}

/* ---------- iOS segmented control ---------- */

export function SegmentedControl({ options, value, onChange, size = "md", className }) {
  const refs = useRef({});
  const [pill, setPill] = useState(null);
  useLayoutEffect(() => {
    const el = refs.current[value];
    if (el) setPill({ left: el.offsetLeft, width: el.offsetWidth });
  }, [value, options.length]);
  const pad = size === "sm" ? "h-[26px] px-2.5 text-[12px]" : "h-7 px-3.5 text-[13px]";
  return (
    <div role="tablist" className={cx("relative inline-flex rounded-[9px] bg-[rgb(118_118_128/0.12)] p-[2px]", className)}>
      {pill && (
        <span
          className="absolute top-[2px] bottom-[2px] rounded-[7px] bg-white shadow-pill transition-all duration-300 ease-out-expo"
          style={{ left: pill.left, width: pill.width }}
        />
      )}
      {options.map((o) => (
        <button
          key={o.value}
          ref={(el) => (refs.current[o.value] = el)}
          role="tab"
          type="button"
          aria-selected={value === o.value}
          aria-label={o.ariaLabel}
          title={o.ariaLabel}
          onClick={() => onChange(o.value)}
          className={cx(
            "relative z-10 inline-flex items-center justify-center gap-1.5 rounded-[7px] text-zinc-900 transition-[font-weight,color] duration-150",
            pad, value === o.value ? "font-semibold" : "font-medium text-zinc-700 hover:text-zinc-900",
          )}
        >
          {o.icon && <o.icon className="h-3.5 w-3.5" strokeWidth={2} />}
          {o.label}
          {o.count != null && <span className="tabular text-[11px] font-medium text-zinc-500">{o.count}</span>}
        </button>
      ))}
    </div>
  );
}

/* ---------- Form controls ---------- */

export function Field({ label, hint, error, children, className }) {
  return (
    <label className={cx("block", className)}>
      {label && <span className="mb-1.5 block text-[13px] font-medium text-zinc-600">{label}</span>}
      {children}
      {hint && !error && <span className="mt-1.5 block text-[12px] text-zinc-500">{hint}</span>}
      {error && <span className="mt-1.5 block text-[12px] text-ink-red">{error}</span>}
    </label>
  );
}

// iOS switch: green when on, a white knob that springs across.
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
        "relative inline-flex h-[26px] w-[42px] shrink-0 items-center rounded-full transition-colors duration-200 ease-out",
        checked ? "bg-ios-green" : "bg-[rgb(120_120_128/0.18)]", disabled && "cursor-not-allowed opacity-50",
      )}
    >
      <span
        className={cx(
          "inline-block h-[22px] w-[22px] rounded-full bg-white shadow-knob transition-transform duration-300 ease-spring",
          checked ? "translate-x-[18px]" : "translate-x-[2px]",
        )}
      />
    </button>
  );
}

export function Callout({ tone = "info", icon: Icon, title, children, className }) {
  const tones = {
    info: "bg-ios-blue/[0.08] [&>svg]:text-ios-blue",
    warn: "bg-ios-orange/[0.10] [&>svg]:text-ios-orange",
    danger: "bg-ios-red/[0.08] [&>svg]:text-ios-red",
    success: "bg-ios-green/[0.10] [&>svg]:text-ios-green",
    neutral: "bg-black/[0.035] [&>svg]:text-zinc-400",
  };
  return (
    <div className={cx("flex gap-3 rounded-2xl px-4 py-3 text-[13px] leading-relaxed text-zinc-700 animate-fade-up", tones[tone], className)}>
      {Icon && <Icon className="mt-[1px] h-[18px] w-[18px] shrink-0" strokeWidth={2} />}
      <div className="min-w-0">
        {title && <p className="mb-0.5 font-semibold text-zinc-900">{title}</p>}
        {children}
      </div>
    </div>
  );
}

// An iOS inset grouped list: rows in one rounded surface with hairlines between them.
export function Group({ children, className }) {
  return <div className={cx("inset-surface divide-y divide-black/[0.06] overflow-hidden rounded-[14px]", className)}>{children}</div>;
}

export function Row({ label, children, className }) {
  return (
    <div className={cx("flex min-h-[40px] items-center justify-between gap-3 px-3.5 py-2 text-[13px]", className)}>
      <span className="text-zinc-500">{label}</span>
      <div className="min-w-0 text-right text-zinc-900">{children}</div>
    </div>
  );
}

// A Settings-style icon tile: a small rounded square with a white symbol.
export function IconTile({ icon: Icon, gradient, size = "md", className }) {
  const s = { sm: "h-6 w-6 rounded-[7px] [&>svg]:h-[14px] [&>svg]:w-[14px]", md: "h-8 w-8 rounded-[9px] [&>svg]:h-[17px] [&>svg]:w-[17px]", lg: "h-10 w-10 rounded-[11px] [&>svg]:h-5 [&>svg]:w-5" }[size];
  return (
    <span className={cx("inline-flex shrink-0 items-center justify-center bg-gradient-to-b text-white shadow-[inset_0_1px_0_rgb(255_255_255/0.3),0_1px_2px_rgb(0_0_0/0.12)]", gradient, s, className)}>
      <Icon strokeWidth={2.2} />
    </span>
  );
}
