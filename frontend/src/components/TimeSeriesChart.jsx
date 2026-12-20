import { useMemo } from "react";
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { format } from "date-fns";
import { Activity } from "lucide-react";
import { parseServerDate } from "../time.js";
import { CHART, ChartCard, ChartTooltip, DataTable, TINT } from "../ui/chart";
import { EmptyState } from "../ui/primitives";

const HOUR = 3600e3;
const DAY = 24 * HOUR;

// The API returns only the hours that had tickets. Fill the gaps with zeros so the line doesn't
// skip quiet periods, and switch to days when the range is longer than two days.
export function toSeries(data) {
  if (!data.length) return { points: [], daily: false };
  const stamps = data.map((d) => ({ t: parseServerDate(d.timestamp).getTime(), count: d.count }));
  const first = Math.min(...stamps.map((s) => s.t));
  const last = Math.max(...stamps.map((s) => s.t));
  const daily = last - first > 2 * DAY;
  const floor = (t) => {
    if (!daily) return Math.floor(t / HOUR) * HOUR;
    const d = new Date(t);
    d.setHours(0, 0, 0, 0);
    return d.getTime();
  };
  const sums = new Map();
  for (const s of stamps) sums.set(floor(s.t), (sums.get(floor(s.t)) || 0) + s.count);
  const points = [];
  for (let t = floor(first); t <= floor(last); ) {
    points.push({ t, count: sums.get(t) || 0 });
    if (daily) {
      const d = new Date(t);
      d.setDate(d.getDate() + 1);
      t = d.getTime();
    } else t += HOUR;
  }
  return { points, daily };
}

// The area chart on its own, so the opened card can draw it larger.
export function VolumeChart({ points, daily, height = 232, gradientId = "vol-fill" }) {
  const tickFmt = (t) => format(t, daily ? "MMM d" : points.length > 24 ? "MMM d HH:mm" : "HH:mm");
  const fullFmt = (t) => format(t, daily ? "EEE, MMM d" : "EEE, MMM d · HH:mm");
  return (
    <ResponsiveContainer width="100%" height={height}>
      <AreaChart data={points} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
        <defs>
          <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={CHART.accent} stopOpacity={0.22} />
            <stop offset="100%" stopColor={CHART.accent} stopOpacity={0.01} />
          </linearGradient>
        </defs>
        <CartesianGrid vertical={false} stroke={CHART.grid} />
        <XAxis
          dataKey="t" type="number" scale="time" domain={["dataMin", "dataMax"]} tickFormatter={tickFmt}
          tick={CHART.tick} tickLine={false} axisLine={{ stroke: CHART.axis }} minTickGap={28} tickMargin={8}
        />
        <YAxis tick={CHART.tick} tickLine={false} axisLine={false} allowDecimals={false} width={44} />
        <Tooltip
          cursor={{ stroke: "#C7C7CC", strokeWidth: 1 }}
          content={<ChartTooltip labelFormatter={(t) => fullFmt(t)} />}
          animationDuration={150}
        />
        <Area
          type="linear" dataKey="count" name="tickets" stroke={CHART.accent} strokeWidth={2} fill={`url(#${gradientId})`}
          strokeLinecap="round" strokeLinejoin="round" dot={false}
          activeDot={{ r: 4.5, fill: CHART.accent, stroke: "#fff", strokeWidth: 2 }}
          animationDuration={900} animationEasing="ease-out"
        />
      </AreaChart>
    </ResponsiveContainer>
  );
}

export default function TimeSeriesChart({ data, detail }) {
  const { points, daily } = useMemo(() => toSeries(data), [data]);
  const total = points.reduce((n, p) => n + p.count, 0);
  const peak = points.reduce((m, p) => (p.count > m.count ? p : m), { count: 0 });
  const fullFmt = (t) => format(t, daily ? "EEE, MMM d" : "EEE, MMM d · HH:mm");

  const chart = points.length ? (
    <VolumeChart points={points} daily={daily} />
  ) : (
    <EmptyState icon={Activity} title="No tickets in this range" className="py-16" />
  );

  return (
    <ChartCard
      title="Ticket volume"
      description={`Tickets created per ${daily ? "day" : "hour"}`}
      icon={Activity}
      tint={TINT.blue}
      detail={detail}
      width={880}
      stat={
        points.length > 0 && (
          <div className="flex items-baseline gap-4">
            <p className="font-display text-[28px] font-bold leading-none tracking-[-0.03em] text-zinc-900">{total.toLocaleString()}</p>
            <p className="text-[12px] text-zinc-500">
              Busiest {daily ? "day" : "hour"}: <span className="font-medium text-zinc-700">{peak.count}</span>
              {peak.t ? ` on ${fullFmt(peak.t)}` : ""}
            </p>
          </div>
        )
      }
      chart={chart}
      table={
        <div className="max-h-[260px] overflow-y-auto pr-1">
          <DataTable head={[daily ? "Day" : "Hour", "Tickets"]} rows={points.filter((p) => p.count).map((p) => [fullFmt(p.t), p.count])} />
        </div>
      }
    />
  );
}
