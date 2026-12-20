import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { AlertCircle, ArrowRight, ChevronRight, CreditCard, Eye, EyeOff, RotateCcw, ShieldCheck, UserCog, Wrench } from "lucide-react";
import { useAuth } from "../hooks/useAuth";
import { LogoMark } from "../ui/Logo";
import { Button, Callout, IconTile, cx } from "../ui/primitives";

const DEMO_ACCOUNTS = [
  { email: "senior@supporttriangle.com", password: "senior123", role: "Senior agent", note: "Approves refunds, runs A/B tests, analytics", icon: ShieldCheck, tile: "from-[#4AA8FF] to-[#0A6CFF]" },
  { email: "refund@supporttriangle.com", password: "refund123", role: "Refund specialist", note: "Refund queue", icon: RotateCcw, tile: "from-[#FFB443] to-[#FF8A00]" },
  { email: "billing@supporttriangle.com", password: "billing123", role: "Billing specialist", note: "Billing queue", icon: CreditCard, tile: "from-[#5DD3E6] to-[#20A2BA]" },
  { email: "technical@supporttriangle.com", password: "technical123", role: "Technical specialist", note: "Technical queue", icon: Wrench, tile: "from-[#C97CF0] to-[#A243D4]" },
  { email: "admin@supporttriangle.com", password: "admin123", role: "Admin", note: "Everything, plus team management", icon: UserCog, tile: "from-[#8E8E93] to-[#636366]" },
];

function loginError(err) {
  const detail = err.response?.data?.detail;
  const status = err.response?.status;
  if (detail) return Array.isArray(detail) ? detail[0]?.msg : detail;
  if (status) return `The server answered with HTTP ${status}. Please try again in a moment.`;
  return "Can't reach the server. Check your connection and try again.";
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
    <div className="relative flex min-h-screen items-center justify-center overflow-hidden px-5 py-12">
      <div className="wallpaper-vivid pointer-events-none fixed inset-0 -z-10" aria-hidden />

      <div className="w-full max-w-[400px]">
        <div className="flex flex-col items-center text-center animate-fade-up">
          <LogoMark className="h-16 w-16" />
          <h1 className="mt-5 font-display text-[28px] font-bold tracking-[-0.025em] text-zinc-900">Sign in to SupportTriangle</h1>
          <p className="mt-1.5 max-w-[360px] text-balance text-[15px] leading-snug text-zinc-600">
            The AI drafts every reply with its sources. A person checks it and sends it.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="glass-strong mt-7 rounded-[26px] p-5 animate-fade-up" style={{ animationDelay: "60ms" }}>
          {/* Grouped fields, as on iOS: one surface, a hairline between */}
          <div className="divide-y divide-black/[0.07] overflow-hidden rounded-[14px] bg-white/80 shadow-[0_0_0_0.5px_rgb(0_0_0/0.1)] transition-shadow focus-within:shadow-focus">
            <input
              type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)}
              aria-label="Email" placeholder="Email"
              className="block h-12 w-full border-0 bg-transparent px-4 text-[15px] text-zinc-900 placeholder:text-zinc-400 focus:outline-none"
            />
            <div className="relative">
              <input
                type={showPassword ? "text" : "password"} required autoComplete="current-password" value={password}
                onChange={(e) => setPassword(e.target.value)} aria-label="Password" placeholder="Password"
                className="block h-12 w-full border-0 bg-transparent pl-4 pr-12 text-[15px] text-zinc-900 placeholder:text-zinc-400 focus:outline-none"
              />
              <button
                type="button" onClick={() => setShowPassword((v) => !v)}
                aria-label={showPassword ? "Hide password" : "Show password"}
                className="absolute right-2 top-1/2 -translate-y-1/2 rounded-full p-2 text-zinc-400 transition-colors hover:bg-black/[0.05] hover:text-zinc-700"
              >
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>

          {error && <Callout tone="danger" icon={AlertCircle} className="mt-3">{error}</Callout>}

          <Button type="submit" variant="primary" size="lg" className="mt-4 w-full" loading={loading} disabled={busy} iconRight={loading ? null : ArrowRight}>
            {loading ? "Signing in…" : "Sign in"}
          </Button>
        </form>

        <p className="mb-2 mt-7 px-4 text-[13px] font-semibold text-zinc-600 animate-fade-up" style={{ animationDelay: "120ms" }}>Or try a demo account</p>
        <div className="glass overflow-hidden rounded-[22px] animate-fade-up" style={{ animationDelay: "160ms" }}>
          {DEMO_ACCOUNTS.map((a, i) => (
            <button
              key={a.email}
              type="button"
              onClick={() => signInAs(a)}
              disabled={busy}
              className={cx(
                "group relative flex w-full items-center gap-3 px-4 py-2.5 text-left transition-colors duration-150 hover:bg-white/50 active:bg-white/70",
                "disabled:cursor-wait disabled:opacity-60",
                i > 0 && "before:absolute before:left-[60px] before:right-0 before:top-0 before:h-px before:bg-black/[0.07]",
              )}
            >
              <IconTile icon={a.icon} gradient={a.tile} />
              <div className="min-w-0 flex-1">
                <p className="text-[14px] font-medium text-zinc-900">{a.role}</p>
                <p className="truncate text-[12px] text-zinc-500">{a.note}</p>
              </div>
              {demoLoading === a.email ? (
                <span className="h-4 w-4 animate-spin rounded-full border-2 border-zinc-300 border-t-zinc-700" />
              ) : (
                <ChevronRight className="h-4 w-4 text-zinc-300 transition-transform duration-150 group-hover:translate-x-0.5 group-hover:text-zinc-500" strokeWidth={2.4} />
              )}
            </button>
          ))}
        </div>

        <p className="mt-6 text-center text-[12px] text-zinc-500">A portfolio project. Customers, accounts and charges are demo data.</p>
      </div>
    </div>
  );
}
