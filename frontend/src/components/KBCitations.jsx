import { useEffect, useState } from "react";
import { BookOpen, ChevronDown, Database, FileText } from "lucide-react";
import { Badge, cx } from "../ui/primitives";
import { CATEGORY } from "../ui/tokens";

function SourceCard({ citation, highlighted, index, isCited }) {
  const [open, setOpen] = useState(false);
  const isAccount = citation.chunk_id === "account";
  const cat = CATEGORY[citation.namespace] || CATEGORY.other;
  const Icon = isAccount ? Database : FileText;

  useEffect(() => {
    if (highlighted) setOpen(true);
  }, [highlighted]);

  return (
    <div
      id={`cite-${citation.chunk_id}`}
      style={{ animationDelay: `${index * 35}ms` }}
      className={cx(
        "scroll-mt-24 rounded-xl bg-white ring-1 ring-inset transition-shadow duration-200 animate-fade-up",
        highlighted ? "ring-brand-300 animate-flash" : "ring-zinc-200/80 hover:ring-zinc-300",
      )}
    >
      <button onClick={() => setOpen((v) => !v)} className="flex w-full items-center gap-3 px-3.5 py-2.5 text-left" aria-expanded={open}>
        <span className={cx("inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg", isAccount ? "bg-emerald-50 text-emerald-600" : cat.soft + " " + cat.text)}>
          <Icon className="h-3.5 w-3.5" strokeWidth={2} />
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate text-[13px] font-medium text-zinc-800 first-letter:uppercase">
            {isAccount ? "Customer account" : citation.source_file.replace(/\.md$/, "").replace(/_/g, " ")}
          </p>
          <p className="truncate font-mono text-[10.5px] text-zinc-400">{citation.chunk_id} · {citation.source_file}</p>
        </div>
        {isCited && <Badge className="bg-brand-50 text-brand-700 ring-brand-600/15">Cited</Badge>}
        {!isAccount && <Badge className={cat.chip}>{cat.label} KB</Badge>}
        <ChevronDown className={cx("h-4 w-4 shrink-0 text-zinc-400 transition-transform duration-300 ease-out-expo", open && "rotate-180")} />
      </button>
      <div className="collapsible" data-open={open}>
        <div>
          <p className="whitespace-pre-wrap border-t border-zinc-100 px-3.5 py-3 text-xs leading-relaxed text-zinc-600">{citation.content}</p>
        </div>
      </div>
    </div>
  );
}

export default function KBCitations({ citations, open, onToggle, highlighted, cited = [] }) {
  if (!citations?.length) return null;
  const used = citations.filter((c) => cited.includes(c.chunk_id)).length;
  return (
    <div className="card overflow-hidden">
      <button onClick={onToggle} className="flex w-full items-center gap-2.5 px-4 py-3 text-left transition-colors hover:bg-zinc-50/70" aria-expanded={open}>
        <span className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-zinc-50 text-zinc-500 ring-1 ring-inset ring-zinc-200/80">
          <BookOpen className="h-3.5 w-3.5" />
        </span>
        <div className="flex-1">
          <p className="text-sm font-semibold text-zinc-900">Sources the AI was given</p>
          <p className="text-2xs text-zinc-500">
            {citations.length} sources{cited.length ? ` · ${used} cited in the reply` : ""}
          </p>
        </div>
        <ChevronDown className={cx("h-4 w-4 text-zinc-400 transition-transform duration-300 ease-out-expo", open && "rotate-180")} />
      </button>
      <div className="collapsible" data-open={open}>
        <div>
          <div className="space-y-2 border-t border-zinc-100 bg-zinc-50/50 p-3">
            {citations.map((c, i) => (
              <SourceCard key={`${c.chunk_id}-${i}`} index={i} citation={c} highlighted={highlighted === c.chunk_id} isCited={cited.includes(c.chunk_id)} />
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
