import { useEffect, useRef, type ReactNode } from "react";
import { ChevronRight } from "lucide-react";
import { shiftDay } from "./finance";
import { todayLocal, type MoneyKind } from "./ledger";
import { isTouch } from "./ui";

export const DEFAULT_CATEGORIES: Record<MoneyKind, string[]> = {
  entrata: ["Stipendio", "Rimborsi"],
  spesa: ["Spesa", "Casa", "Trasporti", "Salute", "Svago", "Abbigliamento"],
};

export const NEW_CATEGORY = "__nuova__";

export const row = "flex min-h-[46px] items-center gap-3 px-4 [&>span]:text-[15px]";

function dateLabel(iso: string): string {
  const today = todayLocal();
  const d = new Date(`${iso}T00:00:00`);
  const pretty = new Intl.DateTimeFormat("it-IT", { day: "numeric", month: "short" }).format(d);
  if (iso === today) return `Oggi, ${pretty}`;
  if (iso === shiftDay(today, -1)) return `Ieri, ${pretty}`;
  return new Intl.DateTimeFormat("it-IT", { weekday: "short", day: "numeric", month: "short", year: "numeric" }).format(d);
}

export function FormHeader({
  title,
  onCancel,
  onConfirm,
  confirmLabel,
  canConfirm,
  color,
}: {
  title: string;
  onCancel: () => void;
  onConfirm: () => void;
  confirmLabel: string;
  canConfirm: boolean;
  color: string;
}) {
  return (
    <div className="form-header grid shrink-0 grid-cols-[1fr_auto_1fr] items-center gap-2 px-4 pb-1 pt-2 sm:pt-4">
      <button type="button" onClick={onCancel} className="form-cancel justify-self-start px-1 py-2 text-[17px]" style={{ color }}>
        Annulla
      </button>
      <h2 className="text-[17px] font-semibold">{title}</h2>
      <button
        type="button"
        onClick={onConfirm}
        disabled={!canConfirm}
        className="form-confirm justify-self-end px-1 py-2 text-[17px] font-semibold disabled:opacity-35"
        style={{ color }}
      >
        {confirmLabel}
      </button>
    </div>
  );
}

export function AmountInput({ value, onChange, color }: { value: string; onChange: (v: string) => void; color: string }) {
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (!isTouch()) ref.current?.focus();
  }, []);
  return (
    <>
      <label htmlFor="importo" className="sr-only">Importo in euro</label>
      <div className="mt-3 flex items-baseline justify-center gap-1.5" style={{ color }}>
        <input
          ref={ref}
          id="importo"
          type="text"
          inputMode="decimal"
          enterKeyHint="done"
          autoComplete="off"
          placeholder="0,00"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className="font-display min-w-0 max-w-full bg-transparent text-right text-[44px] font-semibold leading-tight outline-none placeholder:opacity-35"
          style={{ color, width: `${Math.max(4, value.length) + 0.4}ch` }}
        />
        <span className="font-display text-[32px] font-semibold">€</span>
      </div>
    </>
  );
}

export function SelectRow({ label, shown, value, onChange, children }: { label: string; shown: string; value: string; onChange: (v: string) => void; children: ReactNode }) {
  return (
    <label className={`${row} relative`}>
      <span className="flex-1 text-[15px]">{label}</span>
      <span className="max-w-[55%] truncate text-[15px] text-[var(--dim)]">{shown}</span>
      <ChevronRight size={16} aria-hidden className="shrink-0 text-[var(--dim)]" />
      <select aria-label={label} value={value} onChange={(e) => onChange(e.target.value)} className="absolute inset-0 h-full w-full cursor-pointer text-base opacity-0">
        {children}
      </select>
    </label>
  );
}

export function DateRow({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  return (
    <label className={`${row} relative`}>
      <span className="flex-1 text-[15px]">{label}</span>
      <span className="text-[15px] text-[var(--dim)]">{dateLabel(value)}</span>
      <ChevronRight size={16} aria-hidden className="shrink-0 text-[var(--dim)]" />
      <input type="date" aria-label={label} value={value} onChange={(e) => e.target.value && onChange(e.target.value)} className="absolute inset-0 h-full w-full cursor-pointer text-base opacity-0" />
    </label>
  );
}

export function TextRow({ label, value, onChange, placeholder, maxLength = 60 }: { label: string; value: string; onChange: (v: string) => void; placeholder: string; maxLength?: number }) {
  return (
    <label className={row}>
      <span className="text-[15px]">{label}</span>
      <input
        type="text"
        maxLength={maxLength}
        placeholder={placeholder}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="min-w-0 flex-1 bg-transparent text-right text-base outline-none placeholder:text-[var(--hint)]"
      />
    </label>
  );
}

export function CategoryRows({
  categories,
  category,
  onCategory,
  newCat,
  onNewCat,
}: {
  categories: string[];
  category: string;
  onCategory: (v: string) => void;
  newCat: string;
  onNewCat: (v: string) => void;
}) {
  const adding = category === NEW_CATEGORY;
  return (
    <>
      <SelectRow label="Categoria" shown={adding ? "Nuova categoria" : category} value={category} onChange={onCategory}>
        {categories.map((c) => <option key={c} value={c}>{c}</option>)}
        <option value={NEW_CATEGORY}>Nuova categoria…</option>
      </SelectRow>
      {adding && (
        <div className={row}>
          <input
            autoFocus
            aria-label="Nome della nuova categoria"
            placeholder="Nome della nuova categoria"
            maxLength={40}
            value={newCat}
            onChange={(e) => onNewCat(e.target.value)}
            className="min-w-0 flex-1 bg-transparent text-base outline-none placeholder:text-[var(--hint)]"
          />
        </div>
      )}
    </>
  );
}

export function withUsed(base: string[], used: string[], extra?: string): string[] {
  const list = [...base];
  for (const c of used) if (!list.includes(c)) list.push(c);
  if (extra && !list.includes(extra)) list.push(extra);
  return list.sort((x, y) => x.localeCompare(y, "it", { sensitivity: "base" }));
}
