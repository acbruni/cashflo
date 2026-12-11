import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { ChevronRight } from "lucide-react";
import { accountIdOf, accountOf, todayLocal, type Account, type BankAccount, type MoneyKind, type Tx } from "./ledger";
import { centsToInput, isTouch, parseAmountToCents, Segmented, Sheet } from "./ui";

export const DEFAULT_CATEGORIES: Record<MoneyKind, string[]> = {
  entrata: ["Stipendio", "Rimborsi"],
  spesa: ["Spesa", "Casa", "Trasporti", "Salute", "Svago", "Abbigliamento"],
};

const NEW_CATEGORY = "__nuova__";

export type TxDraft = {
  kind: MoneyKind;
  account: Account;
  accountId?: string;
  amountCents: number;
  category: string;
  date: string;
  note: string;
  recurring: boolean;
};

export function shiftDay(iso: string, delta: number): string {
  const d = new Date(`${iso}T00:00:00`);
  d.setDate(d.getDate() + delta);
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

export function dateLabel(iso: string): string {
  const today = todayLocal();
  const pretty = new Intl.DateTimeFormat("it-IT", { day: "numeric", month: "short" }).format(new Date(`${iso}T00:00:00`));
  if (iso === today) return `Oggi, ${pretty}`;
  if (iso === shiftDay(today, -1)) return `Ieri, ${pretty}`;
  return new Intl.DateTimeFormat("it-IT", { weekday: "short", day: "numeric", month: "short", year: "numeric" }).format(new Date(`${iso}T00:00:00`));
}

export function TxForm({
  editing,
  initialKind = "spesa",
  initialAccount = "conto",
  initialAccountId,
  accounts = [],
  usedCategories,
  onSave,
  onClose,
}: {
  editing: Tx | null;
  initialKind?: MoneyKind;
  initialAccount?: Account;
  initialAccountId?: string;
  accounts?: BankAccount[];
  usedCategories: Record<MoneyKind, string[]>;
  onSave: (draft: TxDraft) => void;
  onClose: () => void;
}) {
  const startKind: MoneyKind = editing && editing.kind !== "trasferimento" ? editing.kind : initialKind;
  const [kind, setKind] = useState<MoneyKind>(startKind);
  const [account, setAccount] = useState<Account>(editing ? accountOf(editing) : initialAccount);
  const [accountId, setAccountId] = useState<string>(
    editing ? accountIdOf(editing) : (initialAccountId ?? accounts[0]?.id ?? "conto-1"),
  );
  const [amount, setAmount] = useState(editing ? centsToInput(editing.amountCents) : "");
  const [category, setCategory] = useState(editing?.category ?? DEFAULT_CATEGORIES[startKind][0]!);
  const [newCat, setNewCat] = useState("");
  const [date, setDate] = useState(editing?.date ?? todayLocal());
  const [note, setNote] = useState(editing?.note ?? "");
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

  const changeKind = (k: MoneyKind) => {
    setKind(k);
    setCategory(DEFAULT_CATEGORIES[k][0]!);
  };

  const income = kind === "entrata";
  const accent = income ? "var(--accent)" : "var(--expense)";
  const cents = parseAmountToCents(amount);
  const addingCat = category === NEW_CATEGORY;
  const canSave = cents !== null && (!addingCat || newCat.trim().length > 0);

  const submit = (e?: FormEvent) => {
    e?.preventDefault();
    if (cents === null) return setError("Inserisci un importo valido, per esempio 12,50.");
    const cat = (addingCat ? newCat : category).trim().slice(0, 40);
    if (!cat) return setError("Scrivi il nome della nuova categoria.");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return setError("Scegli una data.");
    onSave({
      kind,
      account,
      accountId: account === "conto" ? accountId : undefined,
      amountCents: cents,
      category: cat,
      date,
      note: note.trim().slice(0, 200),
      recurring: false,
    });
  };

  const formTitle = editing ? "Modifica movimento" : "Nuovo movimento";
  const header = (
    <div className="form-header grid shrink-0 grid-cols-[1fr_auto_1fr] items-center gap-2 px-4 pb-1 pt-2 sm:pt-4">
      <button type="button" onClick={onClose} className="form-cancel justify-self-start px-1 py-2 text-[17px]" style={{ color: accent }}>
        Annulla
      </button>
      <h2 className="text-[17px] font-semibold">{formTitle}</h2>
      <button
        type="button"
        onClick={() => submit()}
        disabled={!canSave}
        className="form-confirm justify-self-end px-1 py-2 text-[17px] font-semibold disabled:opacity-35"
        style={{ color: accent }}
      >
        {editing ? "Salva" : "Aggiungi"}
      </button>
    </div>
  );

  const row = "flex min-h-[46px] items-center gap-3 px-4 [&>span]:text-[15px]";

  return (
    <Sheet title={formTitle} onClose={onClose} header={header} center>
      <form onSubmit={submit} className="pt-2">
        <Segmented
          label="Tipo di movimento"
          value={kind}
          onChange={changeKind}
          options={[
            { value: "spesa", label: "Uscita", activeBg: "var(--expense)", activeFg: "var(--on-expense)" },
            { value: "entrata", label: "Entrata", activeBg: "var(--accent)", activeFg: "var(--on-accent)" },
          ]}
        />

        <label htmlFor="importo" className="sr-only">Importo in euro</label>
        <div className="mt-3 flex items-baseline justify-center gap-1.5" style={{ color: accent }}>
          <input
            ref={amountRef}
            id="importo"
            type="text"
            inputMode="decimal"
            enterKeyHint="done"
            autoComplete="off"
            placeholder="0,00"
            value={amount}
            onChange={(e) => { setAmount(e.target.value); setError(""); }}
            className="font-display min-w-0 max-w-full bg-transparent text-right text-[44px] font-semibold leading-tight outline-none placeholder:opacity-35"
            style={{ color: accent, width: `${Math.max(4, amount.length) + 0.4}ch` }}
          />
          <span className="font-display text-[32px] font-semibold">€</span>
        </div>

        <div className="form-group mt-3 divide-y divide-[var(--border)] overflow-hidden rounded-2xl bg-[var(--surface)]">
<label className={`${row} relative`}>
            <span className="flex-1 text-[15px]">Categoria</span>
            <span className="truncate text-[15px] text-[var(--dim)]">{addingCat ? "Nuova categoria" : category}</span>
            <ChevronRight size={16} aria-hidden className="shrink-0 text-[var(--dim)]" />
            <select
              aria-label="Categoria"
              value={category}
              onChange={(e) => { setCategory(e.target.value); setError(""); }}
              className="absolute inset-0 h-full w-full cursor-pointer text-base opacity-0"
            >
              {categories.map((c) => <option key={c} value={c}>{c}</option>)}
              <option value={NEW_CATEGORY}>Nuova categoria…</option>
            </select>
          </label>
          {addingCat && (
            <div className={row}>
              <input
                autoFocus
                aria-label="Nome della nuova categoria"
                placeholder="Nome della nuova categoria"
                maxLength={40}
                value={newCat}
                onChange={(e) => setNewCat(e.target.value)}
                className="min-w-0 flex-1 bg-transparent text-base outline-none"
              />
            </div>
          )}
          <label className={`${row} relative`}>
            <span className="flex-1 text-[15px]">{income ? "Ricevuto su" : "Pagato con"}</span>
            <span className="max-w-[55%] truncate text-[15px] text-[var(--dim)]">
              {account === "contanti" ? "Contanti" : accounts.length > 1 ? (accounts.find((a) => a.id === accountId)?.name ?? "Conto") : "Conto"}
            </span>
            <ChevronRight size={16} aria-hidden className="shrink-0 text-[var(--dim)]" />
            <select
              aria-label={income ? "Ricevuto su" : "Pagato con"}
              value={account === "contanti" ? "contanti" : accountId}
              onChange={(e) => {
                if (e.target.value === "contanti") setAccount("contanti");
                else {
                  setAccount("conto");
                  setAccountId(e.target.value);
                }
              }}
              className="absolute inset-0 h-full w-full cursor-pointer text-base opacity-0"
            >
              {accounts.length > 1 ? (
                accounts.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))
              ) : (
                <option value={accounts[0]?.id ?? "conto-1"}>Conto</option>
              )}
              <option value="contanti">Contanti</option>
            </select>
          </label>
          <label className={`${row} relative`}>
            <span className="flex-1 text-[15px]">Data</span>
            <span className="text-[15px] text-[var(--dim)]">{dateLabel(date)}</span>
            <ChevronRight size={16} aria-hidden className="shrink-0 text-[var(--dim)]" />
            <input
              type="date"
              aria-label="Data"
              value={date}
              onChange={(e) => e.target.value && setDate(e.target.value)}
              className="absolute inset-0 h-full w-full cursor-pointer text-base opacity-0"
            />
          </label>
          <label className={row}>
            <span className="text-[15px]">Nota</span>
            <input
              type="text"
              maxLength={200}
              placeholder="Facoltativa"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              className="min-w-0 flex-1 bg-transparent text-right text-base outline-none placeholder:text-[var(--hint)]"
            />
          </label>
        </div>
        {error && <p role="alert" className="mt-2 px-1 text-sm text-[var(--expense)]">{error}</p>}
        <button type="submit" className="sr-only">Aggiungi</button>
      </form>
    </Sheet>
  );
}
