import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { LayoutGrid } from "lucide-react";
import { CHART, ChartCard, ChartTooltip, DataTable, Legend, TINT } from "../ui/chart";
import { EmptyState } from "../ui/primitives";
import { CATEGORY } from "../ui/tokens";

// Tickets the classifier hasn't seen yet get their own bar instead of swelling "Other".
const label = (c) => (c === "unclassified" ? "Not triaged" : CATEGORY[c]?.label || c);

export const categoryRows = (data) => data.map((d) => ({ name: label(d.category), tickets: d.count, breaches: d.sla_breach_count }));

// The grouped bars on their own, so the opened card can draw them larger.
export function CategoryChart({ rows, height = 232 }) {
  return (
    <ResponsiveContainer width="100%" height={height}>
      <BarChart data={rows} margin={{ top: 8, right: 8, left: -18, bottom: 0 }} barGap={2} barCategoryGap="28%">
        <CartesianGrid vertical={false} stroke={CHART.grid} />
        <XAxis dataKey="name" tick={CHART.tick} tickLine={false} axisLine={{ stroke: CHART.axis }} tickMargin={8} />
        <YAxis tick={CHART.tick} tickLine={false} axisLine={false} allowDecimals={false} width={44} />
        <Tooltip cursor={{ fill: "rgba(0, 0, 0, 0.04)", radius: 8 }} content={<ChartTooltip />} animationDuration={150} />
        <Bar dataKey="tickets" name="tickets" fill={CHART.accent} radius={[4, 4, 0, 0]} maxBarSize={24} animationDuration={800} />
        <Bar dataKey="breaches" name="SLA breaches" fill={CHART.critical} radius={[4, 4, 0, 0]} maxBarSize={24} animationDuration={800} animationBegin={120} />
      </BarChart>
    </ResponsiveContainer>
  );
}

export default function CategoryBarChart({ data, detail }) {
  const rows = categoryRows(data);

  const chart = rows.length ? (
    <CategoryChart rows={rows} />
  ) : (
    <EmptyState icon={LayoutGrid} title="No tickets in this range" className="py-16" />
  );

  return (
    <ChartCard
      title="By category"
      description="Tickets and SLA breaches per category"
      icon={LayoutGrid}
      tint={TINT.purple}
      detail={detail}
      width={820}
      legend={rows.length > 0 && <Legend items={[{ label: "Tickets", color: CHART.accent }, { label: "SLA breaches", color: CHART.critical }]} />}
      chart={chart}
      table={<DataTable head={["Category", "Tickets", "SLA breaches"]} rows={rows.map((r) => [r.name, r.tickets, r.breaches])} />}
    />
  );
}
