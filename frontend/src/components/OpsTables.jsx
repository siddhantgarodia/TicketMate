// SLA, repeat-contact and refund cards, from backend/sql/sla_by_category.sql, repeat_contact_cohorts.sql and refunds.sql.
import { format, parseISO } from "date-fns";
import { CheckCircle2, CircleDollarSign, Repeat, Timer, AlertTriangle, Lock } from "lucide-react";
import { AnimatedNumber, CardHeader, EmptyState, cx } from "../ui/primitives";
import { TINT } from "../ui/chart";
import { CardShell, ExpandButton } from "../ui/Expandable";
import { CATEGORY } from "../ui/tokens";

const Th = ({ children, right }) => (
  <th className={cx("pb-2 text-[12px] font-medium text-zinc-500", right ? "text-right" : "text-left")}>{children}</th>
);
const Td = ({ children, right, className }) => (
  <td className={cx("tabular py-2.5 text-[13px] text-zinc-700", right && "text-right", className)}>{children}</td>
);

function CategoryName({ category }) {
  const meta = CATEGORY[category] || CATEGORY.other;
  return (
    <span className="inline-flex items-center gap-2 font-medium text-zinc-800">
      <span className={cx("h-2 w-2 rounded-full", meta.dot)} />
      {meta.label}
    </span>
  );
}

export function SLATable({ data, detail }) {
  return (
    <CardShell detail={detail} title="SLA by category" icon={Timer} tint={TINT.teal} width={820} className="card p-5 animate-fade-up">
      <CardHeader
        title="SLA by category" description="Resolved tickets: hours from creation to resolution against each category's target"
        icon={Timer} tint={TINT.teal} right={<ExpandButton className="-mr-1.5" />}
      />
      {data.length ? (
        <div className="mt-4 overflow-x-auto">
          <table className="w-full">
            <thead>
              <tr className="border-b hairline"><Th>Category</Th><Th right>Resolved</Th><Th right>Median vs target</Th><Th right>Average</Th><Th right>Breached</Th></tr>
            </thead>
            <tbody>
              {data.map((r) => {
                const over = r.median_tat_hours > r.target_hours;
                const ratio = Math.min(1, r.median_tat_hours / (r.target_hours || 1));
                return (
                  <tr key={r.category} className="border-b border-black/[0.04] last:border-0 transition-colors hover:bg-black/[0.02]">
                    <Td><CategoryName category={r.category} /></Td>
                    <Td right>{r.resolved}</Td>
                    <Td right>
                      <div className="flex items-center justify-end gap-2">
                        <span className="h-1.5 w-14 overflow-hidden rounded-full bg-[rgb(118_118_128/0.16)]" title={`Median ${r.median_tat_hours}h of a ${r.target_hours}h target`}>
                          <span className={cx("block h-full rounded-full", over ? "bg-ios-orange" : "bg-ios-blue")} style={{ width: `${ratio * 100}%` }} />
                        </span>
                        <span>{r.median_tat_hours}h <span className="text-zinc-400">/ {r.target_hours}h</span></span>
                      </div>
                    </Td>
                    <Td right>{r.avg_tat_hours}h</Td>
                    <Td right>
                      <span className="inline-flex items-center gap-1">
                        {r.breaches > 0 ? <AlertTriangle className="h-3 w-3 text-ios-orange" /> : <CheckCircle2 className="h-3 w-3 text-ios-green" />}
                        {r.breaches} <span className="text-zinc-400">({r.breach_rate_pct}%)</span>
                      </span>
                    </Td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : (
        <EmptyState icon={Timer} title="Nothing resolved yet" className="py-10">No resolved tickets in this range.</EmptyState>
      )}
    </CardShell>
  );
}

const week = (d) => {
  try { return format(parseISO(d), "MMM d"); } catch { return d; }
};

export function RepeatContactTable({ data, detail }) {
  return (
    <CardShell detail={detail} title="Repeat contact by weekly cohort" icon={Repeat} tint={TINT.pink} width={820} className="card p-5 animate-fade-up">
      <CardHeader
        title="Repeat contact by weekly cohort"
        description="Customers grouped by the week of their first ticket, and the share who wrote again. Recent weeks are still filling in."
        icon={Repeat}
        tint={TINT.pink}
        right={<ExpandButton className="-mr-1.5" />}
      />
      {data.length ? (
        <div className="mt-4 overflow-x-auto">
          <table className="w-full">
            <thead>
              <tr className="border-b hairline"><Th>Week of</Th><Th right>Customers</Th><Th right>Again in 7 days</Th><Th right>Again in 30 days</Th></tr>
            </thead>
            <tbody>
              {data.map((r) => (
                <tr key={r.cohort_week} className="border-b border-black/[0.04] last:border-0 transition-colors hover:bg-black/[0.02]">
                  <Td className="font-medium text-zinc-800">{week(r.cohort_week)}</Td>
                  <Td right>{r.customers}</Td>
                  <Td right><span title={`${r.again_within_7d} of ${r.customers}`}>{r.repeat_7d_pct}%</span></Td>
                  <Td right><span title={`${r.again_within_30d} of ${r.customers}`}>{r.repeat_30d_pct}%</span></Td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <EmptyState icon={Repeat} title="No customers yet" className="py-10">No customers in this range.</EmptyState>
      )}
    </CardShell>
  );
}

export function RefundsCard({ data, detail }) {
  const parts = [
    { label: "Approved", value: data.approved, color: "#34C759" },
    { label: "Awaiting a decision", value: data.pending, color: "#FF9500" },
    { label: "Declined", value: data.declined, color: "#AEAEB2" },
  ];
  const total = parts.reduce((n, p) => n + p.value, 0);
  return (
    <CardShell detail={detail} title="Refunds" icon={CircleDollarSign} tint={TINT.green} width={720} className="card flex flex-col p-5 animate-fade-up">
      <CardHeader
        title="Refunds" description="Every amount comes from the refund rules. Nothing is paid until a person approves it."
        icon={CircleDollarSign} tint={TINT.green} right={<ExpandButton className="-mr-1.5" />}
      />

      <div className="mt-4">
        <p className="text-[12px] text-zinc-500">Amount approved</p>
        <p className="mt-1 font-display text-[28px] font-bold leading-none tracking-[-0.03em] text-zinc-900">
          <AnimatedNumber value={data.approved_amount} decimals={2} prefix="$" />
        </p>
      </div>

      {/* One whole (refunds proposed) split by outcome */}
      <div className="mt-5">
        <div className="mb-2 flex items-baseline justify-between text-[13px]">
          <span className="text-zinc-600">Proposed by the rules</span>
          <span className="tabular font-semibold text-zinc-900">{data.proposed}</span>
        </div>
        <div className="flex h-2 w-full gap-0.5 overflow-hidden rounded-full bg-[rgb(118_118_128/0.16)]" role="img"
          aria-label={parts.map((p) => `${p.label}: ${p.value}`).join(", ")}>
          {total > 0 && parts.filter((p) => p.value > 0).map((p) => (
            <span key={p.label} className="h-full first:rounded-l-full last:rounded-r-full transition-[flex-grow] duration-700 ease-out-expo"
              style={{ flexGrow: p.value, background: p.color }} title={`${p.label}: ${p.value}`} />
          ))}
        </div>
        <div className="mt-2.5 flex flex-wrap gap-x-4 gap-y-1">
          {parts.map((p) => (
            <span key={p.label} className="inline-flex items-center gap-1.5 text-[12px] text-zinc-600">
              <span className="h-2 w-2 rounded-full" style={{ background: p.color }} />
              {p.label} <span className="tabular font-semibold text-zinc-900">{p.value}</span>
            </span>
          ))}
        </div>
      </div>

      <dl className="mt-auto grid grid-cols-2 gap-3 pt-5">
        <div className="inset-surface rounded-[14px] px-3.5 py-3">
          <dt className="flex items-center gap-1 text-[12px] text-zinc-500"><Lock className="h-3 w-3" /> Needed a senior agent</dt>
          <dd className="mt-0.5 text-[17px] font-semibold text-zinc-900">{data.needed_manager} <span className="text-[12px] font-normal text-zinc-500">over $200</span></dd>
        </div>
        <div className="inset-surface rounded-[14px] px-3.5 py-3">
          <dt className="flex items-center gap-1 text-[12px] text-zinc-500"><Timer className="h-3 w-3" /> Time to decide</dt>
          <dd className="mt-0.5 text-[17px] font-semibold text-zinc-900">
            {data.avg_hours_to_decide ?? "–"}{data.avg_hours_to_decide != null && <span className="text-[12px] font-normal text-zinc-500"> hours avg</span>}
          </dd>
        </div>
      </dl>
    </CardShell>
  );
}
