import { useEffect, useRef, useState } from "react";
import { CloudOff, LoaderCircle, RefreshCw } from "lucide-react";
import { haptic } from "./platform";

type Phase = "idle" | "updating" | "offline";

const TRIGGER = 64;
const MAX = 110;
const EASE = "transform 0.4s cubic-bezier(0.3, 1.2, 0.5, 1), opacity 0.25s";

async function reloadLatest() {
  try {
    const reg = await navigator.serviceWorker?.getRegistration();
    if (reg) await Promise.race([reg.update(), new Promise((r) => setTimeout(r, 3000))]);
  } catch {}
  location.reload();
}

export function PullToRefresh() {
  const [phase, setPhase] = useState<Phase>("idle");
  const wrap = useRef<HTMLDivElement>(null);
  const icon = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const main = document.querySelector("main");
    const root = document.documentElement;
    let startY: number | null = null;
    let pull = 0;
    let frame = 0;
    let armed = false;
    let busy = false;
    let timer = 0;

    const paint = (v: number, animate: boolean) => {
      const w = wrap.current;
      const ease = animate ? EASE : "none";
      if (main) {
        main.style.transition = ease;
        main.style.transform = v ? `translate3d(0, ${v}px, 0)` : "";
      }
      if (w) {
        w.style.transition = ease;
        w.style.opacity = String(Math.min(1, v / TRIGGER));
        w.style.transform = `translate3d(-50%, calc(env(safe-area-inset-top) + ${v / 2 - 20}px), 0) scale(${Math.min(1, 0.6 + v / TRIGGER / 2.5)})`;
      }
      if (icon.current) {
        icon.current.style.transform = `rotate(${v * 3}deg)`;
        icon.current.style.color = v >= TRIGGER ? "var(--accent)" : "var(--dim)";
      }
    };

    const onStart = (e: TouchEvent) => {
      const ok = !busy && window.scrollY <= 0 && e.touches.length === 1 && !document.querySelector("[role=dialog]");
      startY = ok ? e.touches[0]!.clientY : null;
      armed = false;
    };
    const onMove = (e: TouchEvent) => {
      if (startY === null) return;
      const d = e.touches[0]!.clientY - startY;
      const v = d > 0 && window.scrollY <= 0 ? Math.min(MAX, d * 0.5) : 0;
      if (v > 0 && !root.classList.contains("pulling")) {
        root.classList.add("pulling");
        if (main) main.style.willChange = "transform";
      }
      if (v >= TRIGGER && !armed) {
        armed = true;
        haptic(8);
      } else if (v < TRIGGER) armed = false;
      pull = v;
      if (!frame) frame = requestAnimationFrame(() => {
        frame = 0;
        paint(pull, false);
      });
    };
    const settle = () => {
      root.classList.remove("pulling");
      if (main) main.style.willChange = "";
    };
    const onEnd = () => {
      if (startY === null) return;
      startY = null;
      cancelAnimationFrame(frame);
      frame = 0;
      const v = pull;
      pull = 0;
      if (v < TRIGGER) {
        paint(0, true);
        window.setTimeout(settle, 400);
        return;
      }
      busy = true;
      if (!navigator.onLine) {
        paint(TRIGGER, true);
        setPhase("offline");
        window.clearTimeout(timer);
        timer = window.setTimeout(() => {
          paint(0, true);
          setPhase("idle");
          busy = false;
          window.setTimeout(settle, 400);
        }, 1600);
        return;
      }
      paint(TRIGGER, true);
      setPhase("updating");
      void reloadLatest();
    };

    window.addEventListener("touchstart", onStart, { passive: true });
    window.addEventListener("touchmove", onMove, { passive: true });
    window.addEventListener("touchend", onEnd);
    window.addEventListener("touchcancel", onEnd);
    return () => {
      cancelAnimationFrame(frame);
      window.clearTimeout(timer);
      window.removeEventListener("touchstart", onStart);
      window.removeEventListener("touchmove", onMove);
      window.removeEventListener("touchend", onEnd);
      window.removeEventListener("touchcancel", onEnd);
    };
  }, []);

  const label = phase === "updating" ? "Aggiorno Wallet…" : phase === "offline" ? "Sei offline" : "";

  return (
    <div ref={wrap} aria-live="polite" className="pull-sync pointer-events-none fixed left-1/2 top-0 z-40 flex items-center gap-2" style={{ opacity: 0 }}>
      <span className="pull-sync-bubble flex h-10 w-10 items-center justify-center rounded-full">
        {phase === "updating" ? <LoaderCircle size={20} aria-hidden className="animate-spin text-[var(--accent)]" />
        : phase === "offline" ? <CloudOff size={19} aria-hidden className="text-[var(--dim)]" />
        : <span ref={icon} className="flex"><RefreshCw size={19} aria-hidden /></span>}
      </span>
      {label && <span className="pull-sync-bubble whitespace-nowrap rounded-full px-3 py-2 text-[13px] font-medium">{label}</span>}
    </div>
  );
}
