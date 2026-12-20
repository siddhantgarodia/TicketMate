import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle, ArrowRight, BadgeCheck, Bot, Check, CheckCircle2, Clock, CornerUpLeft, Loader2, Lock, PenLine, RotateCcw, Send,
  ShieldAlert, Sparkles, Wand2, XCircle,
} from "lucide-react";
import KBCitations from "./KBCitations.jsx";
import { approveTicket, editSendTicket, rejectTicket, approveRefund, declineRefund } from "../api.js";
import { getUser } from "../auth.js";
import { AnimatedNumber, Avatar, Badge, Button, Callout, Group, ProgressBar, Row, Skeleton, cx } from "../ui/primitives";
import { useToast, errorText } from "../ui/toast";
import { CATEGORY, PRIORITY, categoryOf } from "../ui/tokens";
import { parseServerDate } from "../time.js";
import { ago } from "./TicketQueue";

const DECISION_LABELS = { full_refund: "Full refund", partial_refund: "Partial refund", service_credit: "Service credit" };
const SUGGESTION = {
  resolve: { label: "Resolve", text: "text-ink-green" },
  escalate: { label: "Escalate", text: "text-ink-red" },
  request_info: { label: "Ask for more info", text: "text-ink-blue" },
};
const isMac = typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.platform);

// A grouped-list section title, as in iOS Settings: small, grey, sentence case.
function SectionTitle({ icon: Icon, children, right }) {
  return (
    <div className="mb-2 flex min-h-[24px] items-center justify-between gap-2 px-1">
      <p className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-zinc-500">
        {Icon && <Icon className="h-3.5 w-3.5" strokeWidth={2.3} />}
        {children}
      </p>
      {right}
    </div>
  );
}

/* ---------- Triage ---------- */

function TriageCard({ classification, draft }) {
  const cat = CATEGORY[classification.category] || CATEGORY.other;
  const pct = Math.round(classification.confidence * 100);
  const tone = pct >= 80 ? "bg-ios-green" : pct >= 60 ? "bg-ios-orange" : "bg-ios-red";
  const suggestion = SUGGESTION[draft?.suggested_action];
  const Icon = cat.icon;
  return (
    <section className="animate-fade-up">
      <SectionTitle icon={Sparkles}>AI triage</SectionTitle>
      <Group>
        <Row label="Category">
          <span className="inline-flex items-center gap-1.5 font-medium"><Icon className={cx("h-3.5 w-3.5", cat.tint.icon)} strokeWidth={2.3} />{cat.label}</span>
        </Row>
        <Row label="Confidence">
          <span className="flex items-center gap-2.5">
            <ProgressBar value={pct} tone={tone} className="w-[120px]" />
            <span className="tabular w-9 text-right font-medium"><AnimatedNumber value={pct} suffix="%" tabular /></span>
          </span>
        </Row>
        {suggestion && <Row label="Suggests"><span className={cx("font-medium", suggestion.text)}>{suggestion.label}</span></Row>}
      </Group>
      {(classification.reasoning || draft?.tone_notes) && (
        <div className="mt-2 space-y-1 px-1 text-[12px] leading-relaxed text-zinc-500">
          {classification.reasoning && <p>{classification.reasoning}</p>}
          {draft?.tone_notes && <p><span className="font-medium text-zinc-600">Tone:</span> {draft.tone_notes}</p>}
        </div>
      )}
    </section>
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
    pending: { label: "Awaiting your decision", icon: Clock, text: "text-ink-orange" },
    approved: { label: "Approved", icon: CheckCircle2, text: "text-ink-green" },
    declined: { label: "Declined", icon: XCircle, text: "text-zinc-500" },
  }[action.status] || {};
  const StateIcon = state.icon;

  return (
    <section className="animate-fade-up">
      <SectionTitle
        right={StateIcon && (
          <span key={action.status} className={cx("inline-flex items-center gap-1 text-[12px] font-semibold animate-fade-in", state.text)}>
            <StateIcon className="h-3.5 w-3.5" strokeWidth={2.4} />{state.label}
          </span>
        )}
      >
        Proposed refund
      </SectionTitle>
      <div className="inset-surface rounded-[18px] p-5">
        <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
          <p className="font-display text-[34px] font-bold leading-none tracking-[-0.03em] text-zinc-900">
            <AnimatedNumber value={action.amount} decimals={2} prefix="$" />
          </p>
          <p className="text-[15px] font-medium text-zinc-500">{DECISION_LABELS[action.decision]}</p>
        </div>
        {action.charge_id && <p className="mt-1.5 font-mono text-[11px] text-zinc-400">Charge {action.charge_id}</p>}
        <p className="mt-3 text-[14px] leading-relaxed text-zinc-700">{action.summary}</p>

        {pending && (
          <>
            <div className="collapsible" data-open={!declining}>
              <div>
                <div className="flex flex-wrap items-center gap-2 pt-4">
                  <Button variant="primary" size="sm" icon={Check} onClick={onApprove} disabled={busy || !canApprove}
                    title={canApprove ? "Approve this refund" : "Refunds over $200 need a senior agent or admin"}>
                    Approve refund
                  </Button>
                  <Button variant="secondary" size="sm" onClick={() => setDeclining(true)} disabled={busy}>Decline</Button>
                  {!canApprove && <span className="text-[12px] text-zinc-500">Ask a senior agent to approve</span>}
                </div>
              </div>
            </div>
            <div className="collapsible" data-open={declining}>
              <div>
                <div className="flex gap-2 pt-4">
                  <input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Why are you declining?"
                    aria-label="Reason for declining" className="field h-8 flex-1 rounded-full px-3.5 text-[13px]" autoFocus={declining} />
                  <Button variant="danger" size="sm" onClick={() => onDecline(reason)} disabled={busy || !reason.trim()}>Decline refund</Button>
                  <Button variant="ghost" size="sm" onClick={() => setDeclining(false)}>Cancel</Button>
                </div>
              </div>
            </div>
          </>
        )}
      </div>
      <div className="mt-2 space-y-1 px-1 text-[12px] leading-relaxed text-zinc-500">
        <p className="flex flex-wrap items-center gap-x-1.5 gap-y-1">
          <BadgeCheck className="h-3.5 w-3.5 text-ios-green" strokeWidth={2.3} />
          Worked out by policy rules, not the AI
          {action.policy_refs.map((p) => (
            <span key={p} className="rounded-full bg-black/[0.05] px-1.5 py-px font-mono text-[10.5px] text-zinc-600">{p}</span>
          ))}
        </p>
        {action.needs_manager && pending && (
          <p className="inline-flex items-center gap-1.5 font-medium text-ink-orange">
            <Lock className="h-3 w-3" strokeWidth={2.4} /> Over $200: a senior agent or admin approves this one
          </p>
        )}
        {action.decline_reason && <p>Declined because: {action.decline_reason}</p>}
      </div>
    </section>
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
          "mx-0.5 inline-flex translate-y-[-1px] items-center rounded-full px-1.5 py-px align-middle font-mono text-[10.5px] transition-colors",
          clickable ? "bg-ios-blue/10 text-ink-blue hover:bg-ios-blue/20" : "cursor-default bg-black/[0.05] text-zinc-500",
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
    ? { label: "Send reply", icon: Send, onClick: sendEdited }
    : isModified
    ? { label: "Send edited reply", icon: Send, onClick: sendEdited }
    : { label: "Approve & send", icon: Check, onClick: approve };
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
      <div className="mx-auto w-full max-w-[720px] px-6 py-8 animate-fade-in">
        <div className="inset-surface rounded-[18px] p-5">
          <div className="flex items-center gap-3">
            <Loader2 className="h-5 w-5 animate-spin text-zinc-400" />
            <div>
              <p className="text-[15px] font-semibold text-zinc-900">Drafting a reply…</p>
              <p className="text-[13px] text-zinc-500">Triage, account lookup and a sourced draft. This updates by itself.</p>
            </div>
          </div>
          <div className="mt-5 space-y-3">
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
      <div className="mx-auto w-full max-w-[720px] px-6 py-8">
        <Callout tone="warn" icon={AlertTriangle} title="No draft for this ticket">
          The pipeline stopped before writing a reply ({ticket.status}). Handle it by hand or escalate it.
        </Callout>
      </div>
    );
  }

  const cat = CATEGORY[categoryOf(ticket)] || CATEGORY.other;
  const pri = PRIORITY[ticket.priority] || PRIORITY.medium;
  // Seeded sample history (backend/seed_history.py): written from templates, not by the AI, and never used as an example.
  const sample = ticket.id?.startsWith("HIST-");
  const replyTitle = (sample ? { approved: "Reply sent", edited_sent: "Original draft", rejected: "Draft, not sent" }
    : { approved: "Reply sent", edited_sent: "Original AI draft", rejected: "AI draft, not sent" })[ticket.status] || (isFallback ? "Your reply" : "Draft reply");

  return (
    <div className="flex h-full min-h-0 flex-col">
      {/* Toolbar */}
      <div className="flex h-[60px] shrink-0 items-center justify-between gap-3 border-b hairline px-6">
        <div className="min-w-0">
          <p className="truncate text-[15px] font-semibold tracking-[-0.01em] text-zinc-900">{ticket.subject}</p>
          <p className="truncate text-[12px] text-zinc-500">{ticket.customer_name} · {ago(ticket.created_at)}</p>
        </div>
        <Badge className={cat.chip} icon={cat.icon}>{cat.label}</Badge>
      </div>

      {/* Body */}
      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className={cx("mx-auto w-full max-w-[720px] space-y-6 px-6 pt-6", isDecided ? "pb-8" : "pb-28")}>
          {/* Below 1600px the conversation column is hidden, so the customer's message leads here */}
          <section className="wide:hidden animate-fade-up">
            <div className="mb-1.5 flex items-center gap-2 px-1">
              <Avatar name={ticket.customer_name} size="sm" />
              <p className="truncate text-[13px] font-semibold text-zinc-900">{ticket.customer_name}</p>
              <p className="min-w-0 truncate text-[12px] text-zinc-400">{ticket.customer_email}</p>
              <span className="ml-auto flex shrink-0 items-center gap-2 text-[12px] text-zinc-400">
                {ticket.priority === "high" && <span className="inline-flex items-center gap-0.5 font-medium text-ink-red"><pri.icon className="h-3 w-3" strokeWidth={2.6} />High</span>}
                <span className="tabular" title={parseServerDate(ticket.created_at)?.toLocaleString()}>{ago(ticket.created_at)}</span>
              </span>
            </div>
            <div className="ml-9 max-w-[88%] rounded-[20px] rounded-tl-[6px] bg-[#E9E9EB]/90 px-4 py-3">
              <p className="whitespace-pre-wrap text-[14px] leading-[1.45] text-zinc-800">{ticket.message}</p>
            </div>
          </section>

          {isDecided && (
            <div className="inset-surface flex items-center gap-3.5 rounded-[18px] p-4 animate-fade-up">
              <span className={cx("inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-white animate-pop", ticket.status === "rejected" ? "bg-ios-red" : "bg-ios-green")}>
                {ticket.status === "rejected" ? <ShieldAlert className="h-5 w-5" /> : <Check className="h-5 w-5" strokeWidth={3} />}
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-[15px] font-semibold text-zinc-900">
                  {{ approved: "Reply sent as drafted", edited_sent: "Edited reply sent", rejected: "Escalated to a person" }[ticket.status]}
                </p>
                <p className="text-[13px] text-zinc-500">
                  {sample
                    ? "Sample history, seeded so the analytics have data. Written from templates, not by the AI."
                    : { approved: "The AI's words went out unchanged.", edited_sent: "Saved as an example: similar tickets will draft closer to your edit.", rejected: "Nothing was sent to the customer." }[ticket.status]}
                </p>
              </div>
              <Button variant="tinted" size="sm" iconRight={ArrowRight} onClick={onNext}>Next ticket</Button>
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
                <span key={c}>{i > 0 && ", "}<span className="rounded bg-ios-orange/15 px-1 font-medium text-zinc-900">{c}</span></span>
              ))}
              . Correct or remove {ticket.unsupported_claims.length === 1 ? "it" : "them"}.
            </Callout>
          )}
          {!isDecided && ticket.draft_rewritten && !ticket.unsupported_claims?.length && (
            <Callout tone="neutral" icon={Wand2}>
              The first draft stated a figure that wasn't in the sources, so the AI rewrote it once. Every figure now has a source.
            </Callout>
          )}

          {/* Reply, laid out like a message being composed in Mail */}
          <section className="animate-fade-up" style={{ animationDelay: "60ms" }}>
            <SectionTitle
              icon={isFallback ? PenLine : Sparkles}
              right={!isDecided && isModified && (
                <Button variant="plain" size="xs" icon={RotateCcw} onClick={() => setDraftText(startText)} className="-mr-2">
                  {isFallback ? "Clear" : "Reset to AI draft"}
                </Button>
              )}
            >
              {replyTitle}
            </SectionTitle>
            <div className="overflow-hidden rounded-[18px] bg-white/85 shadow-[0_0_0_0.5px_rgb(0_0_0/0.08),0_8px_24px_-12px_rgb(15_23_42/0.18)]">
              <div className="flex items-center gap-2 border-b hairline px-4 py-2.5 text-[13px]">
                <span className="text-zinc-400">To:</span>
                <span className="shrink-0 font-medium text-zinc-900">{ticket.customer_name}</span>
                <span className="min-w-0 truncate text-zinc-400">{ticket.customer_email}</span>
                {isModified && !isFallback && <span className="ml-auto text-[12px] font-semibold text-ink-blue animate-pop">Edited</span>}
              </div>

              {isDecided ? (
                <div className="whitespace-pre-wrap px-4 py-4 text-[14.5px] leading-[1.6] text-zinc-800">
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
                  className="block w-full resize-none border-0 bg-transparent px-4 py-4 text-[14.5px] leading-[1.6] text-zinc-800 placeholder:text-zinc-400 focus:outline-none focus:ring-0 disabled:opacity-60"
                  placeholder="Write the reply…"
                />
              )}

              <div className="flex flex-wrap items-center gap-1.5 border-t hairline bg-black/[0.02] px-4 py-2">
                {cited.length > 0 ? (
                  <>
                    <span className="mr-0.5 text-[12px] text-zinc-500">Cites</span>
                    {cited.map((id) => (
                      <button key={id} onClick={() => focusCitation(id)}
                        className="rounded-full bg-ios-blue/10 px-2 py-0.5 font-mono text-[10.5px] text-ink-blue transition-colors hover:bg-ios-blue/20">
                        {id}
                      </button>
                    ))}
                  </>
                ) : (
                  <span className="text-[12px] text-zinc-400">No sources cited</span>
                )}
                <span className="tabular ml-auto text-[12px] text-zinc-400">{words} words</span>
              </div>
            </div>
          </section>

          <KBCitations citations={citations} open={sourcesOpen} onToggle={() => setSourcesOpen((v) => !v)} highlighted={highlighted} cited={cited} />
        </div>
      </div>

      {/* Actions: a floating glass bar; the content fades out beneath it, as under an iOS toolbar */}
      {!isDecided && (
        <>
        <div className="pointer-events-none absolute inset-x-0 bottom-0 z-10 h-28 bg-gradient-to-t from-white/80 via-white/55 to-transparent" />
        <div className="pointer-events-none absolute inset-x-0 bottom-4 z-10 flex justify-center px-4">
          <div className="glass-strong pointer-events-auto flex w-full max-w-[700px] items-center gap-2 rounded-full !bg-white/90 p-1.5 animate-fade-up">
            <Button variant="danger" size="md" icon={CornerUpLeft} onClick={escalate} disabled={loading} title="Don't send; hand the ticket to a person">
              Escalate
            </Button>
            <p className="mx-1 hidden flex-1 text-center text-[12px] leading-snug text-zinc-500 md:block">
              {refundPending
                ? "Decide the refund first. The reply tells the customer what happens to their money."
                : isFallback && !isModified
                ? "The AI didn't draft this one. Write the reply above, or escalate."
                : isModified
                ? isFallback ? "Your reply is saved as an example for future drafts." : "Your edit becomes an example for future drafts."
                : "Edit the text to send your own version."}
            </p>
            <Button variant="primary" size="md" icon={primary.icon} onClick={primary.onClick} disabled={primaryDisabled} loading={loading}
              className="ml-auto min-w-[168px]" title={refundPending ? "Decide the refund first" : isFallback && !isModified ? "Write a reply first" : `${primary.label} (${isMac ? "⌘" : "Ctrl"}+Enter)`}>
              {primary.label}
              {!primaryDisabled && <span className="ml-1 hidden rounded-[5px] bg-white/20 px-1.5 py-px text-[10px] font-medium text-white/85 sm:inline">{isMac ? "⌘" : "Ctrl"} ↵</span>}
            </Button>
          </div>
        </div>
        </>
      )}
    </div>
  );
}
