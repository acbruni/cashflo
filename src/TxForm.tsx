import { useMemo, useState, type FormEvent } from "react";
import { AmountInput, CategoryRows, DateRow, DEFAULT_CATEGORIES, FormHeader, NEW_CATEGORY, SelectRow, TextRow, withUsed } from "./formParts";
import { accountIdOf, accountOf, DEFAULT_ACCOUNT_ID, todayLocal, type Account, type BankAccount, type MoneyKind, type Tx } from "./ledger";
import { centsToInput, parseAmountToCents, Segmented, Sheet } from "./ui";

export type TxDraft = {
  kind: MoneyKind;
  account: Account;
  accountId?: string;
  amountCents: number;
  category: string;
  date: string;
  note: string;
};

export function TxForm({
  editing,
  initialKind,
  initialAccount,
  initialAccountId,
  accounts,
  usedCategories,
  onSave,
  onClose,
}: {
  editing: Tx | null;
  initialKind: MoneyKind;
  initialAccount: Account;
  initialAccountId?: string;
  accounts: BankAccount[];
  usedCategories: Record<MoneyKind, string[]>;
  onSave: (draft: TxDraft) => void;
  onClose: () => void;
}) {
  const startKind: MoneyKind = editing && editing.kind !== "trasferimento" ? editing.kind : initialKind;
  const [kind, setKind] = useState<MoneyKind>(startKind);
  const [account, setAccount] = useState<Account>(editing ? accountOf(editing) : initialAccount);
  const [accountId, setAccountId] = useState<string>(
    editing && accountOf(editing) === "conto" ? accountIdOf(editing) : (initialAccountId ?? accounts[0]?.id ?? DEFAULT_ACCOUNT_ID),
  );
  const [amount, setAmount] = useState(editing ? centsToInput(editing.amountCents) : "");
  const [category, setCategory] = useState(editing?.category ?? DEFAULT_CATEGORIES[startKind][0]!);
  const [newCat, setNewCat] = useState("");
  const [date, setDate] = useState(editing?.date ?? todayLocal());
  const [note, setNote] = useState(editing?.note ?? "");
  const [error, setError] = useState("");

  const categories = useMemo(
    () => withUsed(DEFAULT_CATEGORIES[kind], usedCategories[kind], editing?.kind === kind ? editing.category : undefined),
    [kind, usedCategories, editing],
  );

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
    onSave({
      kind,
      account,
      accountId: account === "conto" ? accountId : undefined,
      amountCents: cents,
      category: cat,
      date,
      note: note.trim().slice(0, 200),
    });
  };

  const title = editing ? "Modifica movimento" : "Nuovo movimento";
  const paidWith = income ? "Ricevuto su" : "Pagato con";
  const accountName = account === "contanti" ? "Contanti" : accounts.length > 1 ? (accounts.find((a) => a.id === accountId)?.name ?? "Conto") : "Conto";

  return (
    <Sheet
      title={title}
      onClose={onClose}
      center
      header={<FormHeader title={title} onCancel={onClose} onConfirm={() => submit()} confirmLabel={editing ? "Salva" : "Aggiungi"} canConfirm={canSave} color={accent} />}
    >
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
        <AmountInput value={amount} onChange={(v) => { setAmount(v); setError(""); }} color={accent} />
        <div className="form-group mt-3 divide-y divide-[var(--border)] overflow-hidden rounded-2xl bg-[var(--surface)]">
          <CategoryRows categories={categories} category={category} onCategory={(v) => { setCategory(v); setError(""); }} newCat={newCat} onNewCat={setNewCat} />
          <SelectRow
            label={paidWith}
            shown={accountName}
            value={account === "contanti" ? "contanti" : accountId}
            onChange={(v) => {
              if (v === "contanti") setAccount("contanti");
              else {
                setAccount("conto");
                setAccountId(v);
              }
            }}
          >
            {accounts.length > 1
              ? accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)
              : <option value={accounts[0]?.id ?? DEFAULT_ACCOUNT_ID}>Conto</option>}
            <option value="contanti">Contanti</option>
          </SelectRow>
          <DateRow label="Data" value={date} onChange={setDate} />
          <TextRow label="Nota" value={note} onChange={setNote} placeholder="Facoltativa" maxLength={200} />
        </div>
        {error && <p role="alert" className="mt-2 px-1 text-sm text-[var(--expense)]">{error}</p>}
        <button type="submit" className="sr-only">{editing ? "Salva" : "Aggiungi"}</button>
      </form>
    </Sheet>
  );
}
