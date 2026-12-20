import { useState } from "react";
import { startExperiment, stopExperiment } from "../api";

const pct = (v) => (v == null ? "–" : `${(v * 100).toFixed(1)}%`);
const detail = (err, fallback) => {
  const d = err.response?.data?.detail;
  if (Array.isArray(d)) return d.map((x) => x.msg).join("; ");
  return d || fallback;
};

function Progress({ label, value, target }) {
  const w = Math.min(100, Math.round((100 * value) / target));
  return (
    <div>
      <div className="flex justify-between text-xs text-slate-500 mb-1">
        <span>{label}</span>
        <span className="tabular-nums">{value} / {target} reviewed</span>
      </div>
      <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
        <div className="h-full bg-indigo-500 rounded-full" style={{ width: `${w}%` }} />
      </div>
    </div>
  );
}

// A/B test of this category's persona prompt. Results and the statistics come from backend/experiments.py.
export default function ExperimentPanel({ persona, experiments, onChange }) {
  const running = experiments.find((e) => e.status === "running");
  const past = experiments.filter((e) => e.status === "stopped");
  const [form, setForm] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function start() {
    setBusy(true);
    setError("");
    try {
      await startExperiment({ category: persona.category, ...form, min_detectable_lift: Number(form.min_detectable_lift) });
      setForm(null);
      onChange();
    } catch (err) {
      setError(detail(err, "Could not start the test"));
    } finally {
      setBusy(false);
    }
  }

  async function stop(promoteB) {
    if (promoteB && !running.ready &&
        !window.confirm("The test has not reached its planned sample size, so there is no verdict yet. Promote B anyway?")) return;
    setBusy(true);
    setError("");
    try {
      await stopExperiment(running.id, promoteB);
      onChange();
    } catch (err) {
      setError(detail(err, "Could not stop the test"));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mt-4 border-t border-slate-100 pt-4">
      <div className="flex items-center justify-between">
        <h3 className="text-xs font-semibold text-slate-600 uppercase tracking-wide">A/B test</h3>
        {!running && !form && (
          <button
            onClick={() => setForm({ name: "", hypothesis: "", variant_b_prompt: persona.prompt_template, min_detectable_lift: 0.1 })}
            className="px-3 py-1 text-xs border border-slate-300 text-slate-600 rounded-lg hover:bg-slate-50"
          >
            Start A/B test
          </button>
        )}
      </div>

      {error && <p className="mt-2 text-xs text-red-600">{error}</p>}

      {form && (
        <div className="mt-3 space-y-2">
          <p className="text-xs text-slate-500">
            Half of new {persona.category} tickets will be drafted with variant B below, the other half with the live
            prompt (A). The main metric is the share of drafts sent unchanged.
          </p>
          <input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Name, e.g. Shorter replies"
            className="w-full border border-slate-300 rounded-lg px-3 py-1.5 text-sm" />
          <input value={form.hypothesis} onChange={(e) => setForm({ ...form, hypothesis: e.target.value })}
            placeholder="Hypothesis, e.g. Shorter drafts get sent unchanged more often"
            className="w-full border border-slate-300 rounded-lg px-3 py-1.5 text-sm" />
          <label className="flex items-center gap-2 text-xs text-slate-600">
            Smallest lift worth detecting
            <select value={form.min_detectable_lift} onChange={(e) => setForm({ ...form, min_detectable_lift: e.target.value })}
              className="border border-slate-300 rounded px-2 py-1 text-xs">
              {[0.05, 0.1, 0.15, 0.2].map((v) => <option key={v} value={v}>{v * 100} points</option>)}
            </select>
            <span className="text-slate-400">(smaller lifts need more tickets)</span>
          </label>
          <textarea value={form.variant_b_prompt} onChange={(e) => setForm({ ...form, variant_b_prompt: e.target.value })}
            rows={10} className="w-full border border-slate-300 rounded-lg px-3 py-2 text-xs font-mono resize-y" />
          <div className="flex gap-2 justify-end">
            <button onClick={() => setForm(null)} className="px-3 py-1.5 text-xs border border-slate-300 text-slate-600 rounded-lg">Cancel</button>
            <button onClick={start} disabled={busy || form.name.trim().length < 3}
              className="px-3 py-1.5 text-xs bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 disabled:opacity-50">
              {busy ? "Starting…" : "Start test"}
            </button>
          </div>
        </div>
      )}

      {running && (
        <div className="mt-3 space-y-3">
          <div>
            <p className="text-sm font-medium text-slate-800">{running.name}</p>
            {running.hypothesis && <p className="text-xs text-slate-500">{running.hypothesis}</p>}
            <p className="text-xs text-slate-400 mt-0.5">
              Planned: {running.planned_n_per_variant} reviewed drafts per variant, to detect a {running.min_detectable_lift * 100}-point
              lift from a {pct(running.baseline_rate)} baseline (80% power, 5% significance).
            </p>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <Progress label="A (live prompt)" value={running.a.reviewed} target={running.planned_n_per_variant} />
            <Progress label="B (variant)" value={running.b.reviewed} target={running.planned_n_per_variant} />
          </div>
          <table className="w-full text-xs">
            <thead>
              <tr className="text-slate-400 text-left">
                {["", "Drafted", "Reviewed", "Sent unchanged", "Rejected", "Mean edit distance"].map((h, i) => (
                  <th key={h} className={`font-medium pb-1 ${i ? "text-right" : ""}`}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody className="text-slate-700">
              {[running.a, running.b].map((v) => (
                <tr key={v.variant} className="border-t border-slate-100">
                  <td className="py-1 font-medium">{v.variant}</td>
                  <td className="text-right tabular-nums">{v.drafted}</td>
                  <td className="text-right tabular-nums">{v.reviewed}</td>
                  <td className="text-right tabular-nums">{pct(v.sent_unchanged_rate)}</td>
                  <td className="text-right tabular-nums">{pct(v.rejection_rate)}</td>
                  <td className="text-right tabular-nums">{v.mean_edit_distance ?? "–"}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className={`text-xs rounded-lg px-3 py-2 ${running.ready ? "bg-indigo-50 text-indigo-800" : "bg-slate-50 text-slate-600"}`}>
            {running.verdict}
          </p>
          <div className="flex gap-2 justify-end">
            <button onClick={() => stop(false)} disabled={busy}
              className="px-3 py-1.5 text-xs border border-slate-300 text-slate-600 rounded-lg hover:bg-slate-50 disabled:opacity-50">
              Stop, keep A
            </button>
            <button onClick={() => stop(true)} disabled={busy}
              className="px-3 py-1.5 text-xs bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 disabled:opacity-50">
              Stop, make B the live prompt
            </button>
          </div>
        </div>
      )}

      {past.length > 0 && (
        <ul className="mt-3 space-y-0.5 text-xs text-slate-400">
          {past.map((e) => (
            <li key={e.id}>
              · {e.name}: stopped, {e.outcome === "promoted_b" ? "B became the live prompt" : "kept A"}
              {" "}(A {e.a.reviewed}, B {e.b.reviewed} reviewed)
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
