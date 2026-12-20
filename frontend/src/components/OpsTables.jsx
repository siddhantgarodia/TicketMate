// SLA, repeat-contact and refund tables, from backend/sql/sla_by_category.sql, repeat_contact_cohorts.sql and refunds.sql.
const Card = ({ title, note, children }) => (
  <div className="bg-white rounded-xl border border-slate-200 p-4">
    <h3 className="text-sm font-semibold text-slate-700">{title}</h3>
    {note && <p className="text-xs text-slate-400 mt-0.5 mb-3">{note}</p>}
    {children}
  </div>
);

const Empty = ({ text }) => <p className="text-xs text-slate-400 py-4 text-center">{text}</p>;

function Table({ head, rows }) {
  return (
    <table className="w-full text-xs">
      <thead>
        <tr className="text-slate-400 text-left">
          {head.map((h, i) => <th key={h} className={`font-medium pb-2 ${i ? "text-right" : ""}`}>{h}</th>)}
        </tr>
      </thead>
      <tbody className="text-slate-700">
        {rows.map((r) => (
          <tr key={r[0]} className="border-t border-slate-100">
            {r.map((c, i) => <td key={i} className={`py-1.5 tabular-nums ${i ? "text-right" : "capitalize"}`}>{c}</td>)}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export function SLATable({ data }) {
  return (
    <Card title="SLA by Category" note="Resolved tickets; median and average hours from creation to resolution">
      {data.length ? (
        <Table
          head={["Category", "Resolved", "Target", "Median", "Average", "Breached"]}
          rows={data.map((r) => [r.category, r.resolved, `${r.target_hours}h`, `${r.median_tat_hours}h`,
            `${r.avg_tat_hours}h`, `${r.breaches} (${r.breach_rate_pct}%)`])}
        />
      ) : <Empty text="No resolved tickets in this window yet." />}
    </Card>
  );
}

export function RepeatContactTable({ data }) {
  return (
    <Card title="Repeat Contact by Weekly Cohort"
      note="Customers grouped by the week of their first ticket; share who wrote again. Recent weeks are still filling in.">
      {data.length ? (
        <Table
          head={["Week of", "Customers", "Again in 7 days", "Again in 30 days"]}
          rows={data.map((r) => [r.cohort_week, r.customers, `${r.repeat_7d_pct}%`, `${r.repeat_30d_pct}%`])}
        />
      ) : <Empty text="No customers in this window yet." />}
    </Card>
  );
}

export function RefundsCard({ data }) {
  const items = [
    ["Proposed by the rules", data.proposed],
    ["Approved", data.approved],
    ["Declined", data.declined],
    ["Awaiting a decision", data.pending],
    ["Needed a senior agent (over $200)", data.needed_manager],
    ["Amount approved", `$${data.approved_amount.toFixed(2)}`],
    ["Average hours to decide", data.avg_hours_to_decide ?? "–"],
  ];
  return (
    <Card title="Refunds" note="Every amount comes from the refund rules; nothing is paid until a person approves it">
      <dl className="grid grid-cols-2 gap-x-4 gap-y-1.5 text-xs">
        {items.map(([k, v]) => (
          <div key={k} className="contents">
            <dt className="text-slate-500">{k}</dt>
            <dd className="text-right font-medium text-slate-800 tabular-nums">{v}</dd>
          </div>
        ))}
      </dl>
    </Card>
  );
}
