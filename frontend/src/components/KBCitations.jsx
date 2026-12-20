import { useEffect, useState } from "react";
import { BookOpen, ChevronRight, Database, FileText } from "lucide-react";
import { IconTile, cx } from "../ui/primitives";
import { CATEGORY } from "../ui/tokens";

// One source as a row in a grouped list; it opens in place to show the text the AI saw.
function SourceRow({ citation, highlighted, index, isCited }) {
  const [open, setOpen] = useState(false);
  const isAccount = citation.chunk_id === "account";
  const cat = CATEGORY[citation.namespace] || CATEGORY.other;

  useEffect(() => {
    if (highlighted) setOpen(true);
  }, [highlighted]);

  return (
    <div
      id={`cite-${citation.chunk_id}`}
      style={{ animationDelay: `${index * 35}ms` }}
      className={cx("scroll-mt-24 animate-fade-up", highlighted && "animate-flash")}
    >
      <button onClick={() => setOpen((v) => !v)} className="flex w-full items-center gap-3 px-3.5 py-2.5 text-left transition-colors hover:bg-black/[0.025]" aria-expanded={open}>
        <IconTile icon={isAccount ? Database : FileText} gradient={isAccount ? "from-[#5EDB7E] to-[#2BB24C]" : cat.tile} size="sm" />
        <div className="min-w-0 flex-1">
          <p className="truncate text-[13px] font-medium text-zinc-900 first-letter:uppercase">
            {isAccount ? "Customer account" : citation.source_file.replace(/\.md$/, "").replace(/_/g, " ")}
          </p>
          <p className="truncate font-mono text-[10.5px] text-zinc-400">{citation.chunk_id}{isAccount ? "" : ` · ${cat.label} knowledge base`}</p>
        </div>
        {isCited && <span className="text-[12px] font-medium text-ink-blue">Cited</span>}
        <ChevronRight className={cx("h-4 w-4 shrink-0 text-zinc-300 transition-transform duration-300 ease-out-expo", open && "rotate-90")} strokeWidth={2.4} />
      </button>
      <div className="collapsible" data-open={open}>
        <div>
          <p className="mx-3.5 mb-3 whitespace-pre-wrap rounded-[10px] bg-black/[0.03] px-3 py-2.5 text-[12.5px] leading-relaxed text-zinc-600">{citation.content}</p>
        </div>
      </div>
    </div>
  );
}

export default function KBCitations({ citations, open, onToggle, highlighted, cited = [] }) {
  if (!citations?.length) return null;
  const used = citations.filter((c) => cited.includes(c.chunk_id)).length;
  return (
    <div className="inset-surface overflow-hidden rounded-[18px] animate-fade-up">
      <button onClick={onToggle} className="flex w-full items-center gap-3 px-3.5 py-3 text-left transition-colors hover:bg-black/[0.025]" aria-expanded={open}>
        <IconTile icon={BookOpen} gradient="from-[#8E8E93] to-[#6E6E73]" size="sm" />
        <div className="flex-1">
          <p className="text-[14px] font-semibold text-zinc-900">Sources the AI was given</p>
          <p className="text-[12px] text-zinc-500">
            {citations.length} sources{cited.length ? `, ${used} cited in the reply` : ""}
          </p>
        </div>
        <ChevronRight className={cx("h-4 w-4 text-zinc-300 transition-transform duration-300 ease-out-expo", open && "rotate-90")} strokeWidth={2.4} />
      </button>
      <div className="collapsible" data-open={open}>
        <div>
          <div className="divide-y divide-black/[0.06] border-t hairline">
            {citations.map((c, i) => (
              <SourceRow key={`${c.chunk_id}-${i}`} index={i} citation={c} highlighted={highlighted === c.chunk_id} isCited={cited.includes(c.chunk_id)} />
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
