import { useState } from "react";
import { Check, Copy, Hash, Mail } from "lucide-react";
import { parseServerDate } from "../time.js";
import { Avatar, Badge, Skeleton, cx } from "../ui/primitives";
import { CATEGORY, PRIORITY, STATUS, categoryOf } from "../ui/tokens";
import { ago } from "./TicketQueue";

function formatDate(dateStr) {
  if (!dateStr) return "—";
  return parseServerDate(dateStr).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
}

function CopyButton({ value, label }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      onClick={() => {
        navigator.clipboard?.writeText(value);
        setCopied(true);
        setTimeout(() => setCopied(false), 1400);
      }}
      title={copied ? "Copied" : `Copy ${label}`}
      aria-label={`Copy ${label}`}
      className="rounded p-1 text-zinc-400 opacity-0 transition-all duration-150 hover:bg-zinc-100 hover:text-zinc-700 group-hover:opacity-100"
    >
      {copied ? <Check className="h-3 w-3 text-emerald-600 animate-pop" /> : <Copy className="h-3 w-3" />}
    </button>
  );
}

function Fact({ label, children }) {
  return (
    <div>
      <p className="text-2xs text-zinc-500">{label}</p>
      <div className="mt-1 text-[13px] text-zinc-800">{children}</div>
    </div>
  );
}

// What actually happened to this ticket, built only from timestamps and state the API returns.
function Timeline({ ticket }) {
  const resolvedLabel = { approved: "Reply sent", edited_sent: "Edited reply sent", rejected: "Escalated to a person" }[ticket.status];
  const steps = [
    { label: "Received", when: formatDate(ticket.created_at), done: true },
    { label: ticket.classification ? `Triaged as ${CATEGORY[ticket.classification.category]?.label || ticket.classification.category}` : "Triaging", done: !!ticket.classification },
    {
      label: !ticket.draft ? "Drafting" : ticket.draft.confidence === 0 && !ticket.citations?.length ? "Handed to a person, no AI draft" : "Draft ready for review",
      done: !!ticket.draft,
    },
    { label: resolvedLabel || "Awaiting a decision", when: ticket.resolved_at ? formatDate(ticket.resolved_at) : null, done: !!resolvedLabel },
  ];
  return (
    <ol className="relative space-y-3.5">
      <span className="absolute left-[5px] top-1.5 bottom-1.5 w-px bg-zinc-200" />
      {steps.map((s, i) => (
        <li key={i} className="relative flex items-start gap-3 animate-fade-up" style={{ animationDelay: `${i * 50}ms` }}>
          <span className={cx("relative mt-1 h-[11px] w-[11px] shrink-0 rounded-full ring-[3px] ring-white", s.done ? "bg-brand-500" : "bg-zinc-200")} />
          <div className="flex flex-1 items-baseline justify-between gap-2">
            <p className={cx("text-xs", s.done ? "text-zinc-800" : "text-zinc-400")}>{s.label}</p>
            {s.when && <p className="tabular text-2xs text-zinc-400">{s.when}</p>}
          </div>
        </li>
      ))}
    </ol>
  );
}

export default function TicketDetail({ ticket, loading }) {
  if (loading || !ticket) {
    return (
      <div className="space-y-5 p-6">
        <div className="flex items-center gap-3">
          <Skeleton className="h-11 w-11 rounded-full" />
          <div className="space-y-2"><Skeleton className="h-4 w-32" /><Skeleton className="h-3 w-44" /></div>
        </div>
        <Skeleton className="h-5 w-3/4" />
        <div className="grid grid-cols-2 gap-4">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-9" />)}</div>
        <Skeleton className="h-32 rounded-2xl" />
      </div>
    );
  }

  const cat = CATEGORY[categoryOf(ticket)] || CATEGORY.unclassified;
  const status = STATUS[ticket.status] || STATUS.new;
  const pri = PRIORITY[ticket.priority] || PRIORITY.medium;

  return (
    <div key={ticket.id} className="flex h-full flex-col overflow-y-auto animate-fade-in">
      {/* Customer */}
      <div className="border-b border-zinc-100 px-6 pb-5 pt-6">
        <div className="flex items-center gap-3">
          <Avatar name={ticket.customer_name} size="lg" />
          <div className="min-w-0 flex-1">
            <p className="truncate text-[15px] font-semibold text-zinc-900">{ticket.customer_name}</p>
            <div className="group flex items-center gap-1">
              <a href={`mailto:${ticket.customer_email}`} className="inline-flex min-w-0 items-center gap-1 truncate text-xs text-zinc-500 transition-colors hover:text-brand-600">
                <Mail className="h-3 w-3 shrink-0" />
                <span className="truncate">{ticket.customer_email}</span>
              </a>
              <CopyButton value={ticket.customer_email} label="email" />
            </div>
          </div>
        </div>

        <h2 className="mt-5 text-[17px] font-semibold leading-snug tracking-[-0.015em] text-zinc-900">{ticket.subject}</h2>

        <div className="mt-4 grid grid-cols-2 gap-x-4 gap-y-3.5">
          <Fact label="Status"><Badge className={status.chip} icon={status.icon} spin={status.live}>{status.label}</Badge></Fact>
          <Fact label="Category"><Badge className={cat.chip} icon={cat.icon}>{cat.label}</Badge></Fact>
          <Fact label="Priority"><Badge className={pri.chip} icon={pri.icon}>{pri.label}</Badge></Fact>
          <Fact label="Received">
            <span className="tabular" title={formatDate(ticket.created_at)}>{ago(ticket.created_at)}</span>
          </Fact>
        </div>
      </div>

      {/* Message */}
      <div className="px-6 py-5">
        <p className="eyebrow mb-3">Customer message</p>
        <div className="flex gap-2.5">
          <Avatar name={ticket.customer_name} size="sm" className="mt-0.5 ring-0" />
          <div className="min-w-0 flex-1">
            <div className="rounded-2xl rounded-tl-md bg-zinc-50 px-4 py-3 ring-1 ring-inset ring-zinc-200/70">
              <p className="whitespace-pre-wrap text-[13.5px] leading-relaxed text-zinc-800">{ticket.message}</p>
            </div>
            <p className="mt-1.5 pl-1 text-2xs text-zinc-400">{formatDate(ticket.created_at)} · via email</p>
          </div>
        </div>
      </div>

      {/* Activity */}
      <div className="mt-auto border-t border-zinc-100 px-6 py-5">
        <div className="mb-4 flex items-center justify-between">
          <p className="eyebrow">Activity</p>
          <span className="group inline-flex items-center gap-0.5 font-mono text-2xs text-zinc-400">
            <Hash className="h-3 w-3" />{ticket.id}
            <CopyButton value={ticket.id} label="ticket ID" />
          </span>
        </div>
        <Timeline ticket={ticket} />
      </div>
    </div>
  );
}
