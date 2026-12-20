import { useState, useEffect, useMemo } from "react";
import { AlertCircle, CheckSquare, Gauge, Inbox, PenLine, Sparkles, Timer } from "lucide-react";
import { getAnalytics } from "../api";
import KPICard from "../components/KPICard";
import TimeSeriesChart, { toSeries } from "../components/TimeSeriesChart";
import CategoryBarChart from "../components/CategoryBarChart";
import AgentLeaderboard from "../components/AgentLeaderboard";
import FunnelCard from "../components/FunnelCard";
import { SLATable, RepeatContactTable, RefundsCard } from "../components/OpsTables";
import {
  AgentsDetail, BreachesDetail, CategoryDetail, ConfidenceDetail, DraftedDetail, EditDetail, FunnelDetail,
  RefundsDetail, RepeatDetail, SLADetail, TicketsDetail, TurnaroundDetail, VolumeDetail,
} from "../components/AnalyticsDetails";
import { SheetSubtitle } from "../ui/Expandable";
import { Callout, PageHeader, SegmentedControl, Skeleton, cx } from "../ui/primitives";
import { errorText } from "../ui/toast";

const RANGES = [
  { value: "today", label: "Today", long: "Today" },
  { value: "week", label: "7 days", long: "Last 7 days" },
  { value: "month", label: "30 days", long: "Last 30 days" },
  { value: "all", label: "All time", long: "All time" },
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
  // Each tile's status line, shared with the sheet it opens into.
  const status = k && {
    breaches: { tone: k.sla_breach_rate > 20 ? "bad" : "good", label: `${k.sla_breach_rate}% of resolved` },
    drafted: k.draft_approval_rate >= 70 ? { tone: "good", label: "On target" } : { tone: "warn", label: "Below 70%" },
    edits: k.avg_edit_distance < 0.2 ? { tone: "good", label: "Light edits" } : { tone: "warn", label: "Heavy edits" },
  };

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
        <SheetSubtitle.Provider value={RANGES.find((r) => r.value === range)?.long}>
        <div className={cx("space-y-4 transition-opacity duration-300", loading && "pointer-events-none opacity-50")} aria-busy={loading}>
          <div className="grid grid-cols-2 gap-4 md:grid-cols-3">
            <KPICard
              index={0} label="Tickets" value={k.total_tickets} icon={Inbox} tint="text-ios-blue" sub="created in this range" spark={spark}
              detail={<TicketsDetail data={data} />}
            />
            <KPICard
              index={1} label="Average turnaround" value={k.avg_tat_hours} decimals={1} unit="h" icon={Timer} tint="text-ios-teal" sub="creation to resolution"
              detail={<TurnaroundDetail data={data} />}
            />
            <KPICard
              index={2} label="SLA breaches" value={k.sla_breach_count} icon={Gauge} tint="text-ios-red" status={status.breaches}
              detail={<BreachesDetail data={data} status={status.breaches} />}
            />
            <KPICard
              index={3} label="Sent as drafted" value={k.draft_approval_rate} decimals={1} unit="%" icon={CheckSquare} tint="text-ios-green"
              status={status.drafted} sub="approved without edits"
              detail={<DraftedDetail data={data} status={status.drafted} />}
            />
            <KPICard
              index={4} label="Average triage confidence" value={k.avg_classification_confidence * 100} decimals={1} unit="%" icon={Sparkles}
              tint="text-ios-purple" sub="how sure the classifier was"
              detail={<ConfidenceDetail data={data} />}
            />
            <KPICard
              index={5} label="Average edit distance" value={k.avg_edit_distance} decimals={3} icon={PenLine} tint="text-ios-orange"
              status={status.edits} sub="0 = untouched, 1 = rewritten"
              detail={<EditDetail data={data} status={status.edits} />}
            />
          </div>

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <FunnelCard funnel={data.funnel} detail={<FunnelDetail data={data} />} />
            <RefundsCard data={data.refunds} detail={<RefundsDetail data={data} />} />
          </div>

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <TimeSeriesChart data={data.time_series} detail={<VolumeDetail data={data} />} />
            <CategoryBarChart data={data.category_breakdown} detail={<CategoryDetail data={data} />} />
          </div>

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <SLATable data={data.sla_by_category} detail={<SLADetail data={data} />} />
            <RepeatContactTable data={data.repeat_contact} detail={<RepeatDetail data={data} />} />
          </div>

          <AgentLeaderboard data={data.agent_leaderboard} detail={<AgentsDetail data={data} />} />

          <p className="pb-2 pt-2 text-center text-[12px] text-zinc-500">
            Open any card for more detail. Funnel, SLA, cohort and refund figures come from plain SQL in{" "}
            <span className="font-mono">backend/sql/</span>.
          </p>
        </div>
        </SheetSubtitle.Provider>
      ) : null}
    </div>
  );
}
