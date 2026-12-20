// A card that opens into a larger sheet with more detail, the way App Store cards open: the card's own
// box grows from where it sits into a centred sheet on a spring, its content cross-fading into the detail,
// and shrinks back into the same spot on close. Built on the Web Animations API so it runs off React's render.
import { createContext, useCallback, useContext, useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ChevronRight, X } from "lucide-react";
import { cx } from "./primitives";

// The sheet's subtitle, e.g. the analytics range ("Last 7 days"), set once by the page.
export const SheetSubtitle = createContext("");

const ExpandCtx = createContext(null);

// A damped spring sampled into CSS linear() easing. response is the period in seconds; damping 1 is critical.
function spring(response, damping) {
  const w = (2 * Math.PI) / response;
  const x = (t) => {
    if (damping >= 1) return 1 - Math.exp(-w * t) * (1 + w * t);
    const wd = w * Math.sqrt(1 - damping * damping);
    return 1 - Math.exp(-damping * w * t) * (Math.cos(wd * t) + ((damping * w) / wd) * Math.sin(wd * t));
  };
  let end = 0;
  for (let t = 0; t < 2; t += 1 / 240) if (Math.abs(1 - x(t)) > 0.002) end = t;
  end += 1 / 240;
  const n = 50;
  const points = Array.from({ length: n + 1 }, (_, i) => (i === n ? 1 : +x((i / n) * end).toFixed(4)));
  return { easing: `linear(${points.join(", ")})`, duration: Math.round(end * 1000) };
}

const supportsLinear = typeof CSS !== "undefined" && CSS.supports?.("animation-timing-function", "linear(0, 1)");
const OPEN = supportsLinear ? spring(0.52, 0.8) : { easing: "cubic-bezier(0.32, 0.72, 0, 1)", duration: 560 };
const CLOSE = { easing: "cubic-bezier(0.32, 0.72, 0, 1)", duration: 420 };
const SOFT = "cubic-bezier(0.16, 1, 0.3, 1)";

// The card's glass shadow and the sheet's deeper one: same five layers, so the browser can blend between them.
const CARD_SHADOW =
  "inset 0 1px 0 0 rgb(255 255 255 / 0.9), inset 0 0 0 1px rgb(255 255 255 / 0.45), 0 0 0 0.5px rgb(0 0 0 / 0.07), 0 10px 30px -12px rgb(15 23 42 / 0.16), 0 2px 6px -2px rgb(15 23 42 / 0.05)";
const SHEET_SHADOW =
  "inset 0 1px 0 0 rgb(255 255 255 / 0.95), inset 0 0 0 1px rgb(255 255 255 / 0.5), 0 0 0 0.5px rgb(0 0 0 / 0.08), 0 40px 80px -20px rgb(15 23 42 / 0.32), 0 12px 28px -10px rgb(15 23 42 / 0.12)";

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), select, textarea, [tabindex]:not([tabindex="-1"])';
// Clicks on these inside a card do their own job instead of opening it.
const isControl = (el) =>
  !!el.closest("button, a, input, select, textarea, label, [role=tab], [data-no-expand]") && !el.closest("[data-expand-trigger]");

const reducedMotion = () => window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
const px = (b) => ({ left: `${b.left}px`, top: `${b.top}px`, width: `${b.width}px`, height: `${b.height}px` });

// The card's box without the press-down scale, so the sheet starts exactly where the card rests.
function restingRect(el) {
  const r = el.getBoundingClientRect();
  const width = el.offsetWidth;
  const height = el.offsetHeight;
  return { left: r.left + (r.width - width) / 2, top: r.top + (r.height - height) / 2, width, height };
}

export function ExpandableCard({ title, icon, tint, detail, width = 760, className, style, children }) {
  const card = useRef(null);
  const [open, setOpen] = useState(false);
  const [pressed, setPressed] = useState(false);
  // Opened from the keyboard: focus goes back to the chevron on close. From a click it isn't moved there.
  const byKeyboard = useRef(false);
  const show = useCallback((keyboard = false) => {
    byKeyboard.current = keyboard;
    setOpen(true);
  }, []);

  const onClick = (e) => {
    if (open || isControl(e.target) || window.getSelection()?.toString()) return;
    show();
  };
  const onPointerDown = (e) => {
    if (e.button === 0 && !isControl(e.target)) setPressed(true);
  };
  const release = () => setPressed(false);

  return (
    <ExpandCtx.Provider value={{ show, open, title }}>
      <div
        ref={card}
        className={cx(className, "expandable-card cursor-pointer", pressed && "is-pressed")}
        style={style}
        onClick={onClick}
        onPointerDown={onPointerDown}
        onPointerUp={release}
        onPointerLeave={release}
        onPointerCancel={release}
      >
        {children}
      </div>
      {open && (
        <Sheet card={card} title={title} icon={icon} tint={tint} width={width} restoreFocus={byKeyboard.current} onClosed={() => setOpen(false)}>
          {detail}
        </Sheet>
      )}
    </ExpandCtx.Provider>
  );
}

// A card's outer box: opens into a sheet when it has detail to show, a plain box otherwise.
export function CardShell({ detail, title, icon, tint, width, className, style, children }) {
  if (!detail) return <div className={className} style={style}>{children}</div>;
  return (
    <ExpandableCard title={title} icon={icon} tint={tint} detail={detail} width={width} className={className} style={style}>
      {children}
    </ExpandableCard>
  );
}

// The chevron in a card's corner: the keyboard and screen-reader way in, and a hint that the card opens.
export function ExpandButton({ className }) {
  const ctx = useContext(ExpandCtx);
  if (!ctx) return null;
  return (
    <button
      type="button"
      data-expand-trigger
      onClick={(e) => {
        e.stopPropagation();
        ctx.show(e.detail === 0);
      }}
      aria-haspopup="dialog"
      aria-expanded={ctx.open}
      aria-label={`Show details: ${ctx.title}`}
      className={cx(
        "expand-chevron inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-zinc-300 transition-colors duration-200 hover:bg-black/[0.05] hover:text-zinc-600",
        className,
      )}
    >
      <ChevronRight className="h-[17px] w-[17px]" strokeWidth={2.5} />
    </button>
  );
}

function Sheet({ card, title, icon: Icon, tint, width, restoreFocus, onClosed, children }) {
  const subtitle = useContext(SheetSubtitle);
  const titleId = useId();
  const scrim = useRef(null);
  const sheet = useRef(null);
  const veil = useRef(null);
  const ghost = useRef(null);
  const body = useRef(null);
  const content = useRef(null);
  const closer = useRef(null);
  const running = useRef([]);
  const closing = useRef(false);

  // Where the sheet comes to rest: centred, as tall as its content, never taller than the window.
  const restingBox = useCallback(() => {
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const w = Math.min(width, vw - 24);
    const b = body.current;
    b.style.width = `${w}px`;
    b.style.height = "auto";
    const h = Math.min(b.offsetHeight, vh - 40);
    b.style.height = `${h}px`;
    return { left: Math.round((vw - w) / 2), top: Math.max(20, Math.round((vh - h) / 2.15)), width: w, height: h };
  }, [width]);

  const finish = useCallback(() => {
    card.current && (card.current.style.visibility = "");
    onClosed();
    if (restoreFocus) card.current?.querySelector("[data-expand-trigger]")?.focus({ preventScroll: true });
  }, [card, onClosed, restoreFocus]);

  useLayoutEffect(() => {
    const el = card.current;
    const from = restingRect(el);

    // A frozen copy of the card rides on top of the sheet and fades as the detail comes in.
    const copy = el.cloneNode(true);
    copy.classList.remove("card", "expandable-card", "is-pressed", "animate-fade-up");
    copy.removeAttribute("style");
    copy.style.cssText = "width:100%;height:100%;margin:0";
    ghost.current.style.width = `${from.width}px`;
    ghost.current.style.height = `${from.height}px`;
    ghost.current.replaceChildren(copy);

    const to = restingBox();
    Object.assign(sheet.current.style, px(to));
    el.style.visibility = "hidden";
    // Focus the sheet itself, so Tab reaches the close button next without a ring showing after a click.
    sheet.current.focus({ preventScroll: true });
    const stop = () => running.current.forEach((a) => a.cancel());

    if (reducedMotion()) {
      ghost.current.style.opacity = "0";
      running.current = [
        sheet.current.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 160, easing: "ease-out" }),
        scrim.current.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 160, easing: "ease-out", fill: "both" }),
      ];
      return stop;
    }
    running.current = [
      sheet.current.animate(
        [
          { ...px(from), borderRadius: "22px", boxShadow: CARD_SHADOW },
          { ...px(to), borderRadius: "28px", boxShadow: SHEET_SHADOW },
        ],
        OPEN,
      ),
      scrim.current.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 380, easing: "ease-out", fill: "both" }),
      veil.current.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 320, easing: "ease-out", fill: "both" }),
      ghost.current.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 170, easing: "ease-out", fill: "both" }),
      content.current.animate(
        [{ opacity: 0, transform: "translateY(14px)" }, { opacity: 1, transform: "none" }],
        { duration: 460, delay: 90, easing: SOFT, fill: "both" },
      ),
      closer.current.animate(
        [{ opacity: 0, transform: "scale(0.6)" }, { opacity: 1, transform: "none" }],
        { duration: 380, delay: 160, easing: SOFT, fill: "both" },
      ),
    ];
    return stop;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const close = useCallback(() => {
    if (closing.current) return;
    closing.current = true;
    const s = sheet.current;
    // Start from wherever the sheet is right now, even mid-open.
    const cs = getComputedStyle(s);
    const now = {
      left: parseFloat(cs.left), top: parseFloat(cs.top), width: parseFloat(cs.width), height: parseFloat(cs.height),
    };
    const current = (node) => +getComputedStyle(node).opacity;
    const opacities = { content: current(content.current), ghost: current(ghost.current), veil: current(veil.current), scrim: current(scrim.current) };
    running.current.forEach((a) => a.cancel());

    if (reducedMotion()) {
      s.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 140, fill: "forwards" });
      scrim.current.animate([{ opacity: opacities.scrim }, { opacity: 0 }], { duration: 140, fill: "forwards" }).onfinish = finish;
      return;
    }
    const to = restingRect(card.current);
    const box = s.animate(
      [
        { ...px(now), borderRadius: "28px", boxShadow: SHEET_SHADOW },
        { ...px(to), borderRadius: "22px", boxShadow: CARD_SHADOW },
      ],
      { ...CLOSE, fill: "forwards" },
    );
    content.current.animate([{ opacity: opacities.content }, { opacity: 0, transform: "translateY(6px)" }], { duration: 130, easing: "ease-in", fill: "forwards" });
    closer.current.animate([{ opacity: 1 }, { opacity: 0, transform: "scale(0.6)" }], { duration: 120, easing: "ease-in", fill: "forwards" });
    ghost.current.animate([{ opacity: opacities.ghost }, { opacity: 1 }], { duration: 240, delay: 60, easing: "ease-out", fill: "forwards" });
    veil.current.animate([{ opacity: opacities.veil }, { opacity: 0 }], { duration: 300, easing: "ease-out", fill: "forwards" });
    scrim.current.animate([{ opacity: opacities.scrim }, { opacity: 0 }], { duration: 360, easing: "ease-out", fill: "forwards" });
    box.onfinish = finish;
  }, [card, finish]);

  // Escape closes; Tab stays inside the sheet.
  useEffect(() => {
    const onKey = (e) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        close();
      } else if (e.key === "Tab") {
        const items = [...sheet.current.querySelectorAll(FOCUSABLE)].filter((n) => !n.closest("[inert]") && n.offsetParent !== null);
        if (!items.length) return;
        const first = items[0];
        const last = items[items.length - 1];
        if (document.activeElement === sheet.current) {
          e.preventDefault();
          (e.shiftKey ? last : first).focus();
        } else if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    const onResize = () => {
      if (closing.current) return;
      running.current.forEach((a) => a.finish());
      Object.assign(sheet.current.style, px(restingBox()));
    };
    document.addEventListener("keydown", onKey, true);
    window.addEventListener("resize", onResize);
    return () => {
      document.removeEventListener("keydown", onKey, true);
      window.removeEventListener("resize", onResize);
    };
  }, [close, restingBox]);

  return createPortal(
    <div className="fixed inset-0 z-50">
      <div ref={scrim} className="sheet-scrim absolute inset-0" onClick={close} aria-hidden="true" />
      <div ref={sheet} role="dialog" aria-modal="true" aria-labelledby={titleId} tabIndex={-1} className="sheet-box fixed overflow-hidden outline-none">
        <div ref={veil} className="pointer-events-none absolute inset-0 bg-white/60" />
        <div ref={ghost} className="ghost-freeze pointer-events-none absolute left-0 top-0" inert="" aria-hidden="true" />
        <div ref={body} className="absolute left-0 top-0 overflow-y-auto overscroll-contain">
          <div ref={content} className="px-6 pb-7 pt-5 sm:px-7">
            <div className="flex items-center gap-2 pr-10">
              {Icon && <Icon className={cx("h-[18px] w-[18px] shrink-0", tint?.icon || "text-zinc-400")} strokeWidth={2.3} />}
              <h2 id={titleId} className="text-[19px] font-bold tracking-[-0.02em] text-zinc-900">{title}</h2>
            </div>
            {subtitle && <p className="mt-0.5 text-[13px] text-zinc-500">{subtitle}</p>}
            <div className="mt-5">{children}</div>
          </div>
        </div>
        <div ref={closer} className="absolute right-4 top-4 z-10">
          <button
            type="button"
            onClick={close}
            aria-label="Close"
            className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-[rgb(118_118_128/0.14)] text-zinc-500 backdrop-blur-md transition-colors hover:bg-[rgb(118_118_128/0.22)] hover:text-zinc-800"
          >
            <X className="h-4 w-4" strokeWidth={2.6} />
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
