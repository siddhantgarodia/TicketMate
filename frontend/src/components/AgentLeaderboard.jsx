import { Trophy, Users } from "lucide-react";
import { Avatar, CardHeader, EmptyState, ProgressBar, cx } from "../ui/primitives";
import { TINT } from "../ui/chart";
import { CardShell, ExpandButton } from "../ui/Expandable";
import { ROLE } from "../ui/tokens";

export default function AgentLeaderboard({ data, detail }) {
  const sorted = [...data].sort((a, b) => b.tickets_handled - a.tickets_handled);
  return (
    <CardShell detail={detail} title="Agents" icon={Trophy} tint={TINT.orange} width={860} className="card p-5 animate-fade-up">
      <CardHeader
        title="Agents" description="Who reviewed what, how often the AI draft went out as written, and how much it was edited"
        icon={Trophy} tint={TINT.orange} right={<ExpandButton className="-mr-1.5" />}
      />
      {sorted.length === 0 ? (
        <EmptyState icon={Users} title="No reviews yet" className="py-10">No one has reviewed a ticket in this range.</EmptyState>
      ) : (
        <div className="mt-4 overflow-x-auto">
          <table className="w-full">
            <thead>
              <tr className="border-b hairline text-[12px] text-zinc-500">
                <th className="w-8 pb-2 text-left font-medium">#</th>
                <th className="pb-2 text-left font-medium">Agent</th>
                <th className="pb-2 text-left font-medium">Role</th>
                <th className="pb-2 text-right font-medium">Handled</th>
                <th className="w-48 pb-2 pl-6 text-left font-medium">Sent as drafted</th>
                <th className="pb-2 text-right font-medium" title="0 = no edits, 1 = full rewrite">Edit distance</th>
              </tr>
            </thead>
            <tbody>
              {sorted.map((a, i) => {
                const role = ROLE[a.role] || ROLE.specialist;
                return (
                  <tr key={a.user_id} className="border-b border-black/[0.04] last:border-0 transition-colors hover:bg-black/[0.02] animate-fade-up" style={{ animationDelay: `${i * 40}ms` }}>
                    <td className="tabular py-3 text-[13px] text-zinc-400">{i + 1}</td>
                    <td className="py-3">
                      <div className="flex items-center gap-2.5">
                        <Avatar name={a.user_full_name} size="sm" />
                        <div className="min-w-0">
                          <p className="truncate text-[13px] font-medium text-zinc-900">{a.user_full_name}</p>
                          <p className="truncate text-[12px] text-zinc-500">{a.user_email}</p>
                        </div>
                      </div>
                    </td>
                    <td className="py-3">
                      <span className={cx("rounded-full px-2 py-0.5 text-[11px] font-medium", role.chip)}>{role.label}</span>
                    </td>
                    <td className="tabular py-3 text-right text-[13px] font-semibold text-zinc-900">{a.tickets_handled}</td>
                    <td className="py-3 pl-6">
                      <div className="flex items-center gap-2.5">
                        <ProgressBar value={a.approval_rate} className="w-24" delay={i * 60} />
                        <span className="tabular text-[13px] text-zinc-700">{a.approval_rate}%</span>
                      </div>
                    </td>
                    <td className="tabular py-3 text-right text-[13px] text-zinc-600">{a.avg_edit_distance.toFixed(3)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </CardShell>
  );
}
