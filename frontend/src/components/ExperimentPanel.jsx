import { useState } from "react";
import { AlertTriangle, CheckCircle2, FlaskConical, Hourglass, Play, Square, Trophy } from "lucide-react";
import { startExperiment, stopExperiment } from "../api";
import PromptEditor, { checkPrompt } from "./PromptEditor";
import { Badge, Button, Callout, Field, LiveDot, ProgressBar, cx } from "../ui/primitives";
import { useToast, errorText } from "../ui/toast";

const pct = (v) => (v == null ? "–" : `${(v * 100).toFixed(1)}%`);
const LIFTS = [0.05, 0.1, 0.15, 0.2];

function VariantCard({ label, tag, stats, target, index }) {
  return (
    <div className="inset-surface rounded-[16px] p-4 animate-fade-up" style={{ animationDelay: `${index * 60}ms` }}>
      <div className="flex items-center gap-2">
        <span className={cx("inline-flex h-6 w-6 items-center justify-center rounded-full text-[12px] font-bold text-white", stats.variant === "A" ? "bg-zinc-500" : "bg-ios-blue")}>
          {stats.variant}
        </span>
        <p className="text-[14px] font-semibold text-zinc-900">{label}</p>
        <span className="text-[12px] text-zinc-400">{tag}</span>
      </div>
      <div className="mt-3 flex items-baseline justify-between">
        <p className="font-display text-[24px] font-bold tracking-[-0.025em] text-zinc-900">{pct(stats.sent_unchanged_rate)}</p>
        <p className="text-[12px] text-zinc-500">sent unchanged</p>
      </div>
      <div className="mt-2.5">
        <ProgressBar value={stats.reviewed} max={target} tone={stats.variant === "A" ? "bg-zinc-500" : "bg-ios-blue"} delay={index * 80} />
        <p className="tabular mt-1.5 text-[12px] text-zinc-500">{stats.reviewed} of {target} reviewed · {stats.drafted} drafted</p>
      </div>
      <dl className="mt-3 grid grid-cols-2 gap-2 border-t hairline pt-2.5 text-[12px]">
        <div><dt className="text-zinc-500">Rejected</dt><dd className="tabular mt-0.5 font-medium text-zinc-800">{pct(stats.rejection_rate)}</dd></div>
        <div><dt className="text-zinc-500">Mean edit distance</dt><dd className="tabular mt-0.5 font-medium text-zinc-800">{stats.mean_edit_distance ?? "–"}</dd></div>
      </dl>
    </div>
  );
}

// A/B test of this category's persona prompt. Results and the statistics come from backend/experiments.py.
export default function ExperimentPanel({ persona, experiments, onChange }) {
  const toast = useToast();
  const running = experiments.find((e) => e.status === "running");
  const past = experiments.filter((e) => e.status === "stopped");
  const [form, setForm] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [confirmEarly, setConfirmEarly] = useState(false);

  async function start() {
    setBusy(true);
    setError("");
    try {
      await startExperiment({ category: persona.category, ...form, min_detectable_lift: Number(form.min_detectable_lift) });
      setForm(null);
      toast("A/B test started", { description: `Half of new ${persona.category} tickets now draft with variant B.` });
      onChange();
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  }

  async function stop(promoteB) {
    if (promoteB && !running.ready && !confirmEarly) {
      setConfirmEarly(true);
      return;
    }
    setBusy(true);
    setError("");
    try {
      await stopExperiment(running.id, promoteB);
      setConfirmEarly(false);
      toast(promoteB ? "Variant B is now the live prompt" : "Test stopped, A stays live", { type: promoteB ? "success" : "info" });
      onChange();
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  }

  const formCheck = form && checkPrompt(form.variant_b_prompt);

  return (
    <div>
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <FlaskConical className="h-4 w-4 text-ios-purple" strokeWidth={2.2} />
          <h3 className="text-[14px] font-semibold text-zinc-900">A/B test</h3>
          {running && <Badge className="bg-ios-blue/[0.12] text-ink-blue"><LiveDot /> Running</Badge>}
        </div>
        {!running && !form && (
          <Button
            variant="secondary" size="xs" icon={Play}
            onClick={() => setForm({ name: "", hypothesis: "", variant_b_prompt: persona.prompt_template, min_detectable_lift: 0.1 })}
          >
            Start a test
          </Button>
        )}
      </div>

      {!running && !form && !past.length && (
        <p className="mt-1 text-[13px] text-zinc-500">Try a different prompt on half the new tickets and see whether more drafts go out unchanged.</p>
      )}

      {error && <Callout tone="danger" icon={AlertTriangle} className="mt-3">{error}</Callout>}

      {/* New test */}
      <div className="collapsible" data-open={!!form}>
        <div>
          {form && (
            <div className="mt-4 space-y-3">
              <p className="text-[13px] leading-relaxed text-zinc-500">
                Half of new {persona.category} tickets will be drafted with variant B, the other half with the live prompt (A).
                The main metric is the share of drafts sent unchanged.
              </p>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <Field label="Name">
                  <input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Shorter replies" className="field" />
                </Field>
                <Field label="Hypothesis">
                  <input value={form.hypothesis} onChange={(e) => setForm({ ...form, hypothesis: e.target.value })}
                    placeholder="Shorter drafts get sent unchanged more often" className="field" />
                </Field>
              </div>
              <div>
                <span id={`lift-${persona.category}`} className="mb-1.5 block text-[13px] font-medium text-zinc-600">Smallest lift worth detecting</span>
                <div className="flex flex-wrap items-center gap-3" role="group" aria-labelledby={`lift-${persona.category}`}>
                  <div className="inline-flex rounded-[9px] bg-[rgb(118_118_128/0.12)] p-[2px]">
                  {LIFTS.map((v) => (
                    <button
                      key={v} type="button" onClick={() => setForm({ ...form, min_detectable_lift: v })}
                      aria-pressed={Number(form.min_detectable_lift) === v}
                      className={cx(
                        "h-7 rounded-[7px] px-3 text-[13px] transition-all duration-200 ease-out-expo",
                        Number(form.min_detectable_lift) === v ? "bg-white font-semibold text-zinc-900 shadow-pill" : "font-medium text-zinc-600 hover:text-zinc-900",
                      )}
                    >
                      {Math.round(v * 100)} points
                    </button>
                  ))}
                  </div>
                  <span className="text-[12px] text-zinc-500">Smaller lifts need more tickets.</span>
                </div>
              </div>
              <div>
                <span className="mb-1.5 block text-[13px] font-medium text-zinc-600">Variant B prompt</span>
                <PromptEditor value={form.variant_b_prompt} onChange={(v) => setForm({ ...form, variant_b_prompt: v })} rows={10} />
              </div>
              <div className="flex justify-end gap-2">
                <Button variant="ghost" size="sm" onClick={() => setForm(null)}>Cancel</Button>
                <Button variant="primary" size="sm" icon={Play} onClick={start} loading={busy}
                  disabled={busy || form.name.trim().length < 3 || !formCheck.ok}>
                  Start test
                </Button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Running test */}
      {running && (
        <div className="mt-3 space-y-3 animate-fade-in">
          <div>
            <p className="text-[15px] font-semibold text-zinc-900">{running.name}</p>
            {running.hypothesis && <p className="mt-0.5 text-[13px] text-zinc-500">{running.hypothesis}</p>}
            <p className="mt-1 text-[12px] leading-relaxed text-zinc-400">
              Planned: {running.planned_n_per_variant} reviewed drafts per variant, to detect a {Math.round(running.min_detectable_lift * 100)}-point
              lift from a {pct(running.baseline_rate)} baseline (80% power, 5% significance).
            </p>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <VariantCard index={0} label="Control" tag="live prompt" stats={running.a} target={running.planned_n_per_variant} />
            <VariantCard index={1} label="Variant" tag="challenger" stats={running.b} target={running.planned_n_per_variant} />
          </div>

          <Callout tone={running.ready ? "info" : "neutral"} icon={running.ready ? Trophy : Hourglass} title={running.ready ? "Result" : "No verdict yet"}>
            {running.verdict}
            {running.test && (
              <span className="tabular mt-1.5 block text-[12px] opacity-80">
                Difference {running.test.diff >= 0 ? "+" : ""}{(running.test.diff * 100).toFixed(1)} pts · 95% CI {(running.test.ci_low * 100).toFixed(1)} to {(running.test.ci_high * 100).toFixed(1)} · p = {running.test.p_value.toFixed(3)}
              </span>
            )}
          </Callout>

          {confirmEarly && (
            <Callout tone="warn" icon={AlertTriangle} title="Promote B before the test finishes?">
              It hasn't reached its planned sample size, so any difference so far could be chance.
              <div className="mt-2 flex gap-2">
                <Button variant="primary" size="xs" onClick={() => stop(true)} loading={busy}>Promote B anyway</Button>
                <Button variant="ghost" size="xs" onClick={() => setConfirmEarly(false)}>Keep testing</Button>
              </div>
            </Callout>
          )}

          {!confirmEarly && (
            <div className="flex justify-end gap-2">
              <Button variant="secondary" size="sm" icon={Square} onClick={() => stop(false)} disabled={busy}>Stop, keep A</Button>
              <Button variant="primary" size="sm" icon={CheckCircle2} onClick={() => stop(true)} disabled={busy}>Stop, make B live</Button>
            </div>
          )}
        </div>
      )}

      {/* History */}
      {past.length > 0 && (
        <ul className="mt-3 space-y-1">
          {past.map((e) => (
            <li key={e.id} className="flex items-center gap-2 text-[12px] text-zinc-500">
              <span className={cx("h-1.5 w-1.5 rounded-full", e.outcome === "promoted_b" ? "bg-ios-blue" : "bg-zinc-300")} />
              <span className="font-medium text-zinc-700">{e.name}</span>
              <span>· {e.outcome === "promoted_b" ? "B became the live prompt" : "kept A"}</span>
              <span className="tabular text-zinc-400">(A {e.a.reviewed}, B {e.b.reviewed} reviewed)</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
