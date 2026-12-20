import { useState } from "react";
import { BarChart3, Table2 } from "lucide-react";
import { CardHeader, cx } from "./primitives";
import { CardShell, ExpandButton } from "./Expandable";

// Chart chrome shared by every chart: hairline grid, quiet axis ticks in Apple's secondary grey.
export const CHART = {
  grid: "rgba(0, 0, 0, 0.07)",
  axis: "rgba(0, 0, 0, 0.16)",
  tick: { fontSize: 11, fill: "#8E8E93", fontFamily: "-apple-system, BlinkMacSystemFont, 'Inter Variable', Inter, system-ui, sans-serif", fontVariantNumeric: "tabular-nums" },
  accent: "#007AFF",
  critical: "#FF3B30",
  // Ordered stages (funnel): one blue, dark to light; validated with the dataviz --ordinal check.
  ordinal: ["#0040A8", "#0058D0", "#007AFF", "#5AA9FF"],
};

// Values lead, labels follow; series keyed by a short stroke, not a box.
export function ChartTooltip({ active, payload, label, labelFormatter }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="glass-strong min-w-[140px] rounded-[12px] px-3 py-2">
      <p className="mb-1.5 text-[11px] font-medium text-zinc-500">{labelFormatter ? labelFormatter(label, payload) : label}</p>
      <div className="space-y-1">
        {payload.map((p) => (
          <div key={p.dataKey} className="flex items-center gap-2">
            <span className="h-0.5 w-3 rounded-full" style={{ background: p.color || p.stroke || p.fill }} />
            <span className="tabular text-[13px] font-semibold text-zinc-900">{p.value?.toLocaleString?.() ?? p.value}</span>
            <span className="text-[12px] text-zinc-500">{p.name}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

export function DataTable({ head, rows, align }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-[13px]">
        <thead>
          <tr className="border-b hairline text-left">
            {head.map((h, i) => (
              <th key={h} className={cx("pb-2 text-[12px] font-medium text-zinc-500", (align?.[i] ?? (i ? "right" : "left")) === "right" && "text-right")}>{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, ri) => (
            <tr key={ri} className="border-b border-black/[0.04] last:border-0 transition-colors hover:bg-black/[0.02]">
              {r.map((c, i) => (
                <td key={i} className={cx("tabular py-2 text-zinc-700", (align?.[i] ?? (i ? "right" : "left")) === "right" && "text-right")}>{c}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

// A card that shows the chart by default and its table view on request, and opens into `detail` when given.
export function ChartCard({ title, description, icon, tint, legend, chart, table, className, stat, detail, width = 820 }) {
  const [view, setView] = useState("chart");
  return (
    <CardShell detail={detail} title={title} icon={icon} tint={tint} width={width} className={cx("card flex flex-col p-5 animate-fade-up", className)}>
      <CardHeader
        title={title}
        description={description}
        icon={icon}
        tint={tint}
        right={
          <div className="flex shrink-0 items-center gap-1.5">
            {table && (
              <div className="flex shrink-0 rounded-[8px] bg-[rgb(118_118_128/0.12)] p-[2px]" role="tablist" aria-label="View">
                {[["chart", BarChart3, "Chart"], ["table", Table2, "Table"]].map(([v, Icon, label]) => (
                  <button
                    key={v}
                    role="tab"
                    aria-selected={view === v}
                    title={`${label} view`}
                    onClick={() => setView(v)}
                    className={cx(
                      "inline-flex h-6 w-8 items-center justify-center rounded-[6px] transition-all duration-200",
                      view === v ? "bg-white text-zinc-900 shadow-pill" : "text-zinc-500 hover:text-zinc-800",
                    )}
                  >
                    <Icon className="h-3.5 w-3.5" />
                  </button>
                ))}
              </div>
            )}
            <ExpandButton className="-mr-1.5" />
          </div>
        }
      />
      {(stat || legend) && (
        <div className="mt-4 flex flex-wrap items-end justify-between gap-3">
          {stat}
          {legend && view === "chart" && legend}
        </div>
      )}
      <div className="mt-4 flex-1">
        <div key={view} className="animate-fade-in">{view === "chart" ? chart : table}</div>
      </div>
    </CardShell>
  );
}

export function Legend({ items }) {
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
      {items.map((it) => (
        <span key={it.label} className="inline-flex items-center gap-1.5 text-[12px] text-zinc-600">
          <span className={cx("inline-block", it.line ? "h-0.5 w-3 rounded-full" : "h-2.5 w-2.5 rounded-full")} style={{ background: it.color }} />
          {it.label}
        </span>
      ))}
    </div>
  );
}

// Health-app style card tints: a coloured symbol beside a dark title.
export const TINT = {
  blue: { icon: "text-ios-blue", text: "text-zinc-900" },
  green: { icon: "text-ios-green", text: "text-zinc-900" },
  orange: { icon: "text-ios-orange", text: "text-zinc-900" },
  red: { icon: "text-ios-red", text: "text-zinc-900" },
  purple: { icon: "text-ios-purple", text: "text-zinc-900" },
  teal: { icon: "text-ios-teal", text: "text-zinc-900" },
  indigo: { icon: "text-ios-indigo", text: "text-zinc-900" },
  pink: { icon: "text-ios-pink", text: "text-zinc-900" },
};
