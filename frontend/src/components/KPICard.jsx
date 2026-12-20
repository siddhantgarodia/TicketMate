import { AlertTriangle, CheckCircle2, XCircle } from "lucide-react";
import { AnimatedNumber, cx } from "../ui/primitives";

// Status always comes as icon + words, never colour alone; the value stays in the text ink.
const STATUS = {
  good: { icon: CheckCircle2, className: "text-emerald-600" },
  warn: { icon: AlertTriangle, className: "text-amber-500" },
  bad: { icon: XCircle, className: "text-rose-600" },
};

function Sparkline({ values }) {
  if (!values || values.length < 2) return null;
  const w = 88, h = 28, max = Math.max(...values, 1);
  const pts = values.map((v, i) => [(i / (values.length - 1)) * w, h - 2 - (v / max) * (h - 4)]);
  const d = pts.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)},${y.toFixed(1)}`).join(" ");
  const [lx, ly] = pts[pts.length - 1];
  return (
    <svg width={w} height={h} className="overflow-visible" aria-hidden>
      <path d={`${d} L${w},${h} L0,${h} Z`} fill="#6366f1" opacity="0.08" />
      <path d={d} fill="none" stroke="#a5b4fc" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx={lx} cy={ly} r="3" fill="#6366f1" stroke="#fff" strokeWidth="1.5" />
    </svg>
  );
}

export default function KPICard({ label, value, decimals = 0, prefix = "", suffix = "", sub, icon: Icon, status, spark, index = 0 }) {
  const st = status && STATUS[status.tone];
  return (
    <div
      className="card group relative overflow-hidden p-4 transition-all duration-200 hover:-translate-y-px hover:shadow-raised animate-fade-up"
      style={{ animationDelay: `${index * 45}ms` }}
    >
      <div className="flex items-center justify-between">
        <p className="text-xs font-medium text-zinc-500">{label}</p>
        {Icon && <Icon className="h-4 w-4 text-zinc-300 transition-colors group-hover:text-zinc-400" />}
      </div>
      <div className="mt-2 flex items-end justify-between gap-2">
        <p className="text-[26px] font-semibold leading-none tracking-[-0.025em] text-zinc-900">
          <AnimatedNumber value={value} decimals={decimals} prefix={prefix} suffix={suffix} />
        </p>
        <Sparkline values={spark} />
      </div>
      <div className="mt-3 flex min-h-[16px] items-center gap-1.5 text-2xs text-zinc-500">
        {st && (
          <span className="inline-flex items-center gap-1 font-medium text-zinc-700">
            <st.icon className={cx("h-3.5 w-3.5", st.className)} />
            {status.label}
          </span>
        )}
        {st && sub && <span className="text-zinc-300">·</span>}
        {sub && <span className="truncate">{sub}</span>}
      </div>
    </div>
  );
}
