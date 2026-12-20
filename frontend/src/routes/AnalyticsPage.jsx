import { useState, useEffect, useMemo } from "react";
import { AlertCircle, CheckSquare, Gauge, Inbox, PenLine, Sparkles, Timer } from "lucide-react";
import { getAnalytics } from "../api";
import KPICard from "../components/KPICard";
import TimeSeriesChart, { toSeries } from "../components/TimeSeriesChart";
import CategoryBarChart from "../components/CategoryBarChart";
import AgentLeaderboard from "../components/AgentLeaderboard";
import FunnelCard from "../components/FunnelCard";
import { SLATable, RepeatContactTable, RefundsCard } from "../components/OpsTables";
import { Callout, PageHeader, SegmentedControl, Skeleton, cx } from "../ui/primitives";
import { errorText } from "../ui/toast";

const RANGES = [
  { value: "today", label: "Today" },
  { value: "week", label: "7 days" },
  { value: "month", label: "30 days" },
  { value: "all", label: "All time" },
];

function LoadingSkeleton() {
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-4 md:grid-cols-3">
        {Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="h-[124px] rounded-[22px]" />)}
      </div>
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Skeleton className="h-80 rounded-[22px]" /><Skeleton className="h-80 rounded-[22px]" />
      </div>
    </div>
  );
}

export default function AnalyticsPage() {
  const [range, setRange] = useState("week");
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let live = true;
    setLoading(true);
    setError("");
    getAnalytics(range)
      .then((d) => live && setData(d))
      .catch((err) => live && setError(errorText(err)))
      .finally(() => live && setLoading(false));
    return () => { live = false; };
  }, [range]);

  const spark = useMemo(() => data && toSeries(data.time_series).points.slice(-12).map((p) => p.count), [data]);
  const k = data?.kpis;

  return (
    <div>
      <PageHeader
        title="Analytics"
        description="How the queue is moving, where the AI saves time, and where people step in."
        actions={<SegmentedControl options={RANGES} value={range} onChange={setRange} />}
      />

      {error && <Callout tone="danger" icon={AlertCircle} title="Couldn't load analytics" className="mb-6">{error}</Callout>}

      {!data && loading ? (
        <LoadingSkeleton />
      ) : data ? (
        // On a range change the previous numbers stay on screen, dimmed, until the new ones arrive.
        <div className={cx("space-y-4 transition-opacity duration-300", loading && "pointer-events-none opacity-50")} aria-busy={loading}>
          <div className="grid grid-cols-2 gap-4 md:grid-cols-3">
            <KPICard index={0} label="Tickets" value={k.total_tickets} icon={Inbox} tint="text-ios-blue" sub="created in this range" spark={spark} />
            <KPICard index={1} label="Average turnaround" value={k.avg_tat_hours} decimals={1} unit="h" icon={Timer} tint="text-ios-teal" sub="creation to resolution" />
            <KPICard
              index={2} label="SLA breaches" value={k.sla_breach_count} icon={Gauge} tint="text-ios-red"
              status={k.sla_breach_rate > 20 ? { tone: "bad", label: `${k.sla_breach_rate}% of resolved` } : { tone: "good", label: `${k.sla_breach_rate}% of resolved` }}
            />
            <KPICard
              index={3} label="Sent as drafted" value={k.draft_approval_rate} decimals={1} unit="%" icon={CheckSquare} tint="text-ios-green"
              status={k.draft_approval_rate >= 70 ? { tone: "good", label: "On target" } : { tone: "warn", label: "Below 70%" }}
              sub="approved without edits"
            />
            <KPICard index={4} label="Average triage confidence" value={k.avg_classification_confidence * 100} decimals={1} unit="%" icon={Sparkles} tint="text-ios-purple" sub="how sure the classifier was" />
            <KPICard
              index={5} label="Average edit distance" value={k.avg_edit_distance} decimals={3} icon={PenLine} tint="text-ios-orange"
              status={k.avg_edit_distance < 0.2 ? { tone: "good", label: "Light edits" } : { tone: "warn", label: "Heavy edits" }}
              sub="0 = untouched, 1 = rewritten"
            />
          </div>

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <FunnelCard funnel={data.funnel} />
            <RefundsCard data={data.refunds} />
          </div>

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <TimeSeriesChart data={data.time_series} />
            <CategoryBarChart data={data.category_breakdown} />
          </div>

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <SLATable data={data.sla_by_category} />
            <RepeatContactTable data={data.repeat_contact} />
          </div>

          <AgentLeaderboard data={data.agent_leaderboard} />

          <p className="pb-2 pt-2 text-center text-[12px] text-zinc-500">
            Funnel, SLA, cohort and refund figures come from plain SQL in <span className="font-mono">backend/sql/</span>.
          </p>
        </div>
      ) : null}
    </div>
  );
}
