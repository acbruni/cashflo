import { useEffect, useRef, type ReactNode } from "react";
import { X } from "lucide-react";
import { isAndroid } from "./platform";

const money = new Intl.NumberFormat("it-IT", { style: "currency", currency: "EUR" });
export const HIDDEN = "••••";

export function fmt(cents: number, hidden: boolean) {
  return hidden ? HIDDEN : money.format(cents / 100);
}
export function fmtSigned(cents: number, hidden: boolean) {
  if (hidden) return HIDDEN;
  return cents < 0 ? `−${money.format(-cents / 100)}` : `+${money.format(cents / 100)}`;
}

export function parseAmountToCents(raw: string, allowNegative = false): number | null {
  let cleaned = raw.replace(/[\s€]/g, "");
  if (cleaned.includes(",")) cleaned = cleaned.replace(/\./g, "").replace(",", ".");
  const pattern = allowNegative ? /^-?\d+(\.\d{1,2})?$/ : /^\d+(\.\d{1,2})?$/;
  if (!pattern.test(cleaned)) return null;
  const cents = Math.round(Number(cleaned) * 100);
  if (Math.abs(cents) > 999_999_999) return null;
  if (!allowNegative && cents <= 0) return null;
  return cents;
}

export function centsToInput(cents: number): string {
  return (cents / 100).toFixed(2).replace(".", ",");
}

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
export const monthLabel = (k: string) =>
  cap(new Intl.DateTimeFormat("it-IT", { month: "long", year: "numeric" }).format(new Date(`${k}-01T00:00:00`)));
export const monthName = (k: string) =>
  cap(new Intl.DateTimeFormat("it-IT", { month: "long" }).format(new Date(`${k}-01T00:00:00`)));
export const dayLabel = (d: string) =>
  new Intl.DateTimeFormat("it-IT", { weekday: "short", day: "numeric", month: "short" }).format(new Date(`${d}T00:00:00`));

export const isTouch = () => typeof window !== "undefined" && window.matchMedia("(pointer: coarse)").matches;

export function Sheet({
  title,
  icon,
  onClose,
  children,
  wide = false,
  header,
  center = false,
}: {
  center?: boolean;
  header?: ReactNode;
  title: string;
  icon?: ReactNode;
  onClose: () => void;
  children: ReactNode;
  wide?: boolean;
}) {
  const panel = useRef<HTMLDivElement>(null);
  const suppressBackdropUntil = useRef(0);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  center = center && !isAndroid;
  useEffect(() => {
    if (!isAndroid) return;
    const marker = `sheet-${Math.random().toString(36).slice(2)}`;
    history.pushState({ ...(history.state ?? {}), sheet: marker }, "");
    let popped = false;
    const onPop = () => {
      popped = true;
      closeRef.current();
    };
    window.addEventListener("popstate", onPop);
    return () => {
      window.removeEventListener("popstate", onPop);
      if (!popped && history.state?.sheet === marker) history.back();
    };
  }, []);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [onClose]);
  return (
    <div
      className={`sheet-backdrop fixed inset-0 z-50 flex justify-center ${center ? "sheet-center items-center px-4 pb-[env(safe-area-inset-bottom)] pt-[env(safe-area-inset-top)]" : "items-end sm:items-center sm:p-6"}`}
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onMouseDown={(e) => e.target === e.currentTarget && Date.now() > suppressBackdropUntil.current && onClose()}
    >
      <div
        ref={panel}
        onChangeCapture={(e) => {
          const el = e.target as HTMLElement;
          if (el.tagName === "SELECT" || (el as HTMLInputElement).type === "date") suppressBackdropUntil.current = Date.now() + 1500;
        }}
        onBlurCapture={(e) => {
          const el = e.target as HTMLElement;
          if (el.tagName === "SELECT" || el.tagName === "INPUT") suppressBackdropUntil.current = Date.now() + 1500;
        }}
        className={`sheet-panel box-border flex max-h-[92dvh] w-full min-w-0 flex-col overflow-hidden bg-[var(--surface)] text-[var(--text)] shadow-2xl ${center ? "max-w-md rounded-[28px]" : `rounded-t-[22px] sm:rounded-[22px] ${wide ? "sm:max-w-2xl" : "sm:max-w-lg"}`}`}
      >
        {!center && <div className="mx-auto mt-2 h-1.5 w-10 shrink-0 rounded-full bg-[var(--border)] sm:hidden" aria-hidden />}
        {header ?? (
        <div className="flex shrink-0 items-center justify-between gap-2 px-5 pb-2 pt-3 sm:pt-5">
          <h2 className="flex min-w-0 items-center gap-2 text-lg font-semibold">
            {icon}
            <span className="truncate">{title}</span>
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Chiudi"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--surface-alt)]"
          >
            <X size={18} aria-hidden />
          </button>
        </div>
        )}
        <div className={`min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 ${center ? "pb-5" : "pb-[max(1.25rem,env(safe-area-inset-bottom))]"}`}>
          {children}
        </div>
      </div>
    </div>
  );
}

export function Segmented<T extends string>({
  value,
  options,
  onChange,
  label,
  size = "md",
}: {
  value: T;
  options: { value: T; label: ReactNode; activeBg?: string; activeFg?: string }[];
  onChange: (v: T) => void;
  label: string;
  size?: "sm" | "md";
}) {
  return (
    <div role="group" aria-label={label} className="flex gap-1 rounded-full bg-[var(--surface-alt)] p-1">
      {options.map((o) => {
        const active = o.value === value;
        return (
          <button
            key={o.value}
            type="button"
            aria-pressed={active}
            onClick={() => onChange(o.value)}
            className={`flex flex-1 items-center justify-center gap-1.5 rounded-full font-medium transition-colors ${size === "sm" ? "px-3 py-1 text-xs" : "px-4 py-2 text-sm"}`}
            style={
              active
                ? { background: o.activeBg ?? "var(--surface)", color: o.activeFg ?? "var(--text)", boxShadow: "0 1px 3px rgb(0 0 0 / 0.12)" }
                : { color: "var(--dim)" }
            }
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}
