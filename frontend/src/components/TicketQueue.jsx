import { useEffect, useRef } from "react";
import { Plus, Search, SearchX, Inbox, X } from "lucide-react";
import { parseServerDate } from "../time.js";
import { Avatar, Badge, Button, EmptyState, Kbd, SegmentedControl, Skeleton, cx } from "../ui/primitives";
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

function TicketRow({ ticket, selected, onClick, index }) {
  const cat = CATEGORY[categoryOf(ticket)] || CATEGORY.unclassified;
  const status = STATUS[ticket.status] || STATUS.new;
  const pri = PRIORITY[ticket.priority] || PRIORITY.medium;
  const ref = useRef(null);
  const needsReview = ticket.status === "draft_ready";

  useEffect(() => {
    if (selected) ref.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [selected]);

  return (
    <button
      ref={ref}
      onClick={onClick}
      style={{ animationDelay: `${Math.min(index, 12) * 22}ms` }}
      className={cx(
        "group relative w-full px-4 py-3 text-left transition-colors duration-150 animate-fade-up",
        selected ? "bg-brand-50/60" : "hover:bg-zinc-50",
      )}
    >
      <span
        className={cx(
          "absolute left-0 top-2 bottom-2 w-[3px] rounded-r-full bg-brand-500 transition-all duration-300 ease-out-expo",
          selected ? "opacity-100" : "opacity-0 scale-y-50",
        )}
      />
      <div className="flex items-start gap-3">
        <div className="relative">
          <Avatar name={ticket.customer_name} size="sm" />
          {needsReview && <span className="absolute -right-0.5 -top-0.5 h-2.5 w-2.5 rounded-full bg-brand-500 ring-2 ring-white" title="Needs review" />}
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-baseline justify-between gap-2">
            <p className={cx("truncate text-[13px]", needsReview ? "font-semibold text-zinc-900" : "font-medium text-zinc-800")}>
              {ticket.customer_name}
            </p>
            <span className="tabular shrink-0 text-2xs text-zinc-400" title={parseServerDate(ticket.created_at)?.toLocaleString()}>
              {relativeTime(ticket.created_at)}
            </span>
          </div>
          <p className={cx("mt-0.5 truncate text-xs", needsReview ? "text-zinc-700" : "text-zinc-500")}>{ticket.subject}</p>
          <div className="mt-2 flex items-center gap-1.5">
            <Badge className={status.chip} icon={status.icon} spin={status.live}>{status.label}</Badge>
            {ticket.classification && <Badge className={cat.chip} icon={cat.icon}>{cat.label}</Badge>}
            <span className="ml-auto inline-flex items-center gap-1 text-2xs text-zinc-400" title={`${pri.label} priority`}>
              <span className={cx("h-1.5 w-1.5 rounded-full", pri.dot)} />
              {pri.label}
            </span>
          </div>
        </div>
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
      <div className="border-b border-zinc-100 px-4 pb-3 pt-4">
        <div className="flex items-center justify-between">
          <div className="flex items-baseline gap-2">
            <h1 className="text-[15px] font-semibold tracking-[-0.01em] text-zinc-900">Inbox</h1>
            <span className="tabular text-xs text-zinc-400">{total}</span>
          </div>
          <Button variant="dark" size="sm" icon={Plus} onClick={onNew} title="New ticket (N)">
            New ticket
          </Button>
        </div>

        <div className="relative mt-3">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-400" />
          <input
            ref={searchRef}
            value={query}
            onChange={(e) => onQuery(e.target.value)}
            placeholder="Search name, email or subject"
            className="field h-8 pl-8 pr-8 text-[13px]"
          />
          {query ? (
            <button onClick={() => onQuery("")} aria-label="Clear search" className="absolute right-1.5 top-1/2 -translate-y-1/2 rounded p-1 text-zinc-400 hover:text-zinc-700">
              <X className="h-3.5 w-3.5" />
            </button>
          ) : (
            <span className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2"><Kbd>/</Kbd></span>
          )}
        </div>

        <SegmentedControl
          size="sm"
          className="mt-3 w-full [&>button]:flex-1 [&>button]:justify-center"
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
      <div className="flex-1 overflow-y-auto">
        {loading ? (
          <div className="divide-y divide-zinc-100">
            {Array.from({ length: 7 }).map((_, i) => (
              <div key={i} className="flex gap-3 px-4 py-3.5">
                <Skeleton className="h-7 w-7 rounded-full" />
                <div className="flex-1 space-y-2">
                  <div className="flex justify-between"><Skeleton className="h-3.5 w-28" /><Skeleton className="h-3 w-6" /></div>
                  <Skeleton className="h-3 w-44" />
                  <div className="flex gap-1.5"><Skeleton className="h-4 w-16" /><Skeleton className="h-4 w-14" /></div>
                </div>
              </div>
            ))}
          </div>
        ) : tickets.length === 0 ? (
          query ? (
            <EmptyState icon={SearchX} title="No matches">Nothing in this view matches "{query}".</EmptyState>
          ) : (
            <EmptyState icon={Inbox} title={filter === "review" ? "All caught up" : "Nothing here"}>
              {filter === "review" ? "No drafts are waiting for review." : "New tickets will show up here as they arrive."}
            </EmptyState>
          )
        ) : (
          <div className="divide-y divide-zinc-100">
            {tickets.map((t, i) => (
              <TicketRow key={t.id} index={i} ticket={t} selected={t.id === selectedId} onClick={() => onSelect(t.id)} />
            ))}
          </div>
        )}
      </div>

      {/* Footer hint */}
      <div className="hidden items-center justify-center gap-3 border-t border-zinc-100 px-4 py-2 text-2xs text-zinc-400 lg:flex">
        <span className="inline-flex items-center gap-1"><Kbd>J</Kbd><Kbd>K</Kbd> move</span>
        <span className="inline-flex items-center gap-1"><Kbd>/</Kbd> search</span>
        <span className="inline-flex items-center gap-1"><Kbd>N</Kbd> new</span>
      </div>
    </div>
  );
}
