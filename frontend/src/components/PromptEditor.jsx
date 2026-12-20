import { useRef } from "react";
import { Check, Plus } from "lucide-react";
import { cx } from "../ui/primitives";

// Mirrors backend/schemas/persona.py: the drafting step fills these five; {kb_context} and {message} are required.
export const PROMPT_FIELDS = [
  { name: "kb_context", required: true, hint: "Help-centre passages retrieved for the ticket" },
  { name: "message", required: true, hint: "The customer's message" },
  { name: "few_shot_block", hint: "Past replies agents edited, as examples" },
  { name: "customer_name", hint: "The customer's name" },
  { name: "subject", hint: "The ticket subject" },
];

// A hint only; the server's check is the one that counts.
export function checkPrompt(text) {
  const stripped = text.replace(/\{\{|\}\}/g, "");
  const used = new Set([...stripped.matchAll(/\{([^{}]*)\}/g)].map((m) => m[1]));
  const missing = PROMPT_FIELDS.filter((f) => f.required && !used.has(f.name)).map((f) => f.name);
  const unknown = [...used].filter((u) => !PROMPT_FIELDS.some((f) => f.name === u));
  return { used, missing, unknown, ok: !missing.length && !unknown.length && text.trim().length >= 50 };
}

export default function PromptEditor({ value, onChange, rows = 14, autoFocus }) {
  const ref = useRef(null);
  const { used, missing, unknown } = checkPrompt(value);

  function insert(name) {
    const el = ref.current;
    const token = `{${name}}`;
    if (!el) return onChange(value + token);
    const { selectionStart: a, selectionEnd: b } = el;
    onChange(value.slice(0, a) + token + value.slice(b));
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(a + token.length, a + token.length);
    });
  }

  return (
    <div className="overflow-hidden rounded-xl bg-white ring-1 ring-inset ring-zinc-200 transition-shadow focus-within:shadow-focus focus-within:ring-brand-400">
      <div className="flex flex-wrap items-center gap-1.5 border-b border-zinc-100 bg-zinc-50/70 px-3 py-2">
        <span className="mr-1 text-2xs text-zinc-500">Insert</span>
        {PROMPT_FIELDS.map((f) => {
          const present = used.has(f.name);
          return (
            <button
              key={f.name}
              type="button"
              onClick={() => insert(f.name)}
              title={f.hint + (f.required ? " (required)" : "")}
              className={cx(
                "inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 font-mono text-[10.5px] ring-1 ring-inset transition-colors",
                present ? "bg-emerald-50 text-emerald-700 ring-emerald-600/15" : f.required ? "bg-amber-50 text-amber-800 ring-amber-600/25" : "bg-white text-zinc-600 ring-zinc-200 hover:bg-zinc-100",
              )}
            >
              {present ? <Check className="h-3 w-3" /> : <Plus className="h-3 w-3" />}
              {`{${f.name}}`}
            </button>
          );
        })}
      </div>
      <textarea
        ref={ref}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        rows={rows}
        autoFocus={autoFocus}
        aria-label="Prompt template"
        spellCheck={false}
        className="block w-full resize-y border-0 bg-transparent px-3.5 py-3 font-mono text-xs leading-relaxed text-zinc-800 focus:outline-none focus:ring-0"
      />
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-zinc-100 px-3 py-1.5 text-2xs">
        {missing.length > 0 && <span className="text-amber-700">Needs {missing.map((m) => `{${m}}`).join(" and ")}</span>}
        {unknown.length > 0 && (
          <span className="text-rose-600">
            Unknown {unknown.map((u) => `{${u}}`).join(", ")}: write literal braces as {"{{ }}"}
          </span>
        )}
        {!missing.length && !unknown.length && <span className="text-emerald-700">Placeholders look right</span>}
        <span className="tabular ml-auto text-zinc-400">{value.length.toLocaleString()} / 10,000</span>
      </div>
    </div>
  );
}
