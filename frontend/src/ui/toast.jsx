import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { CheckCircle2, Info, X, XCircle } from "lucide-react";
import { cx } from "./primitives";

const ToastContext = createContext(() => {});
const DURATION = 4200;

const TONES = {
  success: { icon: CheckCircle2, iconClass: "text-emerald-500", bar: "bg-emerald-500" },
  error: { icon: XCircle, iconClass: "text-rose-500", bar: "bg-rose-500" },
  info: { icon: Info, iconClass: "text-brand-500", bar: "bg-brand-500" },
};

function ToastItem({ toast, onClose }) {
  const [leaving, setLeaving] = useState(false);
  const [paused, setPaused] = useState(false);
  const remaining = useRef(DURATION);
  const started = useRef(Date.now());
  const tone = TONES[toast.type] || TONES.info;
  const Icon = tone.icon;

  const close = useCallback(() => {
    setLeaving(true);
    setTimeout(() => onClose(toast.id), 180);
  }, [onClose, toast.id]);

  useEffect(() => {
    if (paused) return;
    started.current = Date.now();
    const t = setTimeout(close, remaining.current);
    return () => {
      clearTimeout(t);
      remaining.current -= Date.now() - started.current;
    };
  }, [paused, close]);

  return (
    <div
      role="status"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      className={cx(
        "pointer-events-auto relative w-[360px] max-w-[calc(100vw-2rem)] overflow-hidden rounded-xl bg-white shadow-overlay ring-1 ring-zinc-900/5",
        "transition-all duration-200 ease-out",
        leaving ? "translate-x-4 opacity-0" : "animate-slide-in-right",
      )}
    >
      <div className="flex items-start gap-3 px-4 py-3.5">
        <Icon className={cx("mt-0.5 h-[18px] w-[18px] shrink-0", tone.iconClass)} strokeWidth={2} />
        <div className="min-w-0 flex-1">
          <p className="text-sm font-medium text-zinc-900">{toast.title}</p>
          {toast.description && <p className="mt-0.5 text-xs leading-relaxed text-zinc-500">{toast.description}</p>}
        </div>
        <button onClick={close} aria-label="Dismiss" className="-mr-1 rounded-md p-1 text-zinc-400 transition-colors hover:bg-zinc-100 hover:text-zinc-700">
          <X className="h-3.5 w-3.5" />
        </button>
      </div>
      <div className="absolute inset-x-0 bottom-0 h-0.5 bg-zinc-100">
        <div
          className={cx("h-full origin-left", tone.bar)}
          style={{ animation: `toast-timer ${DURATION}ms linear forwards`, animationPlayState: paused ? "paused" : "running" }}
        />
      </div>
    </div>
  );
}

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);
  const remove = useCallback((id) => setToasts((t) => t.filter((x) => x.id !== id)), []);
  const push = useCallback((title, { type = "success", description } = {}) => {
    const id = Math.random().toString(36).slice(2);
    setToasts((t) => [...t.slice(-3), { id, title, type, description }]);
  }, []);
  return (
    <ToastContext.Provider value={push}>
      {children}
      <div className="pointer-events-none fixed bottom-5 right-5 z-[100] flex flex-col items-end gap-2" aria-live="polite">
        {toasts.map((t) => <ToastItem key={t.id} toast={t} onClose={remove} />)}
      </div>
    </ToastContext.Provider>
  );
}

export const useToast = () => useContext(ToastContext);

export const errorText = (e) => {
  const d = e?.response?.data?.detail;
  if (Array.isArray(d)) return d.map((x) => x.msg).join("; ");
  return d || e?.message || "Something went wrong";
};
