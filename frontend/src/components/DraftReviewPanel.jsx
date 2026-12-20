import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle, ArrowRight, BadgeCheck, Bot, Check, CheckCircle2, CornerUpLeft, Lock, PenLine, RotateCcw, Send,
  ShieldAlert, Sparkles, Wand2, XCircle,
} from "lucide-react";
import KBCitations from "./KBCitations.jsx";
import { approveTicket, editSendTicket, rejectTicket, approveRefund, declineRefund } from "../api.js";
import { getUser } from "../auth.js";
import { AnimatedNumber, Avatar, Badge, Button, Callout, ProgressBar, Skeleton, cx } from "../ui/primitives";
import { useToast, errorText } from "../ui/toast";
import { CATEGORY, PRIORITY, categoryOf } from "../ui/tokens";
import { parseServerDate } from "../time.js";
import { ago } from "./TicketQueue";

const DECISION_LABELS = { full_refund: "Full refund", partial_refund: "Partial refund", service_credit: "Service credit" };
const SUGGESTION = {
  resolve: { label: "Resolve", chip: "bg-emerald-50 text-emerald-700 ring-emerald-600/15" },
  escalate: { label: "Escalate", chip: "bg-rose-50 text-rose-700 ring-rose-600/15" },
  request_info: { label: "Ask for info", chip: "bg-sky-50 text-sky-700 ring-sky-600/15" },
};
const isMac = typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.platform);

/* ---------- Triage ---------- */

function TriageCard({ classification, draft }) {
  const cat = CATEGORY[classification.category] || CATEGORY.other;
  const pct = Math.round(classification.confidence * 100);
  const tone = pct >= 80 ? "bg-emerald-500" : pct >= 60 ? "bg-amber-400" : "bg-rose-400";
  const suggestion = SUGGESTION[draft?.suggested_action];
  const Icon = cat.icon;
  return (
    <div className="card p-4 animate-fade-up">
      <div className="flex items-center gap-3">
        <span className={cx("inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl", cat.soft, cat.text)}>
          <Icon className="h-[18px] w-[18px]" strokeWidth={2} />
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <p className="text-sm font-semibold text-zinc-900">{cat.label}</p>
            <span className="text-2xs text-zinc-400">AI triage</span>
          </div>
          <div className="mt-1.5 flex items-center gap-2.5">
            <ProgressBar value={pct} tone={tone} className="max-w-[180px]" />
            <span className="tabular whitespace-nowrap text-xs font-medium text-zinc-600"><AnimatedNumber value={pct} suffix="%" tabular /> confident</span>
          </div>
        </div>
        {suggestion && (
          <div className="text-right">
            <p className="text-2xs text-zinc-400">Suggests</p>
            <Badge className={cx("mt-1", suggestion.chip)}>{suggestion.label}</Badge>
          </div>
        )}
      </div>
      {classification.reasoning && (
        <p className="mt-3 border-l-2 border-zinc-200 pl-3 text-xs leading-relaxed text-zinc-500">{classification.reasoning}</p>
      )}
      {draft?.tone_notes && (
        <p className="mt-2 text-2xs text-zinc-400"><span className="font-medium text-zinc-500">Tone:</span> {draft.tone_notes}</p>
      )}
    </div>
  );
}

/* ---------- Refund ---------- */

function RefundCard({ action, onApprove, onDecline, busy }) {
  const [declining, setDeclining] = useState(false);
  const [reason, setReason] = useState("");
  const user = getUser();
  const canApprove = !action.needs_manager || ["senior", "admin"].includes(user?.role);
  const pending = action.status === "pending";
  const state = {
    pending: { label: "Awaiting your decision", chip: "bg-amber-50 text-amber-700 ring-amber-600/20", ring: "ring-amber-300/70", glow: "from-amber-50" },
    approved: { label: "Approved", chip: "bg-emerald-50 text-emerald-700 ring-emerald-600/15", ring: "ring-emerald-200", glow: "from-emerald-50" },
    declined: { label: "Declined", chip: "bg-zinc-100 text-zinc-600 ring-zinc-500/15", ring: "ring-zinc-200", glow: "from-zinc-50" },
  }[action.status] || {};

  return (
    <div className={cx("relative overflow-hidden rounded-xl bg-white shadow-card ring-1 ring-inset animate-fade-up", state.ring)}>
      <div className={cx("absolute inset-x-0 top-0 h-20 bg-gradient-to-b to-transparent", state.glow)} />
      <div className="relative p-4">
        <div className="flex items-center justify-between">
          <p className="eyebrow">Proposed refund</p>
          <Badge className={state.chip} icon={action.status === "approved" ? CheckCircle2 : action.status === "declined" ? XCircle : null}>
            {state.label}
          </Badge>
        </div>

        <div className="mt-2 flex flex-wrap items-baseline gap-x-3 gap-y-1">
          <p className="text-[28px] font-semibold tracking-[-0.03em] text-zinc-900">
            <AnimatedNumber value={action.amount} decimals={2} prefix="$" />
          </p>
          <p className="text-sm font-medium text-zinc-600">{DECISION_LABELS[action.decision]}</p>
          {action.charge_id && <span className="rounded-md bg-zinc-100 px-1.5 py-0.5 font-mono text-[10.5px] text-zinc-600">{action.charge_id}</span>}
        </div>
        <p className="mt-2 text-[13px] leading-relaxed text-zinc-700">{action.summary}</p>

        <div className="mt-3 flex flex-wrap items-center gap-1.5">
          <span className="inline-flex items-center gap-1 text-2xs text-zinc-500"><BadgeCheck className="h-3.5 w-3.5 text-emerald-500" /> Worked out by policy rules, not the AI</span>
          {action.policy_refs.map((p) => (
            <span key={p} className="rounded-md bg-white px-1.5 py-0.5 font-mono text-[10.5px] text-zinc-600 ring-1 ring-inset ring-zinc-200">{p}</span>
          ))}
        </div>

        {action.needs_manager && pending && (
          <p className="mt-2 inline-flex items-center gap-1.5 text-2xs font-medium text-amber-700">
            <Lock className="h-3 w-3" /> Over $200: a senior agent or admin approves this one
          </p>
        )}
        {action.decline_reason && <p className="mt-2 text-xs text-zinc-500">Declined because: {action.decline_reason}</p>}

        {pending && (
          <>
            <div className="collapsible" data-open={!declining}>
              <div>
                <div className="flex gap-2 pt-4">
                  <Button variant="success" size="sm" icon={Check} onClick={onApprove} disabled={busy || !canApprove}
                    title={canApprove ? "Approve this refund" : "Refunds over $200 need a senior agent or admin"}>
                    Approve refund
                  </Button>
                  <Button variant="secondary" size="sm" onClick={() => setDeclining(true)} disabled={busy}>Decline</Button>
                  {!canApprove && <span className="self-center text-2xs text-zinc-500">Ask a senior agent to approve</span>}
                </div>
              </div>
            </div>
            <div className="collapsible" data-open={declining}>
              <div>
                <div className="flex gap-2 pt-4">
                  <input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Why are you declining?"
                    className="field h-8 flex-1 text-[13px]" autoFocus={declining} />
                  <Button variant="dark" size="sm" onClick={() => onDecline(reason)} disabled={busy || !reason.trim()}>Decline refund</Button>
                  <Button variant="ghost" size="sm" onClick={() => setDeclining(false)}>Cancel</Button>
                </div>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

/* ---------- Reply ---------- */

function CitedText({ text, known, onCite }) {
  if (!text) return null;
  return text.split(/(\[[^\]]+\])/g).map((part, i) => {
    const id = /^\[[^\]]+\]$/.test(part) ? part.slice(1, -1) : null;
    if (!id) return <span key={i}>{part}</span>;
    const clickable = known.has(id);
    return (
      <button
        key={i}
        type="button"
        onClick={() => clickable && onCite(id)}
        className={cx(
          "mx-0.5 inline-flex translate-y-[-1px] items-center rounded-md px-1.5 py-px align-middle font-mono text-[10.5px] ring-1 ring-inset transition-colors",
          clickable ? "bg-brand-50 text-brand-700 ring-brand-600/15 hover:bg-brand-100" : "cursor-default bg-zinc-100 text-zinc-500 ring-zinc-500/10",
        )}
        title={clickable ? "Show this source" : "Not one of the sources"}
      >
        {id.length > 22 ? id.slice(0, 22) + "…" : id}
      </button>
    );
  });
}

function useAutosize(ref, value) {
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.max(200, el.scrollHeight + 2)}px`;
  }, [ref, value]);
}

/* ---------- Panel ---------- */

export default function DraftReviewPanel({ ticket, onAction, onNext }) {
  const toast = useToast();
  const draft = ticket?.draft;
  const classification = ticket?.classification;
  const citations = ticket?.citations || [];
  // The fallback draft is a note to the agent, so the editor starts empty for them to write the reply.
  const isFallback = !!draft && draft.confidence === 0 && !citations.length;
  const decided = ["approved", "edited_sent", "rejected"].includes(ticket?.status);
  const startText = isFallback && !decided ? "" : draft?.response_text || "";
  const [draftText, setDraftText] = useState(startText);
  const [loading, setLoading] = useState(false);
  const [sourcesOpen, setSourcesOpen] = useState(false);
  const [highlighted, setHighlighted] = useState(null);
  const textareaRef = useRef(null);
  useAutosize(textareaRef, draftText);

  useEffect(() => setDraftText(startText), [ticket?.id, startText]);

  const original = draft?.response_text || "";
  const isModified = draftText !== original && draftText.trim() !== "";
  const action = ticket?.proposed_action;
  const refundPending = action?.status === "pending";
  const isDecided = ["approved", "edited_sent", "rejected"].includes(ticket?.status);
  const known = useMemo(() => new Set(citations.map((c) => c.chunk_id)), [citations]);
  const cited = useMemo(() => [...new Set([...draftText.matchAll(/\[([^\]]+)\]/g)].map((m) => m[1]).filter((id) => known.has(id)))], [draftText, known]);
  const words = draftText.trim() ? draftText.trim().split(/\s+/).length : 0;

  function focusCitation(id) {
    setSourcesOpen(true);
    setHighlighted(null);
    requestAnimationFrame(() => {
      setHighlighted(id);
      setTimeout(() => document.getElementById(`cite-${id}`)?.scrollIntoView({ behavior: "smooth", block: "center" }), 120);
    });
    setTimeout(() => setHighlighted((h) => (h === id ? null : h)), 1600);
  }

  async function run(fn, success, description, type = "success") {
    setLoading(true);
    try {
      await fn();
      toast(success, { type, description });
      await onAction(ticket.id);
    } catch (e) {
      toast("That didn't go through", { type: "error", description: errorText(e) });
    } finally {
      setLoading(false);
    }
  }

  const approve = () => run(() => approveTicket(ticket.id), "Reply sent", `${ticket.customer_name} will receive the AI draft as written.`);
  const sendEdited = () => run(() => editSendTicket(ticket.id, draftText), "Edited reply sent", "Your edit is saved as an example for future drafts.");
  const escalate = () => run(() => rejectTicket(ticket.id, "Rejected by agent"), "Escalated", "The ticket is with a person now; the draft was not sent.", "info");
  const decideRefund = (ok, reason) =>
    run(() => (ok ? approveRefund(ticket.id) : declineRefund(ticket.id, reason)),
      ok ? "Refund approved" : "Refund declined",
      ok ? "You can send the reply now." : "Check the reply still matches before you send it.", ok ? "success" : "info");

  const primary = isFallback
    ? { label: "Send reply", icon: Send, onClick: sendEdited, variant: "primary" }
    : isModified
    ? { label: "Send edited reply", icon: Send, onClick: sendEdited, variant: "primary" }
    : { label: "Approve & send", icon: Check, onClick: approve, variant: "success" };
  const primaryDisabled = loading || refundPending || (isFallback && !isModified);

  function onEditorKey(e) {
    if ((e.metaKey || e.ctrlKey) && e.key === "Enter" && !primaryDisabled) {
      e.preventDefault();
      primary.onClick();
    }
  }

  /* Still being drafted */
  if (ticket.status === "new" || ticket.status === "processing") {
    return (
      <div className="mx-auto w-full max-w-3xl px-6 py-8 animate-fade-in">
        <div className="card overflow-hidden">
          <div className="flex items-center gap-3 border-b border-zinc-100 px-5 py-4">
            <span className="relative inline-flex h-9 w-9 items-center justify-center rounded-xl bg-brand-50 text-brand-600">
              <Bot className="h-[18px] w-[18px]" />
              <span className="absolute -right-0.5 -top-0.5 h-2.5 w-2.5 rounded-full bg-brand-500 ring-2 ring-white animate-pulse" />
            </span>
            <div>
              <p className="text-sm font-semibold text-zinc-900">The AI is working on this ticket</p>
              <p className="text-xs text-zinc-500">Triage, account lookup and a sourced draft. This page updates by itself.</p>
            </div>
          </div>
          <div className="space-y-3 p-5">
            <Skeleton className="h-3.5 w-1/3" />
            <Skeleton className="h-3 w-full" />
            <Skeleton className="h-3 w-[92%]" />
            <Skeleton className="h-3 w-[84%]" />
            <Skeleton className="h-3 w-2/3" />
          </div>
        </div>
      </div>
    );
  }

  if (!draft) {
    return (
      <div className="mx-auto w-full max-w-3xl px-6 py-8">
        <Callout tone="warn" icon={AlertTriangle} title="No draft for this ticket">
          The pipeline stopped before writing a reply ({ticket.status}). Handle it by hand or escalate it.
        </Callout>
      </div>
    );
  }

  const cat = CATEGORY[categoryOf(ticket)] || CATEGORY.other;
  const pri = PRIORITY[ticket.priority] || PRIORITY.medium;

  return (
    <div className="flex h-full min-h-0 flex-col">
      {/* Header */}
      <div className="flex h-14 shrink-0 items-center justify-between border-b border-zinc-200/80 bg-white/80 px-6 backdrop-blur">
        <div className="flex min-w-0 items-center gap-2">
          <Sparkles className="h-4 w-4 text-brand-500" />
          <p className="whitespace-nowrap text-sm font-semibold text-zinc-900">AI review</p>
          <span className="text-zinc-300">/</span>
          <p className="truncate text-sm text-zinc-500">{ticket.subject}</p>
        </div>
        <Badge className={cat.chip} icon={cat.icon}>{cat.label}</Badge>
      </div>

      {/* Body */}
      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto w-full max-w-3xl space-y-4 px-6 py-6">
          {/* Below 1600px the conversation column is hidden, so the customer's message leads here */}
          <div className="card p-4 wide:hidden animate-fade-up">
            <div className="flex items-center gap-2.5">
              <Avatar name={ticket.customer_name} size="sm" />
              <div className="min-w-0 flex-1">
                <p className="truncate text-[13px] font-medium text-zinc-900">{ticket.customer_name}</p>
                <p className="truncate text-2xs text-zinc-500">{ticket.customer_email}</p>
              </div>
              <Badge className={pri.chip} icon={pri.icon}>{pri.label}</Badge>
              <span className="tabular text-2xs text-zinc-400" title={parseServerDate(ticket.created_at)?.toLocaleString()}>{ago(ticket.created_at)}</span>
            </div>
            <p className="mt-3 text-[13px] font-semibold text-zinc-900">{ticket.subject}</p>
            <p className="mt-1 whitespace-pre-wrap text-[13px] leading-relaxed text-zinc-700">{ticket.message}</p>
          </div>

          {isDecided && (
            <div className={cx(
              "flex items-center gap-3 rounded-xl px-4 py-3.5 ring-1 ring-inset animate-fade-up",
              ticket.status === "rejected" ? "bg-rose-50 ring-rose-600/15" : "bg-emerald-50 ring-emerald-600/15",
            )}>
              <span className={cx("inline-flex h-8 w-8 items-center justify-center rounded-full text-white animate-pop", ticket.status === "rejected" ? "bg-rose-500" : "bg-emerald-500")}>
                {ticket.status === "rejected" ? <ShieldAlert className="h-4 w-4" /> : <Check className="h-4 w-4" strokeWidth={3} />}
              </span>
              <div className="flex-1">
                <p className={cx("text-sm font-semibold", ticket.status === "rejected" ? "text-rose-900" : "text-emerald-900")}>
                  {{ approved: "Reply sent as drafted", edited_sent: "Edited reply sent", rejected: "Escalated to a person" }[ticket.status]}
                </p>
                <p className={cx("text-xs", ticket.status === "rejected" ? "text-rose-700" : "text-emerald-700")}>
                  {{ approved: "The AI's words went out unchanged.", edited_sent: "Saved as an example: similar tickets will draft closer to your edit.", rejected: "Nothing was sent to the customer." }[ticket.status]}
                </p>
              </div>
              <Button variant="secondary" size="sm" iconRight={ArrowRight} onClick={onNext}>Next ticket</Button>
            </div>
          )}
          {classification && !isFallback && <TriageCard classification={classification} draft={draft} />}

          {isFallback && (
            <Callout tone="neutral" icon={Bot} title="Over to you: the AI didn't draft this one">
              It wasn't confident enough to reply on its own. Write the reply below, or escalate.
              {classification?.reasoning && <span className="mt-1 block text-zinc-500">Triage note: {classification.reasoning}</span>}
            </Callout>
          )}

          {action && <RefundCard action={action} busy={loading} onApprove={() => decideRefund(true)} onDecline={(r) => decideRefund(false, r)} />}

          {!isDecided && ticket.unsupported_claims?.length > 0 && (
            <Callout tone="warn" icon={AlertTriangle} title="Check before sending">
              {ticket.unsupported_claims.length === 1 ? "This figure does" : "These figures do"} not appear in any source the AI was given:{" "}
              {ticket.unsupported_claims.map((c, i) => (
                <span key={c}>{i > 0 && ", "}<span className="rounded bg-amber-100/80 px-1 font-medium">{c}</span></span>
              ))}
              . Correct or remove {ticket.unsupported_claims.length === 1 ? "it" : "them"}.
            </Callout>
          )}
          {!isDecided && ticket.draft_rewritten && !ticket.unsupported_claims?.length && (
            <Callout tone="neutral" icon={Wand2}>
              The first draft stated a figure that wasn't in the sources, so the AI rewrote it once. Every figure now has a source.
            </Callout>
          )}

          {/* Reply */}
          <div className="card overflow-hidden animate-fade-up" style={{ animationDelay: "60ms" }}>
            <div className="flex items-center justify-between border-b border-zinc-100 px-4 py-2.5">
              <div className="flex items-center gap-2">
                <PenLine className="h-3.5 w-3.5 text-zinc-400" />
                <p className="text-[13px] font-semibold text-zinc-900">
                  {{ approved: "Reply sent", edited_sent: "Original AI draft", rejected: "AI draft, not sent" }[ticket.status] || (isFallback ? "Your reply" : "Draft reply")}
                </p>
                <span className="text-2xs text-zinc-400">to {ticket.customer_email}</span>
                {isModified && !isFallback && <Badge className="bg-sky-50 text-sky-700 ring-sky-600/15 animate-pop">Edited</Badge>}
              </div>
              {!isDecided && isModified && (
                <Button variant="ghost" size="xs" icon={RotateCcw} onClick={() => setDraftText(startText)}>{isFallback ? "Clear" : "Reset to AI draft"}</Button>
              )}
            </div>

            {isDecided ? (
              <div className="whitespace-pre-wrap px-4 py-4 text-[13.5px] leading-relaxed text-zinc-800">
                <CitedText text={draftText} known={known} onCite={focusCitation} />
              </div>
            ) : (
              <textarea
                ref={textareaRef}
                value={draftText}
                onChange={(e) => setDraftText(e.target.value)}
                onKeyDown={onEditorKey}
                disabled={loading}
                aria-label="Reply to the customer"
                spellCheck
                className="block w-full resize-none border-0 bg-transparent px-4 py-4 text-[13.5px] leading-relaxed text-zinc-800 placeholder:text-zinc-400 focus:outline-none focus:ring-0 disabled:opacity-60"
                placeholder="Write the reply…"
              />
            )}

            <div className="flex flex-wrap items-center gap-2 border-t border-zinc-100 bg-zinc-50/60 px-4 py-2">
              {cited.length > 0 ? (
                <>
                  <span className="text-2xs text-zinc-500">Cites</span>
                  {cited.map((id) => (
                    <button key={id} onClick={() => focusCitation(id)}
                      className="rounded-md bg-white px-1.5 py-0.5 font-mono text-[10.5px] text-brand-700 ring-1 ring-inset ring-brand-600/15 transition-colors hover:bg-brand-50">
                      {id}
                    </button>
                  ))}
                </>
              ) : (
                <span className="text-2xs text-zinc-400">No sources cited</span>
              )}
              <span className="tabular ml-auto text-2xs text-zinc-400">{words} words</span>
            </div>
          </div>

          <KBCitations citations={citations} open={sourcesOpen} onToggle={() => setSourcesOpen((v) => !v)} highlighted={highlighted} cited={cited} />

        </div>
      </div>

      {/* Actions */}
      {!isDecided && (
        <div className="shrink-0 border-t border-zinc-200/80 bg-white/90 backdrop-blur">
          <div className="mx-auto flex w-full max-w-3xl items-center gap-2 px-6 py-3">
            <Button variant="danger" size="md" icon={CornerUpLeft} onClick={escalate} disabled={loading} title="Don't send; hand the ticket to a person">
              Escalate
            </Button>
            <p className="mx-2 hidden flex-1 text-center text-2xs leading-snug text-zinc-500 md:block">
              {refundPending
                ? "Decide the refund first. The reply tells the customer what happens to their money."
                : isFallback && !isModified
                ? "The AI didn't draft this one. Write the reply above, or escalate."
                : isModified
                ? isFallback ? "Your reply is saved as an example for future drafts." : "Your edit becomes an example for future drafts."
                : "Edit the text to send your own version."}
            </p>
            <Button variant={primary.variant} size="md" icon={primary.icon} onClick={primary.onClick} disabled={primaryDisabled} loading={loading}
              className="ml-auto min-w-[168px]" title={refundPending ? "Decide the refund first" : isFallback && !isModified ? "Write a reply first" : `${primary.label} (${isMac ? "⌘" : "Ctrl"}+Enter)`}>
              {primary.label}
              {!primaryDisabled && <span className="ml-1 hidden rounded-md bg-white/15 px-1.5 py-px text-[10px] font-medium text-white/80 ring-1 ring-inset ring-white/20 sm:inline">{isMac ? "⌘" : "Ctrl"} ↵</span>}
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
