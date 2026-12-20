import { useState, useEffect } from "react";
import { AlertCircle, ChevronDown, FlaskConical, Pencil, Save } from "lucide-react";
import { listPersonas, updatePersona, listExperiments } from "../api";
import { parseServerDate } from "../time.js";
import ExperimentPanel from "../components/ExperimentPanel";
import PromptEditor, { checkPrompt } from "../components/PromptEditor";
import { ago } from "../components/TicketQueue";
import { Badge, Button, Callout, LiveDot, PageHeader, Skeleton, cx } from "../ui/primitives";
import { useToast, errorText } from "../ui/toast";
import { CATEGORY } from "../ui/tokens";

const runningLabel = (n) => (n === 0 ? "No tests running" : n === 1 ? "1 test running" : `${n} tests running`);

function PersonaCard({ persona: p, experiments, editing, draft, setDraft, saving, onEdit, onCancel, onSave, onReload, index }) {
  const [expanded, setExpanded] = useState(false);
  const cat = CATEGORY[p.category] || CATEGORY.other;
  const Icon = cat.icon;
  const running = experiments.find((e) => e.status === "running");
  const check = checkPrompt(draft);

  return (
    <div className="card overflow-hidden animate-fade-up" style={{ animationDelay: `${index * 60}ms` }}>
      <div className="flex items-start justify-between gap-4 p-5">
        <div className="flex items-center gap-3">
          <span className={cx("inline-flex h-10 w-10 items-center justify-center rounded-xl", cat.soft, cat.text)}>
            <Icon className="h-5 w-5" strokeWidth={2} />
          </span>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-[15px] font-semibold text-zinc-900">{cat.label} specialist</h2>
              <Badge className="bg-zinc-100 text-zinc-600 ring-zinc-500/15">v{p.version}</Badge>
              {running && (
                <Badge className="bg-brand-50 text-brand-700 ring-brand-600/15">
                  <LiveDot /> A/B test running
                </Badge>
              )}
            </div>
            <p className="mt-0.5 text-xs text-zinc-500" title={parseServerDate(p.updated_at).toLocaleString()}>
              Updated {ago(p.updated_at)}
            </p>
          </div>
        </div>
        {editing ? (
          <div className="flex gap-2">
            <Button variant="ghost" size="sm" onClick={onCancel} disabled={saving}>Cancel</Button>
            <Button variant="primary" size="sm" icon={Save} onClick={onSave} loading={saving} disabled={saving || !check.ok || draft === p.prompt_template}>
              Save as v{p.version + 1}
            </Button>
          </div>
        ) : (
          <Button variant="secondary" size="sm" icon={Pencil} onClick={onEdit}>Edit prompt</Button>
        )}
      </div>

      <div className="px-5 pb-5">
        {editing ? (
          <div className="animate-fade-in">
            <PromptEditor value={draft} onChange={setDraft} autoFocus />
            <p className="mt-2 text-2xs text-zinc-500">Saving makes this the live prompt for every new {cat.label.toLowerCase()} ticket. The old version stays in the audit log.</p>
          </div>
        ) : (
          <div className="relative">
            <pre
              className={cx(
                "whitespace-pre-wrap rounded-xl bg-zinc-50 p-4 font-mono text-xs leading-relaxed text-zinc-600 ring-1 ring-inset ring-zinc-200/70 transition-[max-height] duration-500 ease-out-expo",
                expanded ? "max-h-[2000px]" : "max-h-36 overflow-hidden fade-mask-b",
              )}
            >
              {p.prompt_template.split(/(\{[a-z_]+\})/g).map((part, i) =>
                /^\{[a-z_]+\}$/.test(part) ? <span key={i} className="rounded bg-brand-50 px-0.5 text-brand-700">{part}</span> : part,
              )}
            </pre>
            <button
              onClick={() => setExpanded((v) => !v)}
              className="mt-2 inline-flex items-center gap-1 text-xs font-medium text-zinc-500 transition-colors hover:text-zinc-900"
            >
              {expanded ? "Show less" : "Show the full prompt"}
              <ChevronDown className={cx("h-3.5 w-3.5 transition-transform duration-300", expanded && "rotate-180")} />
            </button>
          </div>
        )}
      </div>

      {!editing && (
        <div className="border-t border-zinc-100 bg-zinc-50/40 px-5 py-4">
          <ExperimentPanel persona={p} experiments={experiments} onChange={onReload} />
        </div>
      )}
    </div>
  );
}

export default function PersonasPage() {
  const toast = useToast();
  const [personas, setPersonas] = useState([]);
  const [experiments, setExperiments] = useState([]);
  const [editing, setEditing] = useState(null);
  const [draft, setDraft] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  function reload() {
    return Promise.all([listPersonas(), listExperiments()])
      .then(([p, e]) => {
        setPersonas(p);
        setExperiments(e);
      })
      .catch(() => setError("Couldn't load the personas. Refresh to try again."));
  }

  useEffect(() => {
    reload().finally(() => setLoading(false));
  }, []);

  function startEdit(p) {
    setEditing(p.category);
    setDraft(p.prompt_template);
  }

  function cancelEdit() {
    setEditing(null);
    setDraft("");
  }

  async function saveEdit() {
    setSaving(true);
    try {
      const updated = await updatePersona(editing, { prompt_template: draft });
      setPersonas((prev) => prev.map((p) => (p.category === editing ? updated : p)));
      toast(`${CATEGORY[editing]?.label || editing} prompt saved`, { description: `Version ${updated.version} is now live for new tickets.` });
      setEditing(null);
      setDraft("");
    } catch (err) {
      toast("Couldn't save the prompt", { type: "error", description: errorText(err) });
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="mx-auto max-w-4xl">
      <PageHeader
        eyebrow="Configuration"
        title="Personas"
        description="The prompt each specialist agent drafts with. Edit one directly, or A/B test a variant against it on live tickets."
        actions={
          <span className="hidden items-center gap-1.5 text-xs text-zinc-500 sm:inline-flex">
            <FlaskConical className="h-3.5 w-3.5" /> {runningLabel(experiments.filter((e) => e.status === "running").length)}
          </span>
        }
      />

      {error && <Callout tone="danger" icon={AlertCircle} className="mb-4">{error}</Callout>}

      {loading ? (
        <div className="space-y-4">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-64 rounded-xl" />)}</div>
      ) : (
        <div className="space-y-5">
          {personas.map((p, i) => (
            <PersonaCard
              key={p.category}
              index={i}
              persona={p}
              experiments={experiments.filter((e) => e.category === p.category)}
              editing={editing === p.category}
              draft={draft}
              setDraft={setDraft}
              saving={saving}
              onEdit={() => startEdit(p)}
              onCancel={cancelEdit}
              onSave={saveEdit}
              onReload={reload}
            />
          ))}
        </div>
      )}
    </div>
  );
}
