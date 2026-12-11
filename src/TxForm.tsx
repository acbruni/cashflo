import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { Pencil, Plus, Repeat } from "lucide-react";
import { todayLocal, type Kind, type Tx } from "./ledger";
import { centsToInput, isTouch, parseAmountToCents, Segmented, Sheet } from "./ui";

export const DEFAULT_CATEGORIES: Record<Kind, string[]> = {
  entrata: ["Stipendio", "Extra", "Rimborsi", "Altro"],
  spesa: ["Spesa alimentare", "Casa", "Trasporti", "Salute", "Svago", "Abbigliamento", "Altro"],
};

export type TxDraft = {
  kind: Kind;
  amountCents: number;
  category: string;
  date: string;
  note: string;
  recurring: boolean;
};

export function TxForm({
  editing,
  initialKind = "spesa",
  usedCategories,
  onSave,
  onClose,
}: {
  editing: Tx | null;
  initialKind?: Kind;
  usedCategories: Record<Kind, string[]>;
  onSave: (draft: TxDraft) => void;
  onClose: () => void;
}) {
  const [kind, setKind] = useState<Kind>(editing?.kind ?? initialKind);
  const [amount, setAmount] = useState(editing ? centsToInput(editing.amountCents) : "");
  const [category, setCategory] = useState(editing?.category ?? DEFAULT_CATEGORIES[editing?.kind ?? initialKind][0]!);
  const [newCat, setNewCat] = useState("");
  const [addingCat, setAddingCat] = useState(false);
  const [date, setDate] = useState(editing?.date ?? todayLocal());
  const [note, setNote] = useState(editing?.note ?? "");
  const [recurring, setRecurring] = useState(false);
  const [error, setError] = useState("");
  const amountRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!isTouch()) amountRef.current?.focus();
  }, []);

  const categories = useMemo(() => {
    const list = [...DEFAULT_CATEGORIES[kind]];
    for (const c of usedCategories[kind]) if (!list.includes(c)) list.push(c);
    if (editing && editing.kind === kind && !list.includes(editing.category)) list.push(editing.category);
    return list;
  }, [kind, usedCategories, editing]);

  const changeKind = (k: Kind) => {
    setKind(k);
    setCategory(DEFAULT_CATEGORIES[k][0]!);
    setAddingCat(false);
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const cents = parseAmountToCents(amount);
    if (cents === null) return setError("Inserisci un importo valido, per esempio 12,50.");
    const cat = (addingCat ? newCat : category).trim().slice(0, 40);
    if (!cat) return setError("Scrivi il nome della nuova categoria.");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return setError("Scegli una data.");
    onSave({ kind, amountCents: cents, category: cat, date, note: note.trim().slice(0, 200), recurring: !editing && recurring });
  };

  const accent = kind === "entrata" ? "var(--accent)" : "var(--expense)";

  return (
    <Sheet
      title={editing ? "Modifica la voce" : "Nuova voce"}
      icon={editing ? <Pencil size={18} aria-hidden /> : <Plus size={18} aria-hidden />}
      onClose={onClose}
    >
      <form onSubmit={submit} className="pt-1">
        <Segmented
          label="Tipo di voce"
          value={kind}
          onChange={changeKind}
          options={[
            { value: "spesa", label: "Spesa", activeBg: "var(--expense)", activeFg: "var(--on-expense)" },
            { value: "entrata", label: "Entrata", activeBg: "var(--accent)", activeFg: "var(--on-accent)" },
          ]}
        />

        <label htmlFor="importo" className="sr-only">Importo in euro</label>
        <div className="mt-4 flex items-baseline justify-center gap-1 rounded-2xl bg-[var(--bg)] px-4 py-3" style={{ color: accent }}>
          <span className="font-display shrink-0 whitespace-nowrap text-3xl font-semibold">{kind === "entrata" ? "+" : "−"}€</span>
          <input
            ref={amountRef}
            id="importo"
            type="text"
            inputMode="decimal"
            enterKeyHint="done"
            autoComplete="off"
            placeholder="0,00"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            className="font-display min-w-0 max-w-full bg-transparent text-left text-5xl font-semibold outline-none placeholder:text-[var(--border)]"
            style={{ color: accent, width: `${Math.max(4, amount.length) + 0.6}ch` }}
          />
        </div>

        <fieldset className="mt-5">
          <legend className="text-sm font-medium text-[var(--dim)]">Categoria</legend>
          <div className="mt-2 flex flex-wrap gap-2">
            {categories.map((c) => {
              const active = !addingCat && c === category;
              return (
                <button
                  key={c}
                  type="button"
                  aria-pressed={active}
                  onClick={() => { setCategory(c); setAddingCat(false); }}
                  className="chip"
                  style={active ? { background: accent, color: kind === "entrata" ? "var(--on-accent)" : "var(--on-expense)", borderColor: "transparent" } : undefined}
                >
                  {c}
                </button>
              );
            })}
            <button
              type="button"
              aria-pressed={addingCat}
              onClick={() => setAddingCat(true)}
              className="chip"
              style={addingCat ? { background: "var(--text)", color: "var(--bg)", borderColor: "transparent" } : { borderStyle: "dashed" }}
            >
              ＋ Nuova
            </button>
          </div>
          {addingCat && (
            <input
              autoFocus
              aria-label="Nome della nuova categoria"
              placeholder="Nome della categoria"
              maxLength={40}
              value={newCat}
              onChange={(e) => setNewCat(e.target.value)}
              className="field mt-2"
            />
          )}
        </fieldset>

        <div className="mt-4 grid grid-cols-1 gap-3 min-[420px]:grid-cols-2">
          <div className="min-w-0">
            <label htmlFor="data" className="text-sm font-medium text-[var(--dim)]">Data</label>
            <input id="data" type="date" value={date} onChange={(e) => setDate(e.target.value)} className="field mt-1" />
          </div>
          <div className="min-w-0">
            <label htmlFor="nota" className="text-sm font-medium text-[var(--dim)]">Nota (facoltativa)</label>
            <input
              id="nota"
              type="text"
              maxLength={200}
              placeholder="Es. spesa al supermercato"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              className="field mt-1"
            />
          </div>
        </div>

        {!editing && (
          <label className="mt-4 flex cursor-pointer items-center gap-3 rounded-2xl bg-[var(--bg)] p-3">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--surface-alt)]">
              <Repeat size={17} aria-hidden />
            </span>
            <span className="min-w-0 flex-1 text-sm">
              <span className="block font-medium">Ripeti ogni mese</span>
              <span className="block text-[var(--dim)]">Stesso giorno, a partire dalla data scelta.</span>
            </span>
            <input type="checkbox" role="switch" checked={recurring} onChange={(e) => setRecurring(e.target.checked)} className="switch" />
          </label>
        )}

        {error && <p role="alert" className="mt-3 text-sm text-[var(--expense)]">{error}</p>}

        <button
          type="submit"
          className="mt-5 w-full rounded-2xl px-4 py-3.5 text-base font-semibold shadow-sm"
          style={{ background: accent, color: kind === "entrata" ? "var(--on-accent)" : "var(--on-expense)" }}
        >
          {editing ? "Salva le modifiche" : kind === "entrata" ? "Aggiungi entrata" : "Aggiungi spesa"}
        </button>
      </form>
    </Sheet>
  );
}
