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
    <div className="overflow-hidden rounded-[14px] bg-white/85 shadow-[0_0_0_0.5px_rgb(0_0_0/0.12)] transition-shadow focus-within:shadow-[0_0_0_1px_#0A84FF,0_0_0_4px_rgb(0_122_255/0.2)]">
      <div className="flex flex-wrap items-center gap-1.5 border-b hairline bg-black/[0.025] px-3 py-2">
        <span className="mr-1 text-[12px] text-zinc-500">Insert</span>
        {PROMPT_FIELDS.map((f) => {
          const present = used.has(f.name);
          return (
            <button
              key={f.name}
              type="button"
              onClick={() => insert(f.name)}
              title={f.hint + (f.required ? " (required)" : "")}
              className={cx(
                "inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-mono text-[10.5px] transition-colors",
                present ? "bg-ios-green/[0.13] text-ink-green" : f.required ? "bg-ios-orange/[0.14] text-ink-orange" : "bg-black/[0.05] text-zinc-600 hover:bg-black/[0.08]",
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
        className="block w-full resize-y border-0 bg-transparent px-3.5 py-3 font-mono text-[12px] leading-relaxed text-zinc-800 focus:outline-none focus:ring-0"
      />
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 border-t hairline px-3 py-1.5 text-[12px]">
        {missing.length > 0 && <span className="text-ink-orange">Needs {missing.map((m) => `{${m}}`).join(" and ")}</span>}
        {unknown.length > 0 && (
          <span className="text-ink-red">
            Unknown {unknown.map((u) => `{${u}}`).join(", ")}: write literal braces as {"{{ }}"}
          </span>
        )}
        {!missing.length && !unknown.length && <span className="text-ink-green">Placeholders look right</span>}
        <span className="tabular ml-auto text-zinc-400">{value.length.toLocaleString()} / 10,000</span>
      </div>
    </div>
  );
}
