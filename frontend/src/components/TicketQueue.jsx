import { useEffect, useRef } from "react";
import { Search, SearchX, Inbox, SquarePen, X } from "lucide-react";
import { parseServerDate } from "../time.js";
import { EmptyState, IconButton, Kbd, SegmentedControl, Skeleton, cx } from "../ui/primitives";
import { CATEGORY, PRIORITY, STATUS, categoryOf } from "../ui/tokens";

export function relativeTime(dateStr) {
  if (!dateStr) return "";
  const diff = Date.now() - parseServerDate(dateStr).getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return "now";
  if (mins < 60) return `${mins}m`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h`;
  const days = Math.floor(hrs / 24);
  return days < 30 ? `${days}d` : parseServerDate(dateStr).toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

// "just now", "5m ago", "3d ago", or a date for anything older than a month.
export function ago(dateStr) {
  const r = relativeTime(dateStr);
  if (!r) return "";
  if (r === "now") return "just now";
  return /^\d/.test(r) ? `${r} ago` : `on ${r}`;
}

// What the meta line says about where the ticket is. Only review and escalation get colour.
const STATE_TONE = { draft_ready: "text-ink-blue", rejected: "text-ink-red", error: "text-ink-red" };

// A row like Mail's: blue dot for "needs you", sender, time, subject and a two-line preview.
function TicketRow({ ticket, selected, onClick, index }) {
  const cat = CATEGORY[categoryOf(ticket)] || CATEGORY.unclassified;
  const status = STATUS[ticket.status] || STATUS.new;
  const pri = PRIORITY[ticket.priority] || PRIORITY.medium;
  const ref = useRef(null);
  const needsReview = ticket.status === "draft_ready";
  const StatusIcon = status.icon;
  const CatIcon = cat.icon;

  useEffect(() => {
    if (selected) ref.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [selected]);

  return (
    <button
      ref={ref}
      onClick={onClick}
      aria-current={selected || undefined}
      style={{ animationDelay: `${Math.min(index, 12) * 22}ms` }}
      className={cx(
        "relative w-full rounded-[14px] py-2.5 pl-7 pr-3 text-left transition-colors duration-150 animate-fade-up",
        selected ? "bg-ios-blue text-white shadow-[0_6px_16px_-6px_rgb(0_122_255/0.55)]" : "hover:bg-black/[0.04]",
      )}
    >
      {needsReview && (
        <span className={cx("absolute left-2.5 top-[15px] h-2.5 w-2.5 rounded-full", selected ? "bg-white" : "bg-ios-blue")}>
          <span className="sr-only">Needs review</span>
        </span>
      )}
      <div className="flex items-baseline justify-between gap-2">
        <p className={cx("truncate text-[14px] font-semibold", selected ? "text-white" : "text-zinc-900")}>{ticket.customer_name}</p>
        <span className={cx("tabular shrink-0 text-[12px]", selected ? "text-white/80" : "text-zinc-400")} title={parseServerDate(ticket.created_at)?.toLocaleString()}>
          {relativeTime(ticket.created_at)}
        </span>
      </div>
      <p className={cx("truncate text-[13px]", selected ? "text-white" : needsReview ? "font-medium text-zinc-900" : "text-zinc-700")}>{ticket.subject}</p>
      <p className={cx("mt-0.5 line-clamp-2 text-[13px] leading-snug", selected ? "text-white/75" : "text-zinc-500")}>{ticket.message}</p>
      <div className={cx("mt-1.5 flex items-center gap-2.5 text-[11.5px] font-medium", selected ? "text-white/85" : "text-zinc-500")}>
        <span className={cx("inline-flex items-center gap-1", !selected && STATE_TONE[ticket.status])}>
          <StatusIcon className={cx("h-3 w-3", status.live && "animate-spin")} strokeWidth={2.4} />
          {status.label}
        </span>
        {ticket.classification && (
          <span className="inline-flex items-center gap-1">
            <CatIcon className={cx("h-3 w-3", !selected && cat.tint.icon)} strokeWidth={2.4} />
            {cat.label}
          </span>
        )}
        {ticket.priority === "high" && (
          <span className={cx("ml-auto inline-flex items-center gap-0.5", !selected && "text-ink-red")} title="High priority">
            <pri.icon className="h-3 w-3" strokeWidth={2.6} />
            High
          </span>
        )}
      </div>
    </button>
  );
}

export default function TicketQueue({
  tickets, total, counts, filter, onFilter, query, onQuery, searchRef, selectedId, onSelect, onNew, loading,
}) {
  return (
    <div className="flex h-full flex-col">
      {/* Header */}
      <div className="px-4 pb-3 pt-4">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="font-display text-[24px] font-bold leading-tight tracking-[-0.025em] text-zinc-900">Inbox</h1>
            <p className="tabular text-[12px] text-zinc-500">
              {total} {total === 1 ? "ticket" : "tickets"}{counts.review ? `, ${counts.review} to review` : ""}
            </p>
          </div>
          <IconButton icon={SquarePen} label="New ticket (N)" onClick={onNew} className="h-9 w-9 text-ios-blue hover:text-brand-700" />
        </div>

        <div className="relative mt-3">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" strokeWidth={2.2} />
          <input
            ref={searchRef}
            value={query}
            onChange={(e) => onQuery(e.target.value)}
            placeholder="Search"
            aria-label="Search name, email or subject"
            className="search-field h-8 pl-8 pr-8"
          />
          {query ? (
            <button
              onClick={() => onQuery("")}
              aria-label="Clear search"
              className="absolute right-2 top-1/2 inline-flex h-4 w-4 -translate-y-1/2 items-center justify-center rounded-full bg-zinc-400 text-white hover:bg-zinc-500"
            >
              <X className="h-2.5 w-2.5" strokeWidth={3} />
            </button>
          ) : (
            <span className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2"><Kbd>/</Kbd></span>
          )}
        </div>

        <SegmentedControl
          size="sm"
          className="mt-3 w-full [&>button]:flex-1"
          value={filter}
          onChange={onFilter}
          options={[
            { value: "all", label: "All", count: counts.all },
            { value: "review", label: "Review", count: counts.review },
            { value: "processing", label: "New", count: counts.processing },
            { value: "done", label: "Done", count: counts.done },
          ]}
        />
      </div>

      {/* List */}
      <div className="flex-1 overflow-y-auto px-2 pb-2">
        {loading ? (
          <div className="space-y-1">
            {Array.from({ length: 7 }).map((_, i) => (
              <div key={i} className="space-y-2 py-3 pl-7 pr-3">
                <div className="flex justify-between"><Skeleton className="h-3.5 w-28" /><Skeleton className="h-3 w-6" /></div>
                <Skeleton className="h-3 w-44" />
                <Skeleton className="h-3 w-full" />
              </div>
            ))}
          </div>
        ) : tickets.length === 0 ? (
          query ? (
            <EmptyState icon={SearchX} title="No Results">Nothing in this view matches “{query}”.</EmptyState>
          ) : (
            <EmptyState icon={Inbox} title={filter === "review" ? "All caught up" : "No tickets"}>
              {filter === "review" ? "No drafts are waiting for review." : "New tickets show up here as they arrive."}
            </EmptyState>
          )
        ) : (
          <div className="space-y-0.5">
            {tickets.map((t, i) => (
              <TicketRow key={t.id} index={i} ticket={t} selected={t.id === selectedId} onClick={() => onSelect(t.id)} />
            ))}
          </div>
        )}
      </div>

      {/* Footer hint */}
      <div className="hidden items-center justify-center gap-3 border-t hairline px-4 py-2 text-[11px] text-zinc-400 lg:flex">
        <span className="inline-flex items-center gap-1"><Kbd>J</Kbd><Kbd>K</Kbd> move</span>
        <span className="inline-flex items-center gap-1"><Kbd>/</Kbd> search</span>
        <span className="inline-flex items-center gap-1"><Kbd>N</Kbd> new</span>
      </div>
    </div>
  );
}
