import { useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from "react";
import { ChevronRight, Trash2 } from "lucide-react";
import { ALL_EXPENSES, todayLocal, type Budget, type Frequency, type MoneyKind, type Rule, type Tx } from "./ledger";
import { nextDateOf } from "./finance";
import { DEFAULT_CATEGORIES, dateLabel } from "./TxForm";
import { centsToInput, isTouch, parseAmountToCents, Segmented, Sheet } from "./ui";

const NEW_CATEGORY = "__nuova__";
const row = "flex min-h-[46px] items-center gap-3 px-4 [&>span]:text-[15px]";

function FormHeader({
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

function AmountInput({ value, onChange, color, label }: { value: string; onChange: (v: string) => void; color: string; label: string }) {
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (!isTouch()) ref.current?.focus();
  }, []);
  return (
    <>
      <label htmlFor="importo" className="sr-only">{label}</label>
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

function SelectRow({ label, shown, value, onChange, children }: { label: string; shown: string; value: string; onChange: (v: string) => void; children: ReactNode }) {
  return (
    <label className={`${row} relative`}>
      <span className="flex-1 text-[15px]">{label}</span>
      <span className="truncate text-[15px] text-[var(--dim)]">{shown}</span>
      <ChevronRight size={16} aria-hidden className="shrink-0 text-[var(--dim)]" />
      <select aria-label={label} value={value} onChange={(e) => onChange(e.target.value)} className="absolute inset-0 h-full w-full cursor-pointer text-base opacity-0">
        {children}
      </select>
    </label>
  );
}

function DateRow({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  return (
    <label className={`${row} relative`}>
      <span className="flex-1 text-[15px]">{label}</span>
      <span className="text-[15px] text-[var(--dim)]">{dateLabel(value)}</span>
      <ChevronRight size={16} aria-hidden className="shrink-0 text-[var(--dim)]" />
      <input type="date" aria-label={label} value={value} onChange={(e) => e.target.value && onChange(e.target.value)} className="absolute inset-0 h-full w-full cursor-pointer text-base opacity-0" />
    </label>
  );
}

function TextRow({ label, value, onChange, placeholder, autoFocus = false }: { label: string; value: string; onChange: (v: string) => void; placeholder: string; autoFocus?: boolean }) {
  return (
    <label className={row}>
      <span className="text-[15px]">{label}</span>
      <input
        type="text"
        maxLength={60}
        autoFocus={autoFocus}
        placeholder={placeholder}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="min-w-0 flex-1 bg-transparent text-right text-base outline-none placeholder:text-[var(--dim)]"
      />
    </label>
  );
}

export type RuleDraft = {
  name: string;
  kind: MoneyKind;
  amountCents: number;
  category: string;
  every: Frequency;
  date: string;
};

export function RuleForm({
  editing,
  usedCategories,
  onSave,
  onDelete,
  onClose,
}: {
  editing: Rule | null;
  usedCategories: Record<MoneyKind, string[]>;
  onSave: (d: RuleDraft) => void;
  onDelete: (() => void) | null;
  onClose: () => void;
}) {
  const [kind, setKind] = useState<MoneyKind>(editing?.kind ?? "spesa");
  const [name, setName] = useState(editing?.note ?? "");
  const [amount, setAmount] = useState(editing ? centsToInput(editing.amountCents) : "");
  const [category, setCategory] = useState(editing?.category ?? "Abbonamenti");
  const [newCat, setNewCat] = useState("");
  const [every, setEvery] = useState<Frequency>(editing?.every ?? "mese");
  const [date, setDate] = useState(() => (editing ? (nextDateOf(editing) ?? todayLocal()) : todayLocal()));
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [error, setError] = useState("");

  const categories = useMemo(() => {
    const base = kind === "spesa" ? ["Abbonamenti", ...DEFAULT_CATEGORIES.spesa] : [...DEFAULT_CATEGORIES.entrata];
    for (const c of usedCategories[kind]) if (!base.includes(c)) base.push(c);
    if (editing && editing.kind === kind && !base.includes(editing.category)) base.push(editing.category);
    return base;
  }, [kind, usedCategories, editing]);

  const color = kind === "entrata" ? "var(--accent)" : "var(--expense)";
  const cents = parseAmountToCents(amount);
  const addingCat = category === NEW_CATEGORY;
  const canSave = cents !== null && name.trim().length > 0 && (!addingCat || newCat.trim().length > 0);

  const submit = (e?: FormEvent) => {
    e?.preventDefault();
    if (!name.trim()) return setError("Dai un nome, per esempio Netflix o Affitto.");
    if (cents === null) return setError("Inserisci un importo valido, per esempio 9,99.");
    const cat = (addingCat ? newCat : category).trim().slice(0, 40);
    if (!cat) return setError("Scrivi il nome della nuova categoria.");
    onSave({ name: name.trim().slice(0, 60), kind, amountCents: cents, category: cat, every, date });
  };

  const title = editing ? "Modifica ricorrente" : "Nuova ricorrente";
  return (
    <Sheet
      title={title}
      onClose={onClose}
      center
      header={<FormHeader title={title} onCancel={onClose} onConfirm={() => submit()} confirmLabel={editing ? "Salva" : "Aggiungi"} canConfirm={canSave} color={color} />}
    >
      <form onSubmit={submit} className="pt-2">
        <Segmented
          label="Tipo"
          value={kind}
          onChange={(k) => { setKind(k); setCategory(k === "spesa" ? "Abbonamenti" : DEFAULT_CATEGORIES.entrata[0]!); }}
          options={[
            { value: "spesa", label: "Addebito", activeBg: "var(--expense)", activeFg: "var(--on-expense)" },
            { value: "entrata", label: "Accredito", activeBg: "var(--accent)", activeFg: "var(--on-accent)" },
          ]}
        />
        <AmountInput value={amount} onChange={(v) => { setAmount(v); setError(""); }} color={color} label="Importo in euro" />
        <div className="form-group mt-3 divide-y divide-[var(--border)] overflow-hidden rounded-2xl bg-[var(--surface)]">
          <TextRow label="Nome" value={name} onChange={(v) => { setName(v); setError(""); }} placeholder={kind === "spesa" ? "Netflix, affitto, palestra…" : "Stipendio, affitto ricevuto…"} />
          <SelectRow label="Categoria" shown={addingCat ? "Nuova categoria" : category} value={category} onChange={(v) => { setCategory(v); setError(""); }}>
            {categories.map((c) => <option key={c} value={c}>{c}</option>)}
            <option value={NEW_CATEGORY}>Nuova categoria…</option>
          </SelectRow>
          {addingCat && (
            <div className={row}>
              <input autoFocus aria-label="Nome della nuova categoria" placeholder="Nome della nuova categoria" maxLength={40} value={newCat} onChange={(e) => setNewCat(e.target.value)} className="min-w-0 flex-1 bg-transparent text-base outline-none" />
            </div>
          )}
          <SelectRow label="Frequenza" shown={every === "mese" ? "Ogni mese" : "Ogni anno"} value={every} onChange={(v) => setEvery(v as Frequency)}>
            <option value="mese">Ogni mese</option>
            <option value="anno">Ogni anno</option>
          </SelectRow>
          <DateRow label={editing ? "Prossimo addebito" : "Primo addebito"} value={date} onChange={setDate} />
        </div>
        <p className="mt-1.5 px-1 text-xs text-[var(--dim)]">
          Viene registrato in automatico sul conto {every === "mese" ? "ogni mese" : "ogni anno"} in questa data{editing ? "; i movimenti già registrati restano invariati" : ""}.
        </p>
        {error && <p role="alert" className="mt-2 px-1 text-sm text-[var(--expense)]">{error}</p>}
        {onDelete && !confirmDelete && (
          <button type="button" onClick={() => setConfirmDelete(true)} className="form-group mt-4 flex min-h-[46px] w-full items-center justify-center gap-2 rounded-2xl bg-[var(--surface)] text-[15px] text-[var(--expense)]">
            <Trash2 size={16} aria-hidden /> Interrompi
          </button>
        )}
        {onDelete && confirmDelete && (
          <div className="mt-4 rounded-2xl bg-[var(--surface)] p-3 text-center text-sm">
            <p>Non verrà più registrata. I movimenti passati restano nello storico.</p>
            <div className="mt-2 flex justify-center gap-2">
              <button type="button" className="btn !bg-[var(--expense)] !text-white" onClick={onDelete}>Interrompi</button>
              <button type="button" className="btn" onClick={() => setConfirmDelete(false)}>Annulla</button>
            </div>
          </div>
        )}
        <button type="submit" className="sr-only">Salva</button>
      </form>
    </Sheet>
  );
}

export type TransferDraft = { direction: "prelievo" | "versamento"; amountCents: number; date: string; note: string };

export function TransferForm({
  editing,
  initialDirection = "prelievo",
  onSave,
  onClose,
}: {
  editing: Tx | null;
  initialDirection?: TransferDraft["direction"];
  onSave: (d: TransferDraft) => void;
  onClose: () => void;
}) {
  const [direction, setDirection] = useState<TransferDraft["direction"]>(
    editing ? (editing.account === "conto" ? "versamento" : "prelievo") : initialDirection,
  );
  const [amount, setAmount] = useState(editing ? centsToInput(editing.amountCents) : "");
  const [date, setDate] = useState(editing?.date ?? todayLocal());
  const [note, setNote] = useState(editing?.note ?? "");
  const [error, setError] = useState("");
  const cents = parseAmountToCents(amount);
  const color = "var(--accent)";
  const submit = (e?: FormEvent) => {
    e?.preventDefault();
    if (cents === null) return setError("Inserisci un importo valido, per esempio 50.");
    onSave({ direction, amountCents: cents, date, note: note.trim().slice(0, 200) });
  };
  const title = editing ? "Modifica" : direction === "prelievo" ? "Prelievo" : "Versamento";
  return (
    <Sheet
      title={title}
      onClose={onClose}
      center
      header={<FormHeader title={title} onCancel={onClose} onConfirm={() => submit()} confirmLabel={editing ? "Salva" : "Registra"} canConfirm={cents !== null} color={color} />}
    >
      <form onSubmit={submit} className="pt-2">
        <Segmented
          label="Direzione"
          value={direction}
          onChange={setDirection}
          options={[
            { value: "prelievo", label: "Prelievo", activeBg: "var(--accent)", activeFg: "var(--on-accent)" },
            { value: "versamento", label: "Versamento", activeBg: "var(--accent)", activeFg: "var(--on-accent)" },
          ]}
        />
        <AmountInput value={amount} onChange={(v) => { setAmount(v); setError(""); }} color={color} label="Importo in euro" />
        <p className="text-center text-sm text-[var(--dim)]">
          {direction === "prelievo" ? "Dal conto ai contanti" : "Dai contanti al conto"}
        </p>
        <div className="form-group mt-3 divide-y divide-[var(--border)] overflow-hidden rounded-2xl bg-[var(--surface)]">
          <DateRow label="Data" value={date} onChange={setDate} />
          <TextRow label="Nota" value={note} onChange={setNote} placeholder="Facoltativa" />
        </div>
        {error && <p role="alert" className="mt-2 px-1 text-sm text-[var(--expense)]">{error}</p>}
        <button type="submit" className="sr-only">Registra</button>
      </form>
    </Sheet>
  );
}

export type BudgetDraft = { category: string; amountCents: number; every: "mese" | "una"; from: string; to: string | null };

const monthEndOf = (iso: string) => {
  const [y = 1970, m = 1] = iso.split("-").map(Number);
  return `${iso.slice(0, 7)}-${String(new Date(y, m, 0).getDate()).padStart(2, "0")}`;
};

export function BudgetForm({
  editing,
  monthlyTaken,
  categories,
  onSave,
  onDelete,
  onClose,
}: {
  editing: Budget | null;
  monthlyTaken: string[];
  categories: string[];
  onSave: (d: BudgetDraft) => void;
  onDelete: (() => void) | null;
  onClose: () => void;
}) {
  const today = todayLocal();
  const [every, setEvery] = useState<"mese" | "una">(editing ? (editing.every ?? "mese") : "una");
  const options = useMemo(() => {
    const list = [...categories];
    if (editing && !list.includes(editing.category) && editing.category !== ALL_EXPENSES) list.push(editing.category);
    return list;
  }, [categories, editing]);
  const [category, setCategory] = useState(editing?.category ?? NEW_CATEGORY);
  const [newCat, setNewCat] = useState("");
  const [amount, setAmount] = useState(editing ? centsToInput(editing.amountCents) : "");
  const [from, setFrom] = useState(editing?.from ?? today);
  const [hasEnd, setHasEnd] = useState(editing ? editing.to != null : true);
  const [to, setTo] = useState(editing?.to ?? monthEndOf(today));
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [error, setError] = useState("");
  const cents = parseAmountToCents(amount);
  const addingCat = category === NEW_CATEGORY;
  const label = (c: string) => (c === ALL_EXPENSES ? "Tutte le uscite" : c);
  const canSave = cents !== null && (!addingCat || newCat.trim().length > 0);
  const name = addingCat ? newCat.trim() || "…" : label(category);

  const submit = (e?: FormEvent) => {
    e?.preventDefault();
    if (cents === null) return setError("Inserisci una cifra valida, per esempio 50.");
    const cat = addingCat ? newCat.trim().slice(0, 40) : category;
    if (!cat) return setError("Scrivi per cosa è il budget, per esempio Regali.");
    if (every === "mese" && cat !== (editing?.every !== "una" ? editing?.category : undefined) && monthlyTaken.includes(cat)) {
      return setError("Esiste già un budget mensile per questa categoria.");
    }
    if (every === "una" && hasEnd && to < from) return setError("La scadenza deve venire dopo l'inizio.");
    onSave({ category: cat, amountCents: cents, every, from: every === "una" ? from : today, to: every === "una" && hasEnd ? to : null });
  };

  const title = editing ? "Modifica budget" : "Nuovo budget";
  return (
    <Sheet
      title={title}
      onClose={onClose}
      center
      header={<FormHeader title={title} onCancel={onClose} onConfirm={() => submit()} confirmLabel={editing ? "Salva" : "Crea"} canConfirm={canSave} color="var(--accent)" />}
    >
      <form onSubmit={submit} className="pt-2">
        <Segmented
          label="Durata"
          value={every}
          onChange={setEvery}
          options={[
            { value: "una", label: "Una tantum" },
            { value: "mese", label: "Ogni mese" },
          ]}
        />
        <AmountInput value={amount} onChange={(v) => { setAmount(v); setError(""); }} color="var(--text)" label="Cifra a disposizione in euro" />
        <p className="text-center text-sm text-[var(--dim)]">{every === "mese" ? "a disposizione ogni mese" : "a disposizione in tutto"}</p>
        <div className="form-group mt-3 divide-y divide-[var(--border)] overflow-hidden rounded-2xl bg-[var(--surface)]">
          <SelectRow label="Per" shown={addingCat ? "Nuova categoria" : label(category)} value={category} onChange={(v) => { setCategory(v); setError(""); }}>
            <option value={NEW_CATEGORY}>Nuova categoria…</option>
            {options.map((c) => <option key={c} value={c}>{c}</option>)}
            <option value={ALL_EXPENSES}>Tutte le uscite</option>
          </SelectRow>
          {addingCat && (
            <div className={row}>
              <input autoFocus aria-label="Nome della categoria" placeholder="Regali, vacanza, cene fuori…" maxLength={40} value={newCat} onChange={(e) => { setNewCat(e.target.value); setError(""); }} className="min-w-0 flex-1 bg-transparent text-base outline-none" />
            </div>
          )}
          {every === "una" && (
            <>
              <DateRow label="Dal" value={from} onChange={setFrom} />
              <label className={`${row} cursor-pointer`}>
                <span className="flex-1 text-[15px]">Con una scadenza</span>
                <input type="checkbox" role="switch" checked={hasEnd} onChange={(e) => setHasEnd(e.target.checked)} className="switch" />
              </label>
              {hasEnd && <DateRow label="Fino al" value={to} onChange={setTo} />}
            </>
          )}
        </div>
        <p className="mt-1.5 px-1 text-xs text-[var(--dim)]">
          {category === ALL_EXPENSES
            ? "Conta tutte le uscite, dal conto e in contanti."
            : `Conta le uscite con categoria «${name}», dal conto e in contanti. Quando registri una spesa scegli questa categoria.`}
        </p>
        {error && <p role="alert" className="mt-2 px-1 text-sm text-[var(--expense)]">{error}</p>}
        {onDelete && !confirmDelete && (
          <button type="button" onClick={() => setConfirmDelete(true)} className="form-group mt-4 flex min-h-[46px] w-full items-center justify-center gap-2 rounded-2xl bg-[var(--surface)] text-[15px] text-[var(--expense)]">
            <Trash2 size={16} aria-hidden /> Elimina budget
          </button>
        )}
        {onDelete && confirmDelete && (
          <div className="mt-4 rounded-2xl bg-[var(--surface)] p-3 text-center text-sm">
            <p>Il budget sparisce, i movimenti restano.</p>
            <div className="mt-2 flex justify-center gap-2">
              <button type="button" className="btn !bg-[var(--expense)] !text-white" onClick={onDelete}>Elimina</button>
              <button type="button" className="btn" onClick={() => setConfirmDelete(false)}>Annulla</button>
            </div>
          </div>
        )}
        <button type="submit" className="sr-only">Salva</button>
      </form>
    </Sheet>
  );
}
