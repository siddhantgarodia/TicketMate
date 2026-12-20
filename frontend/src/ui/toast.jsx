import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { Check, Info, X } from "lucide-react";
import { cx } from "./primitives";

const ToastContext = createContext(() => {});
const DURATION = 4200;

// Notification banners, as macOS shows them: glass, top right, a filled symbol on the left.
const TONES = {
  success: { icon: Check, circle: "bg-ios-green" },
  error: { icon: X, circle: "bg-ios-red" },
  info: { icon: Info, circle: "bg-ios-blue" },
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
    setTimeout(() => onClose(toast.id), 200);
  }, [onClose, toast.id]);

  // The banner stays while the pointer is on it.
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
        "glass-strong group pointer-events-auto relative w-[344px] max-w-[calc(100vw-2rem)] rounded-[18px]",
        "transition-all duration-200 ease-out",
        leaving ? "translate-x-6 opacity-0" : "animate-slide-in-right",
      )}
    >
      <div className="flex items-start gap-3 px-3.5 py-3">
        <span className={cx("mt-px inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-white", tone.circle)}>
          <Icon className="h-4 w-4" strokeWidth={2.8} />
        </span>
        <div className="min-w-0 flex-1 pt-[3px]">
          <p className="text-[14px] font-semibold leading-tight text-zinc-900">{toast.title}</p>
          {toast.description && <p className="mt-0.5 text-[13px] leading-snug text-zinc-600">{toast.description}</p>}
        </div>
      </div>
      <button
        onClick={close}
        aria-label="Dismiss"
        className="absolute -left-2 -top-2 inline-flex h-5 w-5 items-center justify-center rounded-full bg-white/90 text-zinc-500 opacity-0 shadow-pill transition-opacity hover:text-zinc-900 group-hover:opacity-100 focus-visible:opacity-100"
      >
        <X className="h-3 w-3" strokeWidth={2.6} />
      </button>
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
      <div className="pointer-events-none fixed right-4 top-4 z-[100] flex flex-col items-end gap-2" aria-live="polite">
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
