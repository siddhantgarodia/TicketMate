// Ticket funnel from backend/sql/funnel.sql: created -> AI draft -> reviewed -> sent unchanged.
const pct = (n, d) => (d ? Math.round((100 * n) / d) : 0);

export default function FunnelCard({ funnel }) {
  const steps = [
    { label: "Created", value: funnel.created },
    { label: "AI wrote a usable draft", value: funnel.ai_drafted },
    { label: "Reviewed by a person", value: funnel.reviewed },
    { label: "Sent unchanged", value: funnel.sent_unchanged },
  ];
  const notes = [
    `${funnel.fallback} sent to a person with no AI draft (low confidence or "other")`,
    `${funnel.awaiting_review} AI drafts awaiting review`,
    `${funnel.sent_edited} sent after edits, ${funnel.rejected} rejected`,
  ];
  if (funnel.no_draft_yet) notes.push(`${funnel.no_draft_yet} still processing`);

  return (
    <div className="bg-white rounded-xl border border-slate-200 p-4">
      <div className="flex items-baseline justify-between mb-4">
        <h3 className="text-sm font-semibold text-slate-700">Ticket Funnel</h3>
        <span className="text-xs text-slate-500">
          Automation rate <strong className="text-slate-800 text-sm">{funnel.automation_rate}%</strong>
          <span className="text-slate-400"> · sent unchanged / created</span>
        </span>
      </div>
      <div className="space-y-2.5">
        {steps.map((s) => (
          <div key={s.label}>
            <div className="flex justify-between text-xs text-slate-600 mb-1">
              <span>{s.label}</span>
              <span className="tabular-nums">
                {s.value} <span className="text-slate-400">({pct(s.value, funnel.created)}%)</span>
              </span>
            </div>
            <div className="h-2.5 bg-slate-100 rounded-full overflow-hidden">
              <div className="h-full bg-indigo-500 rounded-full" style={{ width: `${pct(s.value, funnel.created)}%` }} />
            </div>
          </div>
        ))}
      </div>
      <ul className="mt-4 space-y-0.5 text-xs text-slate-500">
        {notes.map((n) => <li key={n}>· {n}</li>)}
      </ul>
    </div>
  );
}
