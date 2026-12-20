import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";
import { cx } from "./primitives";

// A glass sheet: dims the page, springs in, closes on Escape or a click outside,
// focuses its first field and returns focus to where it was.
export default function Modal({ open = true, onClose, title, description, children, footer, width = "max-w-lg" }) {
  const panel = useRef(null);
  const [closing, setClosing] = useState(false);

  const close = () => {
    setClosing(true);
    setTimeout(onClose, 160);
  };

  useEffect(() => {
    if (!open) return;
    const previous = document.activeElement;
    const onKey = (e) => e.key === "Escape" && close();
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    requestAnimationFrame(() => panel.current?.querySelector("input, textarea, select")?.focus());
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
      previous?.focus?.();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  if (!open) return null;
  return createPortal(
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto p-4 pt-[10vh]">
      <div
        className={cx("fixed inset-0 bg-black/20 transition-opacity duration-150", closing ? "opacity-0" : "animate-fade-in")}
        onClick={close}
      />
      <div
        ref={panel}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className={cx(
          "glass-strong relative w-full rounded-[26px] transition-all duration-150",
          width, closing ? "translate-y-1 scale-[0.97] opacity-0" : "animate-scale-in",
        )}
      >
        <div className="flex items-start gap-3 px-6 pb-1 pt-5">
          <div className="min-w-0 flex-1">
            <h2 className="text-[19px] font-bold tracking-[-0.02em] text-zinc-900">{title}</h2>
            {description && <p className="mt-0.5 text-[13px] leading-snug text-zinc-500">{description}</p>}
          </div>
          <button
            onClick={close}
            aria-label="Close"
            className="-mr-1 inline-flex h-7 w-7 items-center justify-center rounded-full bg-black/[0.06] text-zinc-500 transition-colors hover:bg-black/[0.1] hover:text-zinc-800"
          >
            <X className="h-3.5 w-3.5" strokeWidth={2.6} />
          </button>
        </div>
        <div className="px-6 py-4">{children}</div>
        {footer && <div className="flex items-center justify-end gap-2 px-6 pb-5 pt-1">{footer}</div>}
      </div>
    </div>,
    document.body,
  );
}
