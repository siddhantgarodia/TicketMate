import { useState } from "react";
import { BarChart3, Table2 } from "lucide-react";
import { CardHeader, cx } from "./primitives";

// Chart chrome shared by every chart: solid hairline grid, quiet tabular axis ticks, secondary-ink text.
export const CHART = {
  grid: "#ececee",
  axis: "#d4d4d8",
  tick: { fontSize: 11, fill: "#71717a", fontFamily: "Inter Variable, Inter, system-ui, sans-serif", fontVariantNumeric: "tabular-nums" },
  accent: "#6366f1",
  critical: "#dc3c3d",
  // Ordered stages (funnel): one hue, dark to light; validated with the dataviz --ordinal check.
  ordinal: ["#3730a3", "#4f46e5", "#6366f1", "#818cf8"],
};

// Values lead, labels follow; series keyed by a short stroke, not a box.
export function ChartTooltip({ active, payload, label, labelFormatter }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="min-w-[140px] rounded-lg bg-white px-3 py-2 shadow-overlay ring-1 ring-zinc-900/5">
      <p className="mb-1.5 text-2xs font-medium text-zinc-500">{labelFormatter ? labelFormatter(label, payload) : label}</p>
      <div className="space-y-1">
        {payload.map((p) => (
          <div key={p.dataKey} className="flex items-center gap-2">
            <span className="h-0.5 w-3 rounded-full" style={{ background: p.color || p.stroke || p.fill }} />
            <span className="tabular text-[13px] font-semibold text-zinc-900">{p.value?.toLocaleString?.() ?? p.value}</span>
            <span className="text-xs text-zinc-500">{p.name}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

export function DataTable({ head, rows, align }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-xs">
        <thead>
          <tr className="border-b border-zinc-100 text-left">
            {head.map((h, i) => (
              <th key={h} className={cx("pb-2 font-medium text-zinc-500", (align?.[i] ?? (i ? "right" : "left")) === "right" && "text-right")}>{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, ri) => (
            <tr key={ri} className="border-b border-zinc-50 last:border-0 transition-colors hover:bg-zinc-50/70">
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

// A card that shows the chart by default and its table view on request.
export function ChartCard({ title, description, icon, legend, chart, table, className, stat }) {
  const [view, setView] = useState("chart");
  return (
    <div className={cx("card flex flex-col p-5 animate-fade-up", className)}>
      <CardHeader
        title={title}
        description={description}
        icon={icon}
        right={
          table && (
            <div className="flex shrink-0 rounded-lg bg-zinc-100/80 p-0.5 ring-1 ring-inset ring-zinc-200/70" role="tablist" aria-label="View">
              {[["chart", BarChart3, "Chart"], ["table", Table2, "Table"]].map(([v, Icon, label]) => (
                <button
                  key={v}
                  role="tab"
                  aria-selected={view === v}
                  title={`${label} view`}
                  onClick={() => setView(v)}
                  className={cx(
                    "inline-flex h-6 w-7 items-center justify-center rounded-md transition-all duration-150",
                    view === v ? "bg-white text-zinc-900 shadow-xs" : "text-zinc-400 hover:text-zinc-700",
                  )}
                >
                  <Icon className="h-3.5 w-3.5" />
                </button>
              ))}
            </div>
          )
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
    </div>
  );
}

export function Legend({ items }) {
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
      {items.map((it) => (
        <span key={it.label} className="inline-flex items-center gap-1.5 text-2xs text-zinc-600">
          <span className={cx("inline-block", it.line ? "h-0.5 w-3 rounded-full" : "h-2.5 w-2.5 rounded-[3px]")} style={{ background: it.color }} />
          {it.label}
        </span>
      ))}
    </div>
  );
}
