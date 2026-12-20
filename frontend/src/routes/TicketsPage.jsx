import { useState, useEffect, useCallback, useMemo, useRef } from "react";
import { Inbox, MousePointerClick } from "lucide-react";
import TicketQueue from "../components/TicketQueue";
import TicketDetail from "../components/TicketDetail";
import DraftReviewPanel from "../components/DraftReviewPanel";
import NewTicketModal from "../components/NewTicketModal";
import { listTickets, getTicket, getCitations } from "../api";
import { EmptyState, Kbd } from "../ui/primitives";

const FILTERS = {
  all: () => true,
  review: (t) => t.status === "draft_ready",
  processing: (t) => t.status === "new" || t.status === "processing",
  done: (t) => ["approved", "edited_sent", "rejected"].includes(t.status),
};

const isTyping = (el) => el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.tagName === "SELECT" || el.isContentEditable);

export default function TicketsPage() {
  const [tickets, setTickets] = useState([]);
  const [selectedId, setSelectedId] = useState(null);
  const [selectedTicket, setSelectedTicket] = useState(null);
  const [loading, setLoading] = useState(true);
  const [detailLoading, setDetailLoading] = useState(false);
  const [showModal, setShowModal] = useState(false);
  const [filter, setFilter] = useState("all");
  const [query, setQuery] = useState("");
  const searchRef = useRef(null);
  const selectedRef = useRef({ id: null, status: null });

  // The ticket endpoint does not include citations; fetch them alongside so the review panel can show them.
  // Opening a ticket can change it (the AI drafts it on first open), so the list row is updated to match at once
  // instead of on the next poll.
  const loadTicket = useCallback(async (id) => {
    const [ticket, early] = await Promise.all([getTicket(id), getCitations(id).catch(() => [])]);
    // If this request is the one that drafted the ticket, its citations didn't exist yet when they were fetched.
    const citations = early.length || !ticket.draft?.cited_chunk_ids?.length ? early : await getCitations(id).catch(() => []);
    setTickets((ts) => ts.map((t) => (t.id === ticket.id ? { ...t, ...ticket } : t)));
    return { ...ticket, citations };
  }, []);

  const fetchTickets = useCallback(async () => {
    try {
      const data = await listTickets();
      setTickets(data);
      // If the open ticket changed state in the background (the AI finished drafting), refresh it.
      const sel = selectedRef.current;
      const fresh = data.find((t) => t.id === sel.id);
      if (fresh && sel.status && fresh.status !== sel.status) {
        const t = await loadTicket(fresh.id);
        if (selectedRef.current.id === t.id) setSelectedTicket(t);
      }
    } catch (err) {
      console.error("Failed to fetch tickets:", err);
    } finally {
      setLoading(false);
    }
  }, [loadTicket]);

  useEffect(() => {
    fetchTickets();
    const interval = setInterval(fetchTickets, 8000);
    return () => clearInterval(interval);
  }, [fetchTickets]);

  useEffect(() => {
    selectedRef.current = { id: selectedTicket?.id ?? selectedId, status: selectedTicket?.status ?? null };
  }, [selectedId, selectedTicket]);

  const handleSelect = useCallback(async (id) => {
    setSelectedId(id);
    setDetailLoading(true);
    try {
      const ticket = await loadTicket(id);
      setSelectedTicket(ticket);
    } catch (err) {
      console.error("Failed to fetch ticket:", err);
    } finally {
      setDetailLoading(false);
    }
  }, [loadTicket]);

  async function handleAction() {
    await fetchTickets();
    if (selectedId) setSelectedTicket(await loadTicket(selectedId));
  }

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return tickets.filter(FILTERS[filter]).filter((t) =>
      !q || [t.customer_name, t.customer_email, t.subject, t.id].some((v) => v?.toLowerCase().includes(q)));
  }, [tickets, filter, query]);

  const counts = useMemo(() => Object.fromEntries(Object.entries(FILTERS).map(([k, f]) => [k, tickets.filter(f).length])), [tickets]);

  function move(step) {
    if (!visible.length) return;
    const idx = visible.findIndex((t) => t.id === selectedId);
    const next = visible[Math.max(0, Math.min(visible.length - 1, idx === -1 ? 0 : idx + step))];
    if (next && next.id !== selectedId) handleSelect(next.id);
  }

  function handleNext() {
    move(1);
  }

  // Keyboard: J / K move through the list, / searches, N opens a new ticket.
  useEffect(() => {
    const onKey = (e) => {
      if (e.metaKey || e.ctrlKey || e.altKey || showModal) return;
      if (isTyping(document.activeElement)) {
        if (e.key === "Escape") document.activeElement.blur();
        return;
      }
      if (e.key === "j" || e.key === "ArrowDown") { e.preventDefault(); move(1); }
      else if (e.key === "k" || e.key === "ArrowUp") { e.preventDefault(); move(-1); }
      else if (e.key === "/") { e.preventDefault(); searchRef.current?.focus(); }
      else if (e.key === "n") { e.preventDefault(); setShowModal(true); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  return (
    <div className="flex h-full gap-2.5 overflow-hidden">
      {/* Queue */}
      <section className="glass flex w-[340px] shrink-0 flex-col overflow-hidden rounded-[22px]">
        <TicketQueue
          tickets={visible}
          total={tickets.length}
          counts={counts}
          filter={filter}
          onFilter={setFilter}
          query={query}
          onQuery={setQuery}
          searchRef={searchRef}
          selectedId={selectedId}
          onSelect={handleSelect}
          onNew={() => setShowModal(true)}
          loading={loading}
        />
      </section>

      {/* Conversation */}
      <section className="glass hidden w-[360px] shrink-0 flex-col overflow-hidden rounded-[22px] wide:flex">
        {selectedId ? (
          <TicketDetail ticket={selectedTicket} loading={detailLoading && selectedTicket?.id !== selectedId} />
        ) : (
          <EmptyState icon={MousePointerClick} title="No conversation selected" className="h-full">
            Choose one from the list, or press <Kbd>J</Kbd> to open the first.
          </EmptyState>
        )}
      </section>

      {/* Review */}
      <section className="glass relative flex min-w-0 flex-1 flex-col overflow-hidden rounded-[22px]">
        {selectedTicket ? (
          <DraftReviewPanel key={selectedTicket.id} ticket={selectedTicket} onAction={handleAction} onNext={handleNext} />
        ) : (
          <EmptyState icon={Inbox} title="No ticket selected" className="h-full">
            The AI draft, its sources and any refund show up here. Move with <Kbd>J</Kbd> <Kbd>K</Kbd>, search with <Kbd>/</Kbd>,
            write a new ticket with <Kbd>N</Kbd>.
          </EmptyState>
        )}
      </section>

      {showModal && (
        <NewTicketModal
          onClose={() => setShowModal(false)}
          onCreated={(ticket) => {
            setShowModal(false);
            setFilter("all");
            fetchTickets();
            handleSelect(ticket.id);
          }}
        />
      )}
    </div>
  );
}
