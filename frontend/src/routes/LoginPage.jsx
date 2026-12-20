import { useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  ArrowRight, BarChart3, CheckCircle2, Eye, EyeOff, Lock, Mail, ShieldCheck, Sparkles, AlertCircle,
} from "lucide-react";
import { useAuth } from "../hooks/useAuth";
import { LogoMark } from "../ui/Logo";
import { Button, Callout, cx } from "../ui/primitives";

const DEMO_ACCOUNTS = [
  { email: "senior@supporttriangle.com", password: "senior123", role: "Senior agent", note: "Approves refunds, runs A/B tests, analytics" },
  { email: "refund@supporttriangle.com", password: "refund123", role: "Refund specialist", note: "Refund queue" },
  { email: "billing@supporttriangle.com", password: "billing123", role: "Billing specialist", note: "Billing queue" },
  { email: "technical@supporttriangle.com", password: "technical123", role: "Technical specialist", note: "Technical queue" },
  { email: "admin@supporttriangle.com", password: "admin123", role: "Admin", note: "Everything, plus team management" },
];

const POINTS = [
  { icon: Sparkles, title: "Drafts with sources", text: "Every reply cites the help article or account record it came from." },
  { icon: ShieldCheck, title: "People stay in charge", text: "Refunds come from policy rules, and nothing is sent until an agent approves it." },
  { icon: BarChart3, title: "Measured, not guessed", text: "Funnel, SLAs, repeat contact and A/B tests of the prompts." },
];

function loginError(err) {
  const detail = err.response?.data?.detail;
  const status = err.response?.status;
  if (detail) return Array.isArray(detail) ? detail[0]?.msg : detail;
  if (status) return `The server answered with HTTP ${status}. Please try again in a moment.`;
  return "Can't reach the server. Check your connection and try again.";
}

function PreviewCard() {
  return (
    <div className="relative mx-auto w-full max-w-sm animate-float">
      <div className="absolute -inset-6 rounded-[28px] bg-brand-500/20 blur-2xl" />
      <div className="relative rounded-2xl bg-white/95 p-4 text-left shadow-overlay ring-1 ring-white/40 backdrop-blur">
        <div className="mb-3 flex items-center justify-between">
          <span className="inline-flex items-center gap-1.5 rounded-md bg-amber-50 px-1.5 py-0.5 text-2xs font-medium text-amber-700 ring-1 ring-inset ring-amber-600/20">
            Refund · 96%
          </span>
          <span className="text-2xs text-zinc-400">Drafted in 2.1s</span>
        </div>
        <p className="text-[13px] leading-relaxed text-zinc-700">
          Hi Fatima, the renewal was charged 1 day ago, inside our 14-day window, so you're eligible for a full refund
          <span className="mx-0.5 rounded bg-brand-50 px-1 font-mono text-[10px] text-brand-700 ring-1 ring-inset ring-brand-600/15">refund_eligibility</span>.
          Card refunds take 5–7 business days
          <span className="mx-0.5 rounded bg-brand-50 px-1 font-mono text-[10px] text-brand-700 ring-1 ring-inset ring-brand-600/15">refund_timelines</span>.
        </p>
        <div className="mt-3 flex items-center justify-between rounded-xl bg-zinc-50 px-3 py-2 ring-1 ring-inset ring-zinc-200/70">
          <div>
            <p className="text-2xs text-zinc-500">Proposed by the refund rules</p>
            <p className="text-sm font-semibold text-zinc-900">$948.00 full refund</p>
          </div>
          <span className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1.5 text-2xs font-semibold text-white">
            <CheckCircle2 className="h-3 w-3" /> Approve
          </span>
        </div>
      </div>
    </div>
  );
}

export default function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [demoLoading, setDemoLoading] = useState(null);

  async function signIn(e, p) {
    setError("");
    try {
      await login(e, p);
      navigate("/tickets", { replace: true });
    } catch (err) {
      setError(loginError(err));
    }
  }

  async function handleSubmit(ev) {
    ev.preventDefault();
    setLoading(true);
    await signIn(email, password);
    setLoading(false);
  }

  async function signInAs(account) {
    setEmail(account.email);
    setPassword(account.password);
    setDemoLoading(account.email);
    await signIn(account.email, account.password);
    setDemoLoading(null);
  }

  const busy = loading || demoLoading !== null;

  return (
    <div className="flex min-h-screen bg-white">
      {/* Product panel */}
      <div className="relative hidden w-[46%] overflow-hidden bg-zinc-950 lg:flex lg:flex-col">
        <div className="absolute inset-0 bg-[radial-gradient(60%_50%_at_20%_10%,rgb(99_102_241/0.35),transparent),radial-gradient(50%_40%_at_90%_80%,rgb(139_92_246/0.28),transparent)]" />
        <div
          className="absolute inset-0 opacity-[0.07]"
          style={{ backgroundImage: "linear-gradient(white 1px, transparent 1px), linear-gradient(90deg, white 1px, transparent 1px)", backgroundSize: "36px 36px" }}
        />
        <div className="relative flex flex-1 flex-col px-12 py-10">
          <div className="flex items-center gap-2.5">
            <LogoMark className="h-8 w-8" />
            <span className="text-[15px] font-semibold tracking-[-0.01em] text-white">SupportTriangle</span>
          </div>

          <div className="mt-auto mb-10 animate-fade-up">
            <h2 className="max-w-md text-[30px] font-semibold leading-[1.15] tracking-[-0.025em] text-white">
              Every reply drafted, sourced and checked. Then a person sends it.
            </h2>
            <div className="mt-8 space-y-5">
              {POINTS.map(({ icon: Icon, title, text }, i) => (
                <div key={title} className="flex gap-3.5 animate-fade-up" style={{ animationDelay: `${120 + i * 80}ms` }}>
                  <span className="mt-0.5 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white/[0.07] text-brand-300 ring-1 ring-inset ring-white/10">
                    <Icon className="h-4 w-4" strokeWidth={2} />
                  </span>
                  <div>
                    <p className="text-sm font-medium text-white">{title}</p>
                    <p className="mt-0.5 text-[13px] leading-relaxed text-zinc-400">{text}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="mb-auto animate-fade-up" style={{ animationDelay: "360ms" }}>
            <PreviewCard />
          </div>

          <p className="mt-10 text-2xs text-zinc-500">A portfolio project. Customers, accounts and charges are demo data.</p>
        </div>
      </div>

      {/* Sign-in form */}
      <div className="flex flex-1 items-center justify-center px-6 py-12">
        <div className="w-full max-w-[380px] animate-fade-up">
          <div className="mb-8 lg:hidden">
            <LogoMark className="h-10 w-10" />
          </div>
          <h1 className="text-2xl font-semibold tracking-[-0.02em] text-zinc-900">Welcome back</h1>
          <p className="mt-1.5 text-sm text-zinc-500">Sign in to your support workspace.</p>

          <form onSubmit={handleSubmit} className="mt-8 space-y-4">
            <label className="block">
              <span className="mb-1.5 block text-xs font-medium text-zinc-700">Work email</span>
              <div className="relative">
                <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" />
                <input
                  type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)}
                  className="field h-10 pl-9" placeholder="you@company.com"
                />
              </div>
            </label>
            <label className="block">
              <span className="mb-1.5 block text-xs font-medium text-zinc-700">Password</span>
              <div className="relative">
                <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" />
                <input
                  type={showPassword ? "text" : "password"} required autoComplete="current-password" value={password}
                  onChange={(e) => setPassword(e.target.value)} className="field h-10 pl-9 pr-10" placeholder="••••••••"
                />
                <button
                  type="button" onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  className="absolute right-1.5 top-1/2 -translate-y-1/2 rounded-md p-1.5 text-zinc-400 transition-colors hover:bg-zinc-100 hover:text-zinc-700"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </label>

            {error && <Callout tone="danger" icon={AlertCircle}>{error}</Callout>}

            <Button type="submit" variant="dark" size="lg" className="w-full" loading={loading} disabled={busy} iconRight={loading ? null : ArrowRight}>
              {loading ? "Signing in" : "Sign in"}
            </Button>
          </form>

          <div className="my-8 flex items-center gap-3">
            <span className="h-px flex-1 bg-zinc-200" />
            <span className="text-2xs font-medium text-zinc-400">OR EXPLORE AS A DEMO USER</span>
            <span className="h-px flex-1 bg-zinc-200" />
          </div>

          <div className="space-y-1.5">
            {DEMO_ACCOUNTS.map((a, i) => (
              <button
                key={a.email}
                type="button"
                onClick={() => signInAs(a)}
                disabled={busy}
                style={{ animationDelay: `${80 + i * 40}ms` }}
                className={cx(
                  "group flex w-full items-center gap-3 rounded-xl border border-zinc-200/80 bg-white px-3.5 py-2.5 text-left shadow-xs",
                  "transition-all duration-150 hover:-translate-y-px hover:border-zinc-300 hover:shadow-raised active:translate-y-0",
                  "disabled:cursor-wait disabled:opacity-60 animate-fade-up",
                )}
              >
                <div className="min-w-0 flex-1">
                  <p className="text-[13px] font-medium text-zinc-900">{a.role}</p>
                  <p className="truncate text-2xs text-zinc-500">{a.note}</p>
                </div>
                {demoLoading === a.email ? (
                  <span className="h-4 w-4 animate-spin rounded-full border-2 border-zinc-300 border-t-zinc-800" />
                ) : (
                  <ArrowRight className="h-4 w-4 text-zinc-300 transition-all duration-150 group-hover:translate-x-0.5 group-hover:text-zinc-700" />
                )}
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
