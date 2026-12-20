import { useState } from "react";
import { Check, Copy, Mail } from "lucide-react";
import { parseServerDate } from "../time.js";
import { Avatar, Group, Row, Skeleton, cx } from "../ui/primitives";
import { CATEGORY, PRIORITY, STATUS, categoryOf } from "../ui/tokens";
import { ago } from "./TicketQueue";

function formatDate(dateStr) {
  if (!dateStr) return "—";
  return parseServerDate(dateStr).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
}

function CopyButton({ value, label, className }) {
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
      className={cx("rounded-full p-1 text-zinc-400 transition-colors duration-150 hover:bg-black/[0.05] hover:text-zinc-800", className)}
    >
      {copied ? <Check className="h-3 w-3 text-ios-green animate-pop" strokeWidth={3} /> : <Copy className="h-3 w-3" />}
    </button>
  );
}

const SectionTitle = ({ children, right }) => (
  <div className="mb-2 flex items-center justify-between px-1">
    <p className="text-[13px] font-semibold text-zinc-500">{children}</p>
    {right}
  </div>
);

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
    <ol className="inset-surface relative space-y-3 rounded-[14px] px-3.5 py-3">
      <span className="absolute bottom-5 left-[19px] top-5 w-px bg-black/[0.08]" />
      {steps.map((s, i) => (
        <li key={i} className="relative flex items-start gap-3 animate-fade-up" style={{ animationDelay: `${i * 50}ms` }}>
          <span className={cx("relative mt-[3px] inline-flex h-[11px] w-[11px] shrink-0 rounded-full ring-[3px] ring-white", s.done ? "bg-ios-blue" : "bg-zinc-300")} />
          <div className="flex flex-1 items-baseline justify-between gap-2">
            <p className={cx("text-[13px]", s.done ? "text-zinc-900" : "text-zinc-400")}>{s.label}</p>
            {s.when && <p className="tabular text-[11px] text-zinc-400">{s.when}</p>}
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
        <div className="flex flex-col items-center gap-3 pt-4">
          <Skeleton className="h-16 w-16 rounded-full" />
          <Skeleton className="h-4 w-32" />
          <Skeleton className="h-3 w-44" />
        </div>
        <Skeleton className="h-28 rounded-[20px]" />
        <Skeleton className="h-40 rounded-[14px]" />
      </div>
    );
  }

  const cat = CATEGORY[categoryOf(ticket)] || CATEGORY.unclassified;
  const status = STATUS[ticket.status] || STATUS.new;
  const pri = PRIORITY[ticket.priority] || PRIORITY.medium;

  return (
    <div key={ticket.id} className="flex h-full flex-col overflow-y-auto px-4 pb-5 animate-fade-in">
      {/* Contact card */}
      <div className="flex flex-col items-center px-2 pb-5 pt-7 text-center">
        <Avatar name={ticket.customer_name} size="xl" />
        <p className="mt-3 text-[20px] font-bold tracking-[-0.02em] text-zinc-900">{ticket.customer_name}</p>
        <div className="mt-0.5 flex max-w-full items-center gap-0.5">
          <a href={`mailto:${ticket.customer_email}`} className="inline-flex min-w-0 items-center gap-1 text-[13px] text-ios-blue hover:underline">
            <Mail className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate">{ticket.customer_email}</span>
          </a>
          <CopyButton value={ticket.customer_email} label="email" />
        </div>
      </div>

      {/* Message, as an incoming bubble */}
      <SectionTitle>Message</SectionTitle>
      <div className="max-w-[94%] rounded-[20px] rounded-bl-[6px] bg-[#E9E9EB]/90 px-4 py-3">
        <p className="text-[14px] font-semibold leading-snug text-zinc-900">{ticket.subject}</p>
        <p className="mt-1 whitespace-pre-wrap text-[14px] leading-[1.45] text-zinc-800">{ticket.message}</p>
      </div>
      <p className="mb-5 mt-1.5 px-2 text-[11px] text-zinc-400">{formatDate(ticket.created_at)} · Email</p>

      {/* Details */}
      <SectionTitle>Details</SectionTitle>
      <Group className="mb-5">
        <Row label="Status">
          <span className="inline-flex items-center gap-1.5"><status.icon className={cx("h-3.5 w-3.5 text-zinc-400", status.live && "animate-spin")} strokeWidth={2.2} />{status.label}</span>
        </Row>
        <Row label="Category">
          <span className="inline-flex items-center gap-1.5"><cat.icon className={cx("h-3.5 w-3.5", cat.tint.icon)} strokeWidth={2.2} />{cat.label}</span>
        </Row>
        <Row label="Priority">
          <span className={cx("inline-flex items-center gap-1", ticket.priority === "high" && "text-ink-red")}><pri.icon className="h-3.5 w-3.5" strokeWidth={2.2} />{pri.label}</span>
        </Row>
        <Row label="Received"><span className="tabular" title={formatDate(ticket.created_at)}>{ago(ticket.created_at)}</span></Row>
        <Row label="Ticket ID">
          <span className="inline-flex items-center gap-0.5 font-mono text-[11.5px] text-zinc-500">
            <span className="max-w-[150px] truncate">{ticket.id}</span>
            <CopyButton value={ticket.id} label="ticket ID" />
          </span>
        </Row>
      </Group>

      {/* Activity */}
      <SectionTitle>Activity</SectionTitle>
      <Timeline ticket={ticket} />
    </div>
  );
}
