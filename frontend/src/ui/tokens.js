// One place for what each category, status, priority and role looks like, so the queue, the review panel,
// the charts and the tables always agree. Apple system colours: a soft tint behind, the high-contrast ink in front.
import {
  CreditCard, Wrench, RotateCcw, HelpCircle, CircleDashed, Sparkles, CheckCircle2, PenLine, ShieldAlert,
  AlertTriangle, Loader2, CircleDot, ArrowUp, ArrowRight, ArrowDown,
} from "lucide-react";

export const CATEGORY = {
  billing: {
    label: "Billing", icon: CreditCard, chip: "bg-ios-teal/[0.13] text-ink-teal", dot: "bg-ios-teal", hex: "#30B0C7",
    soft: "bg-ios-teal/[0.13]", text: "text-ink-teal", tile: "from-[#5DD3E6] to-[#20A2BA]", tint: { icon: "text-ios-teal", text: "text-ink-teal" },
  },
  technical: {
    label: "Technical", icon: Wrench, chip: "bg-ios-purple/[0.12] text-ink-purple", dot: "bg-ios-purple", hex: "#AF52DE",
    soft: "bg-ios-purple/[0.12]", text: "text-ink-purple", tile: "from-[#C97CF0] to-[#A243D4]", tint: { icon: "text-ios-purple", text: "text-ink-purple" },
  },
  refund: {
    label: "Refund", icon: RotateCcw, chip: "bg-ios-orange/[0.14] text-ink-orange", dot: "bg-ios-orange", hex: "#FF9500",
    soft: "bg-ios-orange/[0.14]", text: "text-ink-orange", tile: "from-[#FFB443] to-[#FF8A00]", tint: { icon: "text-ios-orange", text: "text-ink-orange" },
  },
  other: {
    label: "Other", icon: HelpCircle, chip: "bg-black/[0.06] text-zinc-600", dot: "bg-ios-gray", hex: "#8E8E93",
    soft: "bg-black/[0.05]", text: "text-zinc-600", tile: "from-[#AEAEB2] to-[#8A8A8F]", tint: { icon: "text-zinc-400", text: "text-zinc-700" },
  },
  unclassified: {
    label: "Triaging", icon: CircleDashed, chip: "bg-black/[0.05] text-zinc-500", dot: "bg-zinc-300", hex: "#C7C7CC",
    soft: "bg-black/[0.04]", text: "text-zinc-500", tile: "from-[#C7C7CC] to-[#AEAEB2]", tint: { icon: "text-zinc-400", text: "text-zinc-600" },
  },
};

export const STATUS = {
  new: { label: "New", icon: CircleDot, chip: "bg-black/[0.05] text-zinc-600" },
  processing: { label: "Drafting", icon: Loader2, chip: "bg-black/[0.05] text-zinc-600", live: true },
  draft_ready: { label: "Needs review", icon: Sparkles, chip: "bg-ios-blue/[0.12] text-ink-blue" },
  approved: { label: "Sent", icon: CheckCircle2, chip: "bg-ios-green/[0.14] text-ink-green" },
  edited_sent: { label: "Sent with edits", icon: PenLine, chip: "bg-ios-mint/[0.14] text-ink-mint" },
  rejected: { label: "Escalated", icon: ShieldAlert, chip: "bg-ios-red/[0.10] text-ink-red" },
  error: { label: "Error", icon: AlertTriangle, chip: "bg-ios-red/[0.10] text-ink-red" },
};

export const PRIORITY = {
  high: { label: "High", icon: ArrowUp, chip: "bg-ios-red/[0.10] text-ink-red", dot: "bg-ios-red" },
  medium: { label: "Medium", icon: ArrowRight, chip: "bg-ios-orange/[0.13] text-ink-orange", dot: "bg-ios-orange" },
  low: { label: "Low", icon: ArrowDown, chip: "bg-ios-green/[0.13] text-ink-green", dot: "bg-ios-green" },
};

export const ROLE = {
  admin: { label: "Admin", chip: "bg-ios-purple/[0.12] text-ink-purple" },
  senior: { label: "Senior", chip: "bg-ios-blue/[0.12] text-ink-blue" },
  specialist: { label: "Specialist", chip: "bg-black/[0.06] text-zinc-600" },
};

export const categoryOf = (ticket) => ticket?.classification?.category || "unclassified";
