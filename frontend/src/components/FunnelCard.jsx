// Ticket funnel from backend/sql/funnel.sql: created -> AI draft -> reviewed -> sent unchanged.
import { Bot, Clock, Filter, Loader2, PenLine, ShieldAlert } from "lucide-react";
import { CHART } from "../ui/chart";
import { AnimatedNumber, CardHeader, ProgressBar } from "../ui/primitives";
import { TINT } from "../ui/chart";
import { CardShell, ExpandButton } from "../ui/Expandable";

const pct = (n, d) => (d ? Math.round((100 * n) / d) : 0);

export default function FunnelCard({ funnel, detail }) {
  const steps = [
    { label: "Created", value: funnel.created },
    { label: "AI wrote a usable draft", value: funnel.ai_drafted },
    { label: "Reviewed by a person", value: funnel.reviewed },
    { label: "Sent unchanged", value: funnel.sent_unchanged },
  ];
  const notes = [
    { icon: Bot, text: `${funnel.fallback} went to a person with no AI draft (low confidence or "other")` },
    { icon: Clock, text: `${funnel.awaiting_review} AI drafts awaiting review` },
    { icon: PenLine, text: `${funnel.sent_edited} sent after edits` },
    { icon: ShieldAlert, text: `${funnel.rejected} escalated` },
  ];
  if (funnel.no_draft_yet) notes.push({ icon: Loader2, text: `${funnel.no_draft_yet} not drafted yet` });

  return (
    <CardShell detail={detail} title="Ticket funnel" icon={Filter} tint={TINT.indigo} width={720} className="card flex flex-col p-5 animate-fade-up">
      <CardHeader title="Ticket funnel" description="From a new ticket to a reply sent without edits" icon={Filter} tint={TINT.indigo} right={<ExpandButton className="-mr-1.5" />} />

      <div className="mt-4 flex items-baseline gap-2">
        <p className="font-display text-[28px] font-bold leading-none tracking-[-0.03em] text-zinc-900">
          <AnimatedNumber value={funnel.automation_rate} decimals={1} suffix="%" />
        </p>
        <p className="text-[12px] text-zinc-500">automation rate · sent unchanged ÷ created</p>
      </div>

      <div className="mt-5 space-y-3.5">
        {steps.map((s, i) => (
          <div key={s.label}>
            <div className="mb-1.5 flex items-baseline justify-between text-[13px]">
              <span className="text-zinc-600">{s.label}</span>
              <span className="tabular text-zinc-500">
                <span className="font-semibold text-zinc-900">{s.value}</span> · {pct(s.value, funnel.created)}%
              </span>
            </div>
            {/* Each stage takes its step of the ordinal ramp: darker is earlier */}
            <ProgressBar value={pct(s.value, funnel.created)} color={CHART.ordinal[i]} className="h-2" delay={i * 90} />
          </div>
        ))}
      </div>

      <ul className="mt-5 grid grid-cols-1 gap-x-4 gap-y-1.5 border-t hairline pt-4 sm:grid-cols-2">
        {notes.map(({ icon: Icon, text }) => (
          <li key={text} className="flex items-start gap-1.5 text-[12px] leading-relaxed text-zinc-500">
            <Icon className="mt-0.5 h-3 w-3 shrink-0 text-zinc-400" />
            {text}
          </li>
        ))}
      </ul>
    </CardShell>
  );
}
