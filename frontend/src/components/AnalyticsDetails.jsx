// What each analytics card shows when it is opened. Every figure is worked out from the one /analytics
// response the page already has; nothing here is estimated or filled in.
import { useEffect, useMemo, useState } from "react";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { format, parseISO } from "date-fns";
import { ArrowDown, Bot, Clock, Loader2, PenLine, ShieldAlert } from "lucide-react";
import { parseServerDate } from "../time.js";
import { toSeries, VolumeChart } from "./TimeSeriesChart";
import { CategoryChart, categoryRows } from "./CategoryBarChart";
import { StatusText } from "./KPICard";
import { CHART, ChartTooltip, DataTable, Legend } from "../ui/chart";
import { Avatar, cx } from "../ui/primitives";
import { CATEGORY, ROLE } from "../ui/tokens";

// ---------- helpers ----------

const cat = (c) => (c === "unclassified" ? { ...CATEGORY.unclassified, label: "Not triaged yet" } : CATEGORY[c] || CATEGORY.other);
const role = (r) => (ROLE[r] || ROLE.specialist).label;
const share = (n, d) => (d ? (100 * n) / d : 0);
const pct = (n, d) => `${Math.round(share(n, d))}%`;
const total = (rows, key) => rows.reduce((n, r) => n + (r[key] || 0), 0);
const num = (n) => Number(n || 0).toLocaleString("en-US");
const money = (v) => `$${Number(v || 0).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const plural = (n, one, many = `${one}s`) => `${num(n)} ${n === 1 ? one : many}`;
const week = (d) => {
  try {
    return format(parseISO(d), "MMM d");
  } catch {
    return d;
  }
};
const TRACK = "bg-[rgb(118_118_128/0.14)]";
// Single-series bars use the accent; a grey bar is context (below a threshold), always named in a legend.
const MUTED = "#AEAEB2";

// Bars and columns grow in once the sheet has nearly finished opening.
function useReveal(delay = 0) {
  const [on, setOn] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setOn(true), 260 + delay);
    return () => clearTimeout(t);
  }, [delay]);
  return on;
}

// ---------- building blocks ----------

function Hero({ value, unit, caption, status }) {
  return (
    <div>
      <p className="font-display leading-none text-zinc-900">
        <span className={cx("tabular text-[46px] font-bold tracking-[-0.04em]", value === "–" && "text-zinc-300")}>{value}</span>
        {unit && value !== "–" && <span className="ml-1 text-[22px] font-semibold tracking-[-0.02em] text-zinc-400">{unit}</span>}
      </p>
      {(status || caption) && (
        <p className="mt-3 flex flex-wrap items-center gap-x-2 gap-y-1 text-[13px] text-zinc-500">
          {status && <StatusText status={status} />}
          {status && caption && <span className="text-zinc-300">·</span>}
          {caption}
        </p>
      )}
    </div>
  );
}

function Section({ title, caption, aside, first, children }) {
  return (
    <section className={first ? "" : "mt-8"}>
      <div className="mb-3.5 flex flex-wrap items-end justify-between gap-x-4 gap-y-1.5">
        <div className="min-w-0">
          <h3 className="text-[15px] font-semibold tracking-[-0.01em] text-zinc-900">{title}</h3>
          {caption && <p className="mt-0.5 text-[12.5px] leading-snug text-zinc-500">{caption}</p>}
        </div>
        {aside}
      </div>
      {children}
    </section>
  );
}

function Stats({ items, cols = items.length, className }) {
  return (
    <dl className={cx("grid grid-cols-2 gap-2.5", cols >= 4 ? "sm:grid-cols-4" : cols === 3 && "sm:grid-cols-3", className)}>
      {items.map((it) => (
        <div key={it.label} className="inset-surface min-w-0 rounded-[14px] px-3.5 py-3">
          <dt className="truncate text-[12px] text-zinc-500">{it.label}</dt>
          <dd className="tabular mt-1.5 truncate text-[20px] font-semibold leading-none tracking-[-0.02em] text-zinc-900">
            {it.value}
            {it.unit && <span className="ml-0.5 text-[13px] font-medium text-zinc-400">{it.unit}</span>}
          </dd>
          {it.sub && <p className="mt-1.5 truncate text-[11.5px] text-zinc-500" title={it.sub}>{it.sub}</p>}
        </div>
      ))}
    </dl>
  );
}

function Note({ children }) {
  return <p className="mt-8 border-t hairline pt-4 text-[12.5px] leading-relaxed text-zinc-500">{children}</p>;
}

function Empty({ children }) {
  return <p className="inset-surface rounded-[14px] px-4 py-7 text-center text-[13px] text-zinc-500">{children}</p>;
}

function TargetKey({ label }) {
  return (
    <span className="inline-flex items-center gap-1.5 text-[12px] text-zinc-500">
      <span className="h-3 w-[2px] rounded-full bg-zinc-800/45" />
      {label}
    </span>
  );
}

function TargetLine({ at }) {
  return <span className="absolute -bottom-1 -top-1 w-[2px] -translate-x-1/2 rounded-full bg-zinc-800/45" style={{ left: `${Math.min(100, at)}%` }} />;
}

// Labelled horizontal bars, one per row; `target` draws a marker line across every row.
function BarList({ rows, max, target, delay = 0 }) {
  const on = useReveal(delay);
  const top = max ?? Math.max(1, ...rows.map((r) => r.value));
  return (
    <ul className="space-y-3.5">
      {rows.map((r, i) => (
        <li key={r.key}>
          <div className="mb-1.5 flex items-baseline justify-between gap-3 text-[13px]">
            <span className="flex min-w-0 items-center gap-2">
              {r.dot && <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: r.dot }} />}
              <span className="truncate font-medium text-zinc-800">{r.label}</span>
              {r.sub && <span className="hidden truncate text-zinc-400 sm:inline">{r.sub}</span>}
            </span>
            <span className="tabular shrink-0 text-zinc-500">{r.display}</span>
          </div>
          <div className={cx("relative h-2 rounded-full", TRACK)}>
            <div
              className="h-full rounded-full transition-[width] duration-700 ease-out-expo"
              style={{ width: on ? `${Math.min(100, share(r.value, top))}%` : "0%", background: r.color || CHART.accent, transitionDelay: `${i * 55}ms` }}
            />
            {target != null && <TargetLine at={share(target, top)} />}
          </div>
        </li>
      ))}
    </ul>
  );
}

// One whole split into its parts, filling from the left, with every part named and counted below.
function Split({ parts }) {
  const on = useReveal();
  const sum = total(parts, "value");
  return (
    <div>
      <div className={cx("flex h-3 w-full gap-[2px] overflow-hidden rounded-full", TRACK)} role="img" aria-label={parts.map((p) => `${p.label}: ${p.value}`).join(", ")}>
        {sum > 0 &&
          parts.filter((p) => p.value > 0).map((p) => (
            <span
              key={p.label}
              className="h-full transition-[flex-grow] duration-[900ms] ease-out-expo"
              style={{ flex: `${on ? p.value / sum : 0} 0 0px`, background: p.color }}
            />
          ))}
      </div>
      <ul className="mt-3.5 grid grid-cols-1 gap-x-8 gap-y-2 sm:grid-cols-2">
        {parts.map((p) => (
          <li key={p.label} className="flex items-center justify-between gap-3 text-[13px]">
            <span className="inline-flex min-w-0 items-center gap-2 text-zinc-700">
              <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: p.color }} />
              <span className="truncate">{p.label}</span>
            </span>
            <span className="tabular shrink-0 text-zinc-500">
              <span className="font-semibold text-zinc-900">{num(p.value)}</span> · {pct(p.value, sum)}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

// A small histogram: columns rise from the baseline one after another, counts on top, labels below.
function Columns({ bars, height = 150 }) {
  const on = useReveal();
  const top = Math.max(1, ...bars.map((b) => b.value));
  const plot = height - 24;
  return (
    <div role="img" aria-label={bars.map((b) => `${b.label}: ${b.value}`).join(", ")}>
      <div className="flex items-end gap-2 border-b hairline sm:gap-3" style={{ height }}>
        {bars.map((b, i) => (
          <div key={b.key} className="flex h-full flex-1 flex-col items-center justify-end gap-1.5" title={`${b.label}: ${b.value}`}>
            <span
              className="tabular text-[12px] font-semibold text-zinc-700 transition-opacity duration-300"
              style={{ opacity: on ? 1 : 0, transitionDelay: `${300 + i * 60}ms` }}
            >
              {num(b.value)}
            </span>
            <div
              className="w-full max-w-[64px] origin-bottom rounded-t-[6px] transition-transform duration-700 ease-out-expo"
              style={{
                height: Math.max(b.value ? 4 : 2, (plot * b.value) / top),
                background: b.value ? b.color : "rgb(118 118 128 / 0.2)",
                transform: `scaleY(${on ? 1 : 0})`,
                transitionDelay: `${i * 60}ms`,
              }}
            />
          </div>
        ))}
      </div>
      <div className="mt-2 flex gap-2 sm:gap-3">
        {bars.map((b) => (
          <p key={b.key} className="flex-1 text-center text-[11.5px] leading-tight text-zinc-500">{b.label}</p>
        ))}
      </div>
    </div>
  );
}

// A bar chart for counts by a label (hour of day, day of week), with the shared chart chrome.
function CountBars({ rows, height = 170, interval = 0 }) {
  return (
    <ResponsiveContainer width="100%" height={height}>
      <BarChart data={rows} margin={{ top: 6, right: 4, left: -22, bottom: 0 }} barCategoryGap="22%">
        <CartesianGrid vertical={false} stroke={CHART.grid} />
        <XAxis dataKey="label" tick={CHART.tick} tickLine={false} axisLine={{ stroke: CHART.axis }} interval={interval} tickMargin={6} />
        <YAxis tick={CHART.tick} tickLine={false} axisLine={false} allowDecimals={false} width={44} />
        <Tooltip
          cursor={{ fill: "rgba(0, 0, 0, 0.04)", radius: 6 }}
          content={<ChartTooltip labelFormatter={(l, p) => p?.[0]?.payload?.full || l} />}
          animationDuration={150}
        />
        <Bar dataKey="count" name="tickets" fill={CHART.accent} radius={[4, 4, 0, 0]} maxBarSize={28} animationBegin={260} animationDuration={800} />
      </BarChart>
    </ResponsiveContainer>
  );
}

// Median turnaround per category as a bar, the average as a dot and the target as a line.
function TargetRows({ rows }) {
  const on = useReveal();
  const scale = Math.max(1, ...rows.flatMap((r) => [r.target_hours, r.avg_tat_hours, r.median_tat_hours])) * 1.08;
  const at = (v) => `${Math.min(100, share(v, scale))}%`;
  return (
    <ul className="space-y-5">
      {rows.map((r, i) => {
        const m = cat(r.category);
        const over = r.median_tat_hours > r.target_hours;
        return (
          <li key={r.category}>
            <div className="mb-2 flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5 text-[13px]">
              <span className="inline-flex items-center gap-2">
                <span className="h-2 w-2 rounded-full" style={{ background: m.hex }} />
                <span className="font-medium text-zinc-800">{m.label}</span>
                <span className="text-zinc-400">{num(r.resolved)} resolved</span>
              </span>
              <span className="tabular text-zinc-500">
                Median <span className="font-semibold text-zinc-900">{r.median_tat_hours} h</span> · average {r.avg_tat_hours} h · target {r.target_hours} h
              </span>
            </div>
            <div className={cx("relative h-2.5 rounded-full", TRACK)}>
              <div
                className="h-full rounded-full transition-[width] duration-700 ease-out-expo"
                style={{ width: on ? at(r.median_tat_hours) : "0%", background: over ? "#FF9500" : CHART.accent, transitionDelay: `${i * 70}ms` }}
              />
              <span
                className="absolute top-1/2 h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white bg-zinc-800 shadow-sm transition-[left,opacity] duration-700 ease-out-expo"
                style={{ left: on ? at(r.avg_tat_hours) : "0%", opacity: on ? 1 : 0, transitionDelay: `${i * 70 + 90}ms` }}
                title={`Average ${r.avg_tat_hours} h`}
              />
              <span className="absolute -bottom-1.5 -top-1.5 w-[2px] -translate-x-1/2 rounded-full bg-zinc-800/45" style={{ left: at(r.target_hours) }} title={`Target ${r.target_hours} h`} />
            </div>
          </li>
        );
      })}
    </ul>
  );
}

function TargetRowsKey() {
  return (
    <div className="flex flex-wrap items-center gap-x-3.5 gap-y-1 text-[12px] text-zinc-500">
      <span className="inline-flex items-center gap-1.5"><span className="h-2 w-3.5 rounded-full bg-ios-blue" />Median</span>
      <span className="inline-flex items-center gap-1.5"><span className="h-2 w-3.5 rounded-full bg-ios-orange" />Median over target</span>
      <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full border-2 border-white bg-zinc-800 shadow-sm" />Average</span>
      <span className="inline-flex items-center gap-1.5"><span className="h-3 w-[2px] rounded-full bg-zinc-800/45" />Target</span>
    </div>
  );
}

function CategoryName({ category }) {
  const m = cat(category);
  return (
    <span className="inline-flex items-center gap-2 font-medium text-zinc-800">
      <span className="h-2 w-2 rounded-full" style={{ background: m.hex }} />
      {m.label}
    </span>
  );
}

const targetsText = (sla) => sla.map((r) => `${cat(r.category).label.toLowerCase()} ${r.target_hours} h`).join(", ");

// ---------- the six KPI tiles ----------

export function TicketsDetail({ data }) {
  const k = data.kpis;
  const f = data.funnel;
  const { points, daily } = useMemo(() => toSeries(data.time_series), [data.time_series]);
  const unit = daily ? "day" : "hour";
  const peak = points.reduce((m, p) => (p.count > m.count ? p : m), { count: 0 });
  const created = total(points, "count");
  const cats = [...data.category_breakdown].sort((a, b) => b.count - a.count);
  return (
    <>
      <Hero value={num(k.total_tickets)} caption="tickets created" />
      {points.length > 0 && (
        <Section title="Volume" caption={`Tickets created per ${unit}`}>
          <VolumeChart points={points} daily={daily} height={170} gradientId="vol-fill-tickets" />
          <Stats
            className="mt-4"
            items={[
              { label: `Busiest ${unit}`, value: num(peak.count), sub: peak.t ? format(peak.t, daily ? "EEE, MMM d" : "EEE, MMM d · HH:mm") : undefined },
              { label: `Average per ${unit}`, value: (created / points.length).toFixed(1) },
              { label: `${daily ? "Days" : "Hours"} with none`, value: num(points.filter((p) => !p.count).length), sub: `of ${plural(points.length, unit)}` },
            ]}
          />
        </Section>
      )}
      {cats.length > 0 && (
        <Section title="By category" caption="How the classifier filed them">
          <BarList
            rows={cats.map((c) => ({
              key: c.category, label: cat(c.category).label, dot: cat(c.category).hex, color: cat(c.category).hex,
              value: c.count, display: `${num(c.count)} · ${pct(c.count, k.total_tickets)}`,
            }))}
          />
        </Section>
      )}
      <Section title="Where they are now" caption="Every ticket created in this range, by how far it has got">
        {f.created ? (
          <Split
            parts={[
              { label: "Reviewed", value: f.reviewed, color: "#34C759" },
              { label: "Awaiting review", value: f.awaiting_review, color: "#007AFF" },
              { label: "Went to a person with no AI draft", value: f.fallback, color: "#8E8E93" },
              { label: "Not drafted yet", value: f.no_draft_yet, color: "#C7C7CC" },
            ]}
          />
        ) : (
          <Empty>No tickets in this range.</Empty>
        )}
      </Section>
    </>
  );
}

export function TurnaroundDetail({ data }) {
  const k = data.kpis;
  const sla = data.sla_by_category;
  const resolved = total(sla, "resolved");
  const byMedian = [...sla].sort((a, b) => a.median_tat_hours - b.median_tat_hours);
  const fastest = byMedian[0];
  const slowest = byMedian[byMedian.length - 1];
  return (
    <>
      <Hero
        value={resolved ? k.avg_tat_hours.toFixed(1) : "–"}
        unit="h"
        caption={resolved ? `average over ${plural(resolved, "resolved ticket")} of ${num(k.total_tickets)} created` : "nothing resolved in this range yet"}
      />
      <Section title="By category" caption="Hours from arrival to resolution, against each category's target" aside={sla.length > 0 && <TargetRowsKey />}>
        {sla.length ? <TargetRows rows={sla} /> : <Empty>No resolved tickets in this range.</Empty>}
      </Section>
      {sla.length > 1 && (
        <Stats
          className="mt-6"
          items={[
            { label: "Fastest category", value: cat(fastest.category).label, sub: `median ${fastest.median_tat_hours} h` },
            { label: "Slowest category", value: cat(slowest.category).label, sub: `median ${slowest.median_tat_hours} h` },
          ]}
        />
      )}
      <Note>
        A ticket counts once it is resolved: when a reviewer sends the reply or escalates it. Open tickets don't count yet. The median is the
        middle ticket, so half were faster; when the average sits well above it, a few slow tickets are pulling it up.
      </Note>
    </>
  );
}

export function BreachesDetail({ data, status }) {
  const k = data.kpis;
  const sla = data.sla_by_category;
  const resolved = total(sla, "resolved");
  return (
    <>
      <Hero
        value={resolved ? num(k.sla_breach_count) : "–"}
        status={status}
        caption={resolved ? `of ${plural(resolved, "resolved ticket")} went over target` : "nothing resolved in this range yet"}
      />
      {resolved > 0 && (
        <Stats
          className="mt-6"
          items={[
            { label: "Resolved", value: num(resolved) },
            { label: "Within target", value: num(resolved - k.sla_breach_count) },
            { label: "Over target", value: num(k.sla_breach_count) },
          ]}
        />
      )}
      <Section title="By category" caption="Share of resolved tickets that took longer than the category's target">
        {sla.length ? (
          <BarList
            max={100}
            rows={sla.map((r) => ({
              key: r.category, label: cat(r.category).label, dot: cat(r.category).hex, sub: `target ${r.target_hours} h`,
              value: r.breach_rate_pct, display: `${num(r.breaches)} of ${num(r.resolved)} · ${r.breach_rate_pct}%`, color: CHART.critical,
            }))}
          />
        ) : (
          <Empty>No resolved tickets in this range.</Empty>
        )}
      </Section>
      <Note>
        A ticket breaches when it takes longer than its category's target to resolve{sla.length ? ` (${targetsText(sla)})` : ""}. The tile turns red
        when more than 20% of resolved tickets breach.
      </Note>
    </>
  );
}

export function DraftedDetail({ data, status }) {
  const k = data.kpis;
  const f = data.funnel;
  const agents = [...data.agent_leaderboard].sort((a, b) => b.approval_rate - a.approval_rate);
  const decisions = total(data.agent_leaderboard, "tickets_handled");
  return (
    <>
      <Hero
        value={decisions ? k.draft_approval_rate.toFixed(1) : "–"}
        unit="%"
        status={status}
        caption={decisions ? `of ${plural(decisions, "reviewer decision")} sent the AI draft as written` : "no reviewer decisions in this range yet"}
      />
      <Section title="What happened to the AI drafts" caption={`${plural(f.ai_drafted, "ticket")} created in this range got a usable AI draft`}>
        {f.ai_drafted ? (
          <Split
            parts={[
              { label: "Sent unchanged", value: f.sent_unchanged, color: "#34C759" },
              { label: "Sent after edits", value: f.sent_edited, color: "#5856D6" },
              { label: "Escalated", value: f.rejected, color: "#FF3B30" },
              { label: "Awaiting review", value: f.awaiting_review, color: "#007AFF" },
            ]}
          />
        ) : (
          <Empty>No AI drafts in this range.</Empty>
        )}
      </Section>
      <Section title="By reviewer" caption="Share of each person's decisions that sent the draft unchanged" aside={agents.length > 0 && <TargetKey label="Target 70%" />}>
        {agents.length ? (
          <BarList
            max={100}
            target={70}
            rows={agents.map((a) => ({
              key: a.user_id, label: a.user_full_name, sub: role(a.role), value: a.approval_rate,
              display: `${a.approval_rate}% · ${plural(a.tickets_handled, "decision")}`,
            }))}
          />
        ) : (
          <Empty>No one has reviewed a draft in this range.</Empty>
        )}
      </Section>
      <Note>
        The rate counts every reviewer decision made in this range: sent as written, edited and then sent, or escalated. The tile shows a warning
        below 70%. The split above counts tickets created in this range instead, so the two can differ a little.
      </Note>
    </>
  );
}

const confLabel = (b) => {
  const p = (v) => Math.round(v * 100);
  if (b.low === 0) return `Under ${p(b.high)}%`;
  if (b.high >= 1) return `${p(b.low)}–100%`;
  return `${p(b.low)}–${p(b.high) - 1}%`;
};

export function ConfidenceDetail({ data }) {
  const k = data.kpis;
  const f = data.funnel;
  const d = data.distributions;
  const thr = d?.confidence_threshold ?? 0.6;
  const thrPct = Math.round(thr * 100);
  const classified = d ? total(d.confidence, "count") : 0;
  const below = d ? total(d.confidence.filter((b) => b.high <= thr + 1e-9), "count") : 0;
  return (
    <>
      <Hero
        value={classified || (!d && k.avg_classification_confidence) ? (k.avg_classification_confidence * 100).toFixed(1) : "–"}
        unit="%"
        caption={classified ? `average over ${plural(classified, "classified ticket")}` : "how sure the classifier was"}
      />
      {d && classified > 0 && (
        <Section
          title="Spread"
          caption={`Tickets by the classifier's confidence. Under ${thrPct}%, a ticket goes to a person with no AI draft.`}
          aside={<Legend items={[{ label: `${thrPct}% and over`, color: CHART.accent }, { label: `Under ${thrPct}%`, color: MUTED }]} />}
        >
          <Columns bars={d.confidence.map((b) => ({ key: b.low, label: confLabel(b), value: b.count, color: b.high <= thr + 1e-9 ? MUTED : CHART.accent }))} />
        </Section>
      )}
      {d?.confidence_by_category?.length > 0 && (
        <Section title="By category" caption="Average confidence for each category the classifier chose" aside={<TargetKey label={`Threshold ${thrPct}%`} />}>
          <BarList
            max={100}
            target={thrPct}
            rows={d.confidence_by_category.map((c) => ({
              key: c.category, label: cat(c.category).label, dot: cat(c.category).hex, value: c.avg_confidence * 100,
              display: `${(c.avg_confidence * 100).toFixed(1)}% · ${plural(c.tickets, "ticket")}`,
            }))}
          />
        </Section>
      )}
      <Stats
        className="mt-8"
        items={[
          { label: "Drafted by the AI", value: num(f.ai_drafted), sub: `${pct(f.ai_drafted, f.created)} of tickets` },
          { label: "To a person, no draft", value: num(f.fallback), sub: "low confidence or “other”" },
          ...(d ? [{ label: `Under ${thrPct}%`, value: num(below), sub: `${pct(below, classified)} of classified` }] : []),
        ]}
      />
      <Note>
        The classifier files each ticket as billing, technical, refund or other, with a confidence from 0 to 1. Under {thr}, or when it picks
        “other”, no draft is written and a person answers from scratch.
      </Note>
    </>
  );
}

const editLabel = (b) => {
  if (b.high === 0) return "Unchanged";
  if (b.low === 0) return `Light, under ${b.high}`;
  if (b.high >= 1) return `Heavy, ${b.low} and over`;
  return `Moderate, ${b.low}–${b.high}`;
};

export function EditDetail({ data, status }) {
  const k = data.kpis;
  const d = data.distributions;
  const sent = d ? total(d.edit_distance, "count") : 0;
  const agents = [...data.agent_leaderboard].sort((a, b) => a.avg_edit_distance - b.avg_edit_distance);
  return (
    <>
      <Hero
        value={sent || (!d && k.avg_edit_distance) ? k.avg_edit_distance.toFixed(3) : "–"}
        status={status}
        caption={sent ? `average over ${plural(sent, "sent draft")}` : "no drafts sent in this range yet"}
      />
      {d && sent > 0 && (
        <Section title="How much reviewers changed" caption="Drafts sent in this range, by edit distance">
          <Columns bars={d.edit_distance.map((b, i) => ({ key: i, label: editLabel(b), value: b.count, color: CHART.accent }))} />
        </Section>
      )}
      <Section title="By reviewer" caption="Average edit distance of each person's sent drafts" aside={agents.length > 0 && <TargetKey label="Light edits below 0.2" />}>
        {agents.length ? (
          <BarList
            max={1}
            target={0.2}
            rows={agents.map((a) => ({
              key: a.user_id, label: a.user_full_name, sub: role(a.role), value: a.avg_edit_distance,
              display: `${a.avg_edit_distance.toFixed(3)} · ${plural(a.tickets_handled, "decision")}`,
            }))}
          />
        ) : (
          <Empty>No one has sent a draft in this range.</Empty>
        )}
      </Section>
      <Note>
        Edit distance is 1 minus how similar the sent reply is to the AI draft (Python's SequenceMatcher ratio), so 0 is sent as written and 1 is
        rewritten. Escalated drafts have no reply and aren't counted. The tile says “Light edits” under 0.2.
      </Note>
    </>
  );
}

// ---------- the larger cards ----------

export function FunnelDetail({ data }) {
  const f = data.funnel;
  const on = useReveal();
  const steps = [
    { label: "Created", value: f.created },
    { label: "AI wrote a usable draft", value: f.ai_drafted },
    { label: "Reviewed by a person", value: f.reviewed },
    { label: "Sent unchanged", value: f.sent_unchanged },
  ];
  const rest = [
    { icon: Bot, label: "Went to a person with no AI draft", value: f.fallback },
    { icon: Loader2, label: "Not drafted yet", value: f.no_draft_yet },
    { icon: Clock, label: "AI draft awaiting review", value: f.awaiting_review },
    { icon: PenLine, label: "Sent after edits", value: f.sent_edited },
    { icon: ShieldAlert, label: "Escalated", value: f.rejected },
  ];
  const accounted = total(rest, "value") + f.sent_unchanged === f.created;
  return (
    <>
      <Hero value={f.automation_rate.toFixed(1)} unit="%" caption="automation rate: sent unchanged ÷ created" />
      <Section title="Stages" caption="Each stage as a share of all tickets, and how many carried on from the stage before">
        <ol>
          {steps.map((s, i) => (
            <li key={s.label}>
              {i > 0 && (
                <div className="flex items-center gap-1.5 py-2 pl-0.5 text-[12px] text-zinc-500">
                  <ArrowDown className="h-3.5 w-3.5 text-zinc-400" strokeWidth={2.3} />
                  <span className="tabular font-semibold text-zinc-700">{pct(s.value, steps[i - 1].value)}</span>
                  carried on
                </div>
              )}
              <div className="mb-1.5 flex items-baseline justify-between text-[13px]">
                <span className="font-medium text-zinc-800">{s.label}</span>
                <span className="tabular text-zinc-500">
                  <span className="font-semibold text-zinc-900">{num(s.value)}</span> · {pct(s.value, f.created)} of all
                </span>
              </div>
              <div className={cx("h-3 rounded-full", TRACK)}>
                <div
                  className="h-full rounded-full transition-[width] duration-700 ease-out-expo"
                  style={{ width: on ? `${share(s.value, f.created)}%` : "0%", background: CHART.ordinal[i], transitionDelay: `${i * 90}ms` }}
                />
              </div>
            </li>
          ))}
        </ol>
      </Section>
      <Section
        title="Where the rest went"
        caption={accounted ? `With the ${num(f.sent_unchanged)} sent unchanged, these account for all ${plural(f.created, "ticket")}` : undefined}
      >
        <ul className="inset-surface divide-y divide-black/[0.05] overflow-hidden rounded-[14px]">
          {rest.map(({ icon: Icon, label, value }) => (
            <li key={label} className="flex items-center gap-3 px-4 py-2.5 text-[13px]">
              <Icon className="h-4 w-4 shrink-0 text-zinc-400" strokeWidth={2.2} />
              <span className="flex-1 text-zinc-700">{label}</span>
              <span className="tabular text-zinc-500">
                <span className="font-semibold text-zinc-900">{num(value)}</span> · {pct(value, f.created)}
              </span>
            </li>
          ))}
        </ul>
      </Section>
      <Note>
        From <span className="font-mono text-[11.5px]">backend/sql/funnel.sql</span>. A usable draft is one the AI wrote with enough confidence;
        the low-confidence fallback doesn't count. The automation rate is the share of all tickets answered with the AI's words exactly as written.
      </Note>
    </>
  );
}

export function RefundsDetail({ data }) {
  const r = data.refunds;
  const decided = r.approved + r.declined;
  return (
    <>
      <Hero value={money(r.approved_amount)} caption={`approved across ${plural(r.approved, "refund")}`} />
      <Section title="Outcomes" caption={`${plural(r.proposed, "refund")} proposed by the rules in this range`}>
        {r.proposed ? (
          <Split
            parts={[
              { label: "Approved", value: r.approved, color: "#34C759" },
              { label: "Awaiting a decision", value: r.pending, color: "#FF9500" },
              { label: "Declined", value: r.declined, color: MUTED },
            ]}
          />
        ) : (
          <Empty>No refunds proposed in this range.</Empty>
        )}
      </Section>
      <Stats
        className="mt-6"
        cols={2}
        items={[
          { label: "Approval rate", value: decided ? Math.round(share(r.approved, decided)) : "–", unit: decided ? "%" : "", sub: `of ${plural(decided, "decided refund")}` },
          { label: "Average approved", value: r.approved ? money(r.approved_amount / r.approved) : "–", sub: "per refund" },
          { label: "Time to decide", value: r.avg_hours_to_decide ?? "–", unit: r.avg_hours_to_decide != null ? "h" : "", sub: "average, from proposal to decision" },
          { label: "Needed a senior", value: num(r.needed_manager), sub: `over $200 · ${pct(r.needed_manager, r.proposed)} of proposed` },
        ]}
      />
      <Note>Every amount comes from the refund rules, not the AI. Nothing is paid until a person approves it, and anything over $200 needs a senior agent.</Note>
    </>
  );
}

const HOURS = (h) => String(h).padStart(2, "0");
const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const DAY_NAMES = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

export function VolumeDetail({ data }) {
  const { points, daily } = useMemo(() => toSeries(data.time_series), [data.time_series]);
  const unit = daily ? "day" : "hour";
  const created = total(points, "count");
  const peak = points.reduce((m, p) => (p.count > m.count ? p : m), { count: 0 });
  // The API counts tickets per hour, so hour-of-day and weekday patterns come straight from it, in local time.
  const { hours, days, manyDays } = useMemo(() => {
    const h = Array(24).fill(0);
    const d = Array(7).fill(0);
    const dates = new Set();
    for (const p of data.time_series) {
      const t = parseServerDate(p.timestamp);
      h[t.getHours()] += p.count;
      d[(t.getDay() + 6) % 7] += p.count;
      dates.add(t.toDateString());
    }
    return {
      hours: h.map((count, i) => ({ label: HOURS(i), full: `${HOURS(i)}:00–${HOURS(i)}:59`, count })),
      days: d.map((count, i) => ({ label: DAYS[i], full: DAY_NAMES[i], count })),
      manyDays: dates.size > 1,
    };
  }, [data.time_series]);
  const busiestHour = hours.reduce((m, h) => (h.count > m.count ? h : m), { count: 0 });
  const busiestDay = days.reduce((m, d) => (d.count > m.count ? d : m), { count: 0 });

  if (!points.length) return <Empty>No tickets in this range.</Empty>;
  return (
    <>
      <Stats
        items={[
          { label: "Tickets", value: num(created) },
          { label: `Busiest ${unit}`, value: num(peak.count), sub: peak.t ? format(peak.t, daily ? "EEE, MMM d" : "EEE, MMM d · HH:mm") : undefined },
          { label: `Average per ${unit}`, value: (created / points.length).toFixed(1) },
          { label: `${daily ? "Days" : "Hours"} with none`, value: num(points.filter((p) => !p.count).length), sub: `of ${plural(points.length, unit)}` },
        ]}
      />
      <div className="mt-6">
        <VolumeChart points={points} daily={daily} height={260} gradientId="vol-fill-detail" />
      </div>
      <Section
        title="By hour of day"
        caption="When tickets arrive, in your time zone"
        aside={busiestHour.count > 0 && <span className="text-[12px] text-zinc-500">Busiest: <span className="font-medium text-zinc-800">{busiestHour.full}</span></span>}
      >
        <CountBars rows={hours} interval={2} />
      </Section>
      {manyDays && (
        <Section
          title="By day of the week"
          aside={busiestDay.count > 0 && <span className="text-[12px] text-zinc-500">Busiest: <span className="font-medium text-zinc-800">{busiestDay.full}</span></span>}
        >
          <CountBars rows={days} height={150} />
        </Section>
      )}
    </>
  );
}

export function CategoryDetail({ data }) {
  const rows = [...data.category_breakdown].sort((a, b) => b.count - a.count);
  const sla = Object.fromEntries(data.sla_by_category.map((r) => [r.category, r]));
  const conf = data.distributions ? Object.fromEntries(data.distributions.confidence_by_category.map((r) => [r.category, r])) : null;
  const all = total(rows, "count");
  if (!rows.length) return <Empty>No tickets in this range.</Empty>;
  return (
    <>
      <Legend items={[{ label: "Tickets", color: CHART.accent }, { label: "SLA breaches", color: CHART.critical }]} />
      <div className="mt-3">
        <CategoryChart rows={categoryRows(rows)} height={260} />
      </div>
      <Section title="Breakdown" caption="Tickets created in this range; resolution and SLA figures cover the resolved ones">
        <DataTable
          head={["Category", "Tickets", "Share", "Resolved", "Over target", ...(conf ? ["Confidence"] : [])]}
          rows={rows.map((r) => {
            const s = sla[r.category];
            const c = conf?.[r.category];
            return [
              <CategoryName key="c" category={r.category} />,
              num(r.count),
              pct(r.count, all),
              s ? num(s.resolved) : "0",
              s ? `${num(s.breaches)} (${s.breach_rate_pct}%)` : "–",
              ...(conf ? [c ? `${(c.avg_confidence * 100).toFixed(1)}%` : "–"] : []),
            ];
          })}
        />
      </Section>
      <Note>
        Over target counts resolved tickets that took longer than their category's SLA target
        {data.sla_by_category.length ? ` (${targetsText(data.sla_by_category)})` : ""}. Confidence is the classifier's average for that category.
      </Note>
    </>
  );
}

export function SLADetail({ data }) {
  const sla = data.sla_by_category;
  if (!sla.length) return <Empty>No resolved tickets in this range.</Empty>;
  return (
    <>
      <Section first title="Median and average against target" aside={<TargetRowsKey />}>
        <TargetRows rows={sla} />
      </Section>
      <Section title="Table">
        <DataTable
          head={["Category", "Target", "Resolved", "Median", "Average", "Over target"]}
          rows={sla.map((r) => [
            <CategoryName key="c" category={r.category} />,
            `${r.target_hours} h`,
            num(r.resolved),
            `${r.median_tat_hours} h`,
            `${r.avg_tat_hours} h`,
            `${num(r.breaches)} (${r.breach_rate_pct}%)`,
          ])}
        />
      </Section>
      <Note>
        From <span className="font-mono text-[11.5px]">backend/sql/sla_by_category.sql</span>, with the targets in{" "}
        <span className="font-mono text-[11.5px]">config.py</span>. Hours run from a ticket's arrival to its resolution. With an even number of
        tickets the median is the lower of the two middle values.
      </Note>
    </>
  );
}

export function RepeatDetail({ data }) {
  const rows = data.repeat_contact;
  if (!rows.length) return <Empty>No customers in this range.</Empty>;
  const customers = total(rows, "customers");
  const again7 = total(rows, "again_within_7d");
  const again30 = total(rows, "again_within_30d");
  const chartRows = rows.map((r) => ({ label: week(r.cohort_week), full: `Week of ${week(r.cohort_week)}`, d7: r.repeat_7d_pct, d30: r.repeat_30d_pct }));
  return (
    <>
      <Stats
        items={[
          { label: "Customers", value: num(customers), sub: `in ${plural(rows.length, "weekly cohort")}` },
          { label: "Wrote again within 7 days", value: pct(again7, customers), sub: plural(again7, "customer") },
          { label: "Within 30 days", value: pct(again30, customers), sub: plural(again30, "customer") },
        ]}
      />
      <Section
        title="By weekly cohort"
        caption="Share of each week's new customers who wrote again"
        aside={<Legend items={[{ label: "Within 7 days", color: "#0058D0" }, { label: "Within 30 days", color: "#5AA9FF" }]} />}
      >
        <ResponsiveContainer width="100%" height={220}>
          <BarChart data={chartRows} margin={{ top: 6, right: 4, left: -6, bottom: 0 }} barGap={2} barCategoryGap="28%">
            <CartesianGrid vertical={false} stroke={CHART.grid} />
            <XAxis dataKey="label" tick={CHART.tick} tickLine={false} axisLine={{ stroke: CHART.axis }} tickMargin={6} />
            <YAxis tick={CHART.tick} tickLine={false} axisLine={false} width={44} domain={[0, 100]} ticks={[0, 25, 50, 75, 100]} tickFormatter={(v) => `${v}%`} />
            <Tooltip
              cursor={{ fill: "rgba(0, 0, 0, 0.04)", radius: 6 }}
              content={<ChartTooltip labelFormatter={(l, p) => p?.[0]?.payload?.full || l} />}
              animationDuration={150}
            />
            <Bar dataKey="d7" name="% within 7 days" fill="#0058D0" radius={[4, 4, 0, 0]} maxBarSize={22} animationBegin={260} animationDuration={800} />
            <Bar dataKey="d30" name="% within 30 days" fill="#5AA9FF" radius={[4, 4, 0, 0]} maxBarSize={22} animationBegin={380} animationDuration={800} />
          </BarChart>
        </ResponsiveContainer>
      </Section>
      <Section title="Table">
        <DataTable
          head={["Week of", "Customers", "Again in 7 days", "Again in 30 days"]}
          rows={rows.map((r) => [
            week(r.cohort_week),
            num(r.customers),
            `${num(r.again_within_7d)} · ${r.repeat_7d_pct}%`,
            `${num(r.again_within_30d)} · ${r.repeat_30d_pct}%`,
          ])}
        />
      </Section>
      <Note>
        A customer belongs to the week of their first ticket. Writing again within 7 days often means the first answer didn't solve the problem.
        Recent weeks have had less time to come back, so their rates are still rising.
      </Note>
    </>
  );
}

function Metric({ label, value, sub, fill, target, on, delay }) {
  return (
    <div className="min-w-0">
      <div className="flex items-baseline justify-between gap-2">
        <span className="text-[12px] text-zinc-500">{label}</span>
        <span className="tabular text-[13px] font-semibold text-zinc-900">{value}</span>
      </div>
      <div className={cx("relative mt-1.5 h-1.5 rounded-full", TRACK)}>
        <div
          className="h-full rounded-full bg-ios-blue transition-[width] duration-700 ease-out-expo"
          style={{ width: on ? `${Math.min(100, fill)}%` : "0%", transitionDelay: `${delay}ms` }}
        />
        {target != null && <TargetLine at={target} />}
      </div>
      {sub && <p className="mt-1 text-[11.5px] text-zinc-400">{sub}</p>}
    </div>
  );
}

export function AgentsDetail({ data }) {
  const k = data.kpis;
  const on = useReveal();
  const agents = [...data.agent_leaderboard].sort((a, b) => b.tickets_handled - a.tickets_handled);
  const decisions = total(agents, "tickets_handled");
  if (!agents.length) return <Empty>No one has reviewed a ticket in this range.</Empty>;
  return (
    <>
      <Stats
        items={[
          { label: "Reviewers", value: num(agents.length) },
          { label: "Decisions", value: num(decisions) },
          { label: "Sent as drafted", value: k.draft_approval_rate.toFixed(1), unit: "%", sub: "whole team · target 70%" },
          { label: "Edit distance", value: k.avg_edit_distance.toFixed(3), sub: "whole team · light under 0.2" },
        ]}
      />
      <Section title="Reviewers" caption="Ranked by decisions made in this range">
        <ul className="space-y-2.5">
          {agents.map((a, i) => (
            <li key={a.user_id} className="inset-surface rounded-[16px] px-4 py-3.5">
              <div className="flex items-center gap-3">
                <span className="tabular w-4 text-center text-[13px] text-zinc-400">{i + 1}</span>
                <Avatar name={a.user_full_name} size="md" />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[14px] font-semibold text-zinc-900">{a.user_full_name}</p>
                  <p className="truncate text-[12px] text-zinc-500">{a.user_email}</p>
                </div>
                <span className={cx("shrink-0 rounded-full px-2 py-0.5 text-[11px] font-medium", (ROLE[a.role] || ROLE.specialist).chip)}>{role(a.role)}</span>
              </div>
              <div className="mt-3.5 grid grid-cols-1 gap-x-6 gap-y-3 sm:grid-cols-3 sm:pl-7">
                <Metric label="Decisions" value={num(a.tickets_handled)} sub={`${pct(a.tickets_handled, decisions)} of the team's`} fill={share(a.tickets_handled, decisions)} on={on} delay={i * 60} />
                <Metric label="Sent as drafted" value={`${a.approval_rate}%`} fill={a.approval_rate} target={70} on={on} delay={i * 60 + 60} />
                <Metric label="Edit distance" value={a.avg_edit_distance.toFixed(3)} fill={a.avg_edit_distance * 100} target={20} on={on} delay={i * 60 + 120} />
              </div>
            </li>
          ))}
        </ul>
      </Section>
      <Note>
        Sent as drafted is the share of a person's decisions that sent the AI draft unchanged (the line marks the 70% target). Edit distance averages
        their sent drafts: 0 is untouched and 1 is rewritten; the line marks 0.2, under which edits count as light.
      </Note>
    </>
  );
}
