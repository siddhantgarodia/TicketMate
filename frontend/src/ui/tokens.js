// One place for what each category, status, priority and role looks like, so the queue, the review panel,
// the charts and the tables always agree.
import {
  CreditCard, Wrench, RotateCcw, HelpCircle, CircleDashed, Sparkles, CheckCircle2, PenLine, ShieldAlert,
  AlertTriangle, Loader2, CircleDot, ArrowUp, ArrowRight, ArrowDown,
} from "lucide-react";

export const CATEGORY = {
  billing: { label: "Billing", icon: CreditCard, chip: "bg-sky-50 text-sky-700 ring-sky-600/15", dot: "bg-sky-500", hex: "#0ea5e9", soft: "bg-sky-50", text: "text-sky-700" },
  technical: { label: "Technical", icon: Wrench, chip: "bg-violet-50 text-violet-700 ring-violet-600/15", dot: "bg-violet-500", hex: "#8b5cf6", soft: "bg-violet-50", text: "text-violet-700" },
  refund: { label: "Refund", icon: RotateCcw, chip: "bg-amber-50 text-amber-700 ring-amber-600/20", dot: "bg-amber-500", hex: "#f59e0b", soft: "bg-amber-50", text: "text-amber-700" },
  other: { label: "Other", icon: HelpCircle, chip: "bg-zinc-100 text-zinc-600 ring-zinc-500/15", dot: "bg-zinc-400", hex: "#a1a1aa", soft: "bg-zinc-50", text: "text-zinc-600" },
  unclassified: { label: "Triaging", icon: CircleDashed, chip: "bg-white text-zinc-500 ring-zinc-300/60", dot: "bg-zinc-300", hex: "#d4d4d8", soft: "bg-zinc-50", text: "text-zinc-500" },
};

export const STATUS = {
  new: { label: "New", icon: CircleDot, chip: "bg-white text-zinc-600 ring-zinc-300/70" },
  processing: { label: "Drafting", icon: Loader2, chip: "bg-zinc-100 text-zinc-600 ring-zinc-500/15", live: true },
  draft_ready: { label: "Needs review", icon: Sparkles, chip: "bg-brand-50 text-brand-700 ring-brand-600/15" },
  approved: { label: "Sent", icon: CheckCircle2, chip: "bg-emerald-50 text-emerald-700 ring-emerald-600/15" },
  edited_sent: { label: "Sent with edits", icon: PenLine, chip: "bg-sky-50 text-sky-700 ring-sky-600/15" },
  rejected: { label: "Escalated", icon: ShieldAlert, chip: "bg-rose-50 text-rose-700 ring-rose-600/15" },
  error: { label: "Error", icon: AlertTriangle, chip: "bg-rose-50 text-rose-700 ring-rose-600/15" },
};

export const PRIORITY = {
  high: { label: "High", icon: ArrowUp, chip: "bg-rose-50 text-rose-700 ring-rose-600/15", dot: "bg-rose-500" },
  medium: { label: "Medium", icon: ArrowRight, chip: "bg-amber-50 text-amber-700 ring-amber-600/15", dot: "bg-amber-400" },
  low: { label: "Low", icon: ArrowDown, chip: "bg-emerald-50 text-emerald-700 ring-emerald-600/15", dot: "bg-emerald-500" },
};

export const ROLE = {
  admin: { label: "Admin", chip: "bg-zinc-900 text-white ring-zinc-900" },
  senior: { label: "Senior", chip: "bg-brand-50 text-brand-700 ring-brand-600/15" },
  specialist: { label: "Specialist", chip: "bg-zinc-100 text-zinc-700 ring-zinc-500/15" },
};

export const categoryOf = (ticket) => ticket?.classification?.category || "unclassified";
