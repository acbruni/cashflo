import { useMemo, useState, type FormEvent } from "react";
import { Trash2 } from "lucide-react";
import { nextDateOf } from "./finance";
import { AmountInput, CategoryRows, DateRow, DEFAULT_CATEGORIES, FormHeader, NEW_CATEGORY, row, SelectRow, TextRow, withUsed } from "./formParts";
import { todayLocal, type Frequency, type Rule, type Tx } from "./ledger";
import { centsToInput, parseAmountToCents, Segmented, Sheet } from "./ui";

export type RuleDraft = {
  name: string;
  amountCents: number;
  category: string;
  every: Frequency;
  date: string;
  scope: EditScope;
};

export type EditScope = "futuro" | "tutto";

const SCOPES: { value: EditScope; title: string; text: string }[] = [
  { value: "futuro", title: "È cambiato", text: "Da ora in poi. Lo storico resta com'è." },
  { value: "tutto", title: "Correggi errore", text: "Vale anche per lo storico già registrato." },
];

export function RuleForm({
  editing,
  accountName,
  usedCategories,
  onSave,
  onDelete,
  onClose,
}: {
  editing: Rule | null;
  accountName?: string;
  usedCategories: string[];
  onSave: (d: RuleDraft) => void;
  onDelete: (() => void) | null;
  onClose: () => void;
}) {
  const [name, setName] = useState(editing?.note ?? "");
  const [amount, setAmount] = useState(editing ? centsToInput(editing.amountCents) : "");
  const [category, setCategory] = useState(editing?.category ?? "Abbonamenti");
  const [newCat, setNewCat] = useState("");
  const [every, setEvery] = useState<Frequency>(editing?.every ?? "mese");
  const [date, setDate] = useState(() => (editing ? (nextDateOf(editing) ?? todayLocal()) : todayLocal()));
  const [scope, setScope] = useState<EditScope>("futuro");
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [error, setError] = useState("");

  const categories = useMemo(
    () => withUsed(["Abbonamenti", ...DEFAULT_CATEGORIES.spesa], usedCategories, editing?.category),
    [usedCategories, editing],
  );

  const color = "var(--expense)";
  const cents = parseAmountToCents(amount);
  const addingCat = category === NEW_CATEGORY;
  const canSave = cents !== null && name.trim().length > 0 && (!addingCat || newCat.trim().length > 0);

  const submit = (e?: FormEvent) => {
    e?.preventDefault();
    if (!name.trim() || cents === null) return;
    const cat = (addingCat ? newCat : category).trim().slice(0, 40);
    if (!cat) return setError("Scrivi il nome della nuova categoria.");
    onSave({ name: name.trim().slice(0, 60), amountCents: cents, category: cat, every, date, scope });
  };

  const title = "Abbonamento";
  return (
    <Sheet
      title={title}
      onClose={onClose}
      center
      header={<FormHeader title={title} onCancel={onClose} onConfirm={() => submit()} confirmLabel={editing ? "Salva" : "Aggiungi"} canConfirm={canSave} color={color} />}
    >
      <form onSubmit={submit} className="pt-2">
        <AmountInput value={amount} onChange={(v) => { setAmount(v); setError(""); }} color={color} />
        <div className="form-group mt-3 divide-y divide-[var(--border)] overflow-hidden rounded-2xl bg-[var(--surface)]">
          <TextRow label="Nome" value={name} onChange={(v) => { setName(v); setError(""); }} placeholder="Netflix, palestra…" />
          {accountName && (
            <div className={row}>
              <span className="flex-1 text-[15px]">Conto</span>
              <span className="max-w-[55%] truncate text-[15px] text-[var(--dim)]">{accountName}</span>
            </div>
          )}
          <CategoryRows categories={categories} category={category} onCategory={(v) => { setCategory(v); setError(""); }} newCat={newCat} onNewCat={setNewCat} />
          <SelectRow label="Frequenza" shown={every === "mese" ? "Ogni mese" : "Ogni anno"} value={every} onChange={(v) => setEvery(v as Frequency)}>
            <option value="mese">Ogni mese</option>
            <option value="anno">Ogni anno</option>
          </SelectRow>
          <DateRow label={editing ? "Prossimo" : "Primo addebito"} value={date} onChange={setDate} />
        </div>
        {error && <p role="alert" className="mt-2 px-1 text-sm text-[var(--expense)]">{error}</p>}
        {editing && (
          <div role="radiogroup" aria-label="Come applicare la modifica" className="mt-4 grid grid-cols-2 gap-2">
            {SCOPES.map((o) => {
              const on = scope === o.value;
              return (
                <button
                  key={o.value}
                  type="button"
                  role="radio"
                  aria-checked={on}
                  onClick={() => setScope(o.value)}
                  className="scope-choice rounded-2xl px-3 py-2.5 text-left"
                  style={on ? { background: "var(--accent-soft)", boxShadow: "inset 0 0 0 1.5px var(--accent)" } : { background: "var(--surface)", boxShadow: "inset 0 0 0 1px var(--border)" }}
                >
                  <span className="block text-[15px] font-semibold" style={on ? { color: "var(--accent)" } : undefined}>{o.title}</span>
                  <span className="mt-0.5 block text-[12.5px] leading-snug text-[var(--dim)]">{o.text}</span>
                </button>
              );
            })}
          </div>
        )}
        {onDelete && !confirmDelete && (
          <button type="button" onClick={() => setConfirmDelete(true)} className="form-group mt-4 flex min-h-[46px] w-full items-center justify-center gap-2 rounded-2xl bg-[var(--surface)] text-[15px] text-[var(--expense)]">
            <Trash2 size={16} aria-hidden /> Elimina abbonamento
          </button>
        )}
        {onDelete && confirmDelete && (
          <div className="mt-4 text-center">
            <p className="text-sm">Verranno eliminati anche tutti i movimenti registrati da questo abbonamento.</p>
            <div className="mt-2 flex justify-center gap-2">
              <button type="button" className="btn" onClick={() => setConfirmDelete(false)}>Annulla</button>
              <button type="button" className="btn btn-danger" onClick={onDelete}>Elimina</button>
            </div>
          </div>
        )}
        <button type="submit" className="sr-only">Salva</button>
      </form>
    </Sheet>
  );
}

export type TransferDraft = { direction: "prelievo" | "versamento"; amountCents: number; date: string; note: string };

export function TransferForm({ editing, onSave, onClose }: { editing: Tx; onSave: (d: TransferDraft) => void; onClose: () => void }) {
  const [direction, setDirection] = useState<TransferDraft["direction"]>(editing.account === "contanti" ? "prelievo" : "versamento");
  const [amount, setAmount] = useState(centsToInput(editing.amountCents));
  const [date, setDate] = useState(editing.date);
  const [note, setNote] = useState(editing.note);
  const cents = parseAmountToCents(amount);
  const color = "var(--accent)";
  const submit = (e?: FormEvent) => {
    e?.preventDefault();
    if (cents === null) return;
    onSave({ direction, amountCents: cents, date, note: note.trim().slice(0, 200) });
  };
  const title = "Modifica";
  return (
    <Sheet
      title={title}
      onClose={onClose}
      center
      header={<FormHeader title={title} onCancel={onClose} onConfirm={() => submit()} confirmLabel="Salva" canConfirm={cents !== null} color={color} />}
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
        <AmountInput value={amount} onChange={setAmount} color={color} />
        <p className="text-center text-sm text-[var(--dim)]">
          {direction === "prelievo" ? "Dal conto ai contanti" : "Dai contanti al conto"}
        </p>
        <div className="form-group mt-3 divide-y divide-[var(--border)] overflow-hidden rounded-2xl bg-[var(--surface)]">
          <DateRow label="Data" value={date} onChange={setDate} />
          <TextRow label="Nota" value={note} onChange={setNote} placeholder="Facoltativa" maxLength={200} />
        </div>
        <button type="submit" className="sr-only">Salva</button>
      </form>
    </Sheet>
  );
}
