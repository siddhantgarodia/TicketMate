import { AlertTriangle, CheckCircle2, XCircle } from "lucide-react";
import { AnimatedNumber, cx } from "../ui/primitives";
import { CardShell, ExpandButton } from "../ui/Expandable";

// Status always comes as icon + words, never colour alone; the value stays in the text ink.
const STATUS = {
  good: { icon: CheckCircle2, className: "text-ios-green" },
  warn: { icon: AlertTriangle, className: "text-ios-orange" },
  bad: { icon: XCircle, className: "text-ios-red" },
};

// The tile's status line, also used at the top of its opened sheet.
export function StatusText({ status }) {
  const st = STATUS[status.tone];
  return (
    <span className="inline-flex items-center gap-1 font-medium text-zinc-700">
      <st.icon className={cx("h-3.5 w-3.5", st.className)} strokeWidth={2.3} />
      {status.label}
    </span>
  );
}

function Sparkline({ values }) {
  if (!values || values.length < 2) return null;
  const w = 88, h = 30, max = Math.max(...values, 1);
  const pts = values.map((v, i) => [(i / (values.length - 1)) * w, h - 2 - (v / max) * (h - 4)]);
  const d = pts.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)},${y.toFixed(1)}`).join(" ");
  const [lx, ly] = pts[pts.length - 1];
  return (
    <svg width={w} height={h} className="overflow-visible" aria-hidden>
      <defs>
        <linearGradient id="kpi-spark" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#007AFF" stopOpacity="0.22" />
          <stop offset="1" stopColor="#007AFF" stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={`${d} L${w},${h} L0,${h} Z`} fill="url(#kpi-spark)" />
      <path d={d} fill="none" stroke="#007AFF" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx={lx} cy={ly} r="3.5" fill="#007AFF" stroke="#fff" strokeWidth="2" />
    </svg>
  );
}

// A tile in the manner of the Health app: a tinted symbol and title, then one large number with its unit.
// With `detail`, the tile opens into a sheet that shows it.
export default function KPICard({ label, value, decimals = 0, prefix = "", unit = "", sub, icon: Icon, tint = "text-ios-blue", status, spark, index = 0, detail }) {
  return (
    <CardShell
      detail={detail}
      title={label}
      icon={Icon}
      tint={{ icon: tint }}
      width={720}
      className="card relative overflow-hidden p-4 animate-fade-up"
      style={{ animationDelay: `${index * 45}ms` }}
    >
      <ExpandButton className="absolute right-2 top-3" />
      <div className="flex items-center gap-1.5 pr-6">
        {Icon && <Icon className={cx("h-4 w-4", tint)} strokeWidth={2.3} />}
        <p className="text-[13px] font-semibold text-zinc-700">{label}</p>
      </div>
      <div className="mt-3 flex items-end justify-between gap-2">
        {/* No value means there is nothing to measure yet (say, nothing resolved): a dash, not a misleading 0 */}
        {value == null ? (
          <p className="font-display text-[30px] font-bold leading-none text-zinc-300" aria-label="No data yet">–</p>
        ) : (
          <p className="font-display leading-none text-zinc-900">
            <span className="text-[30px] font-bold tracking-[-0.03em]">
              <AnimatedNumber value={value} decimals={decimals} prefix={prefix} />
            </span>
            {unit && <span className="ml-0.5 text-[17px] font-semibold text-zinc-400">{unit}</span>}
          </p>
        )}
        <Sparkline values={spark} />
      </div>
      <div className="mt-3 flex min-h-[16px] items-center gap-1.5 text-[12px] text-zinc-500">
        {status && <StatusText status={status} />}
        {status && sub && <span className="text-zinc-300">·</span>}
        {sub && <span className="truncate">{sub}</span>}
      </div>
    </CardShell>
  );
}
