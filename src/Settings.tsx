import { useMemo, useRef, useState, type FormEvent, type ReactNode } from "react";
import qrcode from "qrcode-generator";
import {
  ArrowLeftRight,
  Banknote,
  CalendarClock,
  Check,
  ChevronLeft,
  ChevronRight,
  CircleHelp,
  Cloud,
  CloudOff,
  Code,
  Copy,
  Download,
  EyeOff,
  ExternalLink,
  FileJson,
  Globe,
  History,
  Keyboard,
  KeyRound,
  Landmark,
  Pencil,
  LogOut,
  Plus,
  QrCode,
  RefreshCw,
  Repeat,
  Rocket,
  Search,
  ShieldCheck,
  Smartphone,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import {
  DEFAULT_BRANCH,
  DEFAULT_OWNER,
  DEFAULT_PATH,
  DEFAULT_REPO,
  readRemote,
  setupLink,
  SyncError,
  type SyncConfig,
} from "./github";
import { accountIdOf, activeBankAccounts, mergeLedgers, parseCsv, parseLedger, serializeLedger, uid, type BankAccount, type Ledger } from "./ledger";
import type { SyncStatus } from "./useLedger";
import { centsToInput, fmt, parseAmountToCents, Sheet } from "./ui";

type ExportFile = { filename: string; content: string; mime: string };

async function shareOrDownload(file: ExportFile) {
  const f = new File([file.content], file.filename, { type: file.mime });
  const nav = navigator as Navigator & { canShare?: (d: { files: File[] }) => boolean };
  if (nav.share && nav.canShare?.({ files: [f] })) {
    try {
      await nav.share({ files: [f], title: file.filename });
      return;
    } catch (e) {
      if (e instanceof DOMException && e.name === "AbortError") return;
    }
  }
  const url = URL.createObjectURL(f);
  const a = document.createElement("a");
  a.href = url;
  a.download = file.filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}

export function buildCsv(l: Ledger): ExportFile {
  const cell = (v: string) => `"${v.replace(/"/g, '""')}"`;
  const accounts = activeBankAccounts(l);
  const rows = l.transactions.filter((t) => !t.deleted).sort((a, b) => b.date.localeCompare(a.date));
  const lines = [
    "Data;Tipo;Conto;Categoria;Importo (€);Nota",
    ...rows.map((t) =>
      [
        t.date,
        t.kind === "entrata" ? "Entrata" : t.kind === "spesa" ? "Spesa" : "Trasferimento",
        (t.account ?? "conto") === "contanti"
          ? "Contanti"
          : accounts.length > 1
            ? (accounts.find((a) => a.id === accountIdOf(t))?.name ?? "Conto")
            : "Conto",
        cell(t.category),
        (t.amountCents / 100).toFixed(2).replace(".", ","),
        cell(t.note),
      ].join(";"),
    ),
  ];
  return { filename: `wallet-${new Date().toISOString().slice(0, 10)}.csv`, content: "﻿" + lines.join("\r\n"), mime: "text/csv;charset=utf-8" };
}

function Section({ children }: { title?: string; icon?: ReactNode; children: ReactNode }) {
  return <div className="card p-5">{children}</div>;
}

function Group({ title, children }: { title?: string; children: ReactNode }) {
  return (
    <section className="mt-7 first:mt-0">
      {title && <h3 className="mb-2 px-4 text-[12px] font-semibold uppercase tracking-[0.08em] text-[var(--dim)]">{title}</h3>}
      <div className="card settings-group overflow-hidden !rounded-[20px]">{children}</div>
    </section>
  );
}

function Row({
  icon,
  label,
  value,
  onClick,
  href,
  chevron = true,
  danger = false,
}: {
  icon: ReactNode;
  label: string;
  value?: ReactNode;
  onClick?: () => void;
  href?: string;
  chevron?: boolean;
  danger?: boolean;
}) {
  const inner = (
    <>
      <span className="settings-icon flex h-[30px] w-[30px] shrink-0 items-center justify-center rounded-[9px] text-white" style={danger ? { background: "var(--expense)", color: "var(--on-expense)" } : undefined} aria-hidden>
        {icon}
      </span>
      <span className="settings-label flex min-h-[54px] min-w-0 flex-1 items-center gap-3 pr-4">
        <span className="min-w-0 flex-1 truncate text-[16px]" style={danger ? { color: "var(--expense)" } : undefined}>{label}</span>
        {value != null && <span className="max-w-[50%] shrink-0 truncate text-[15px] text-[var(--dim)]">{value}</span>}
        {href ? <ExternalLink size={16} aria-hidden className="shrink-0 text-[var(--dim)]" /> : chevron && <ChevronRight size={18} aria-hidden className="shrink-0 text-[var(--dim)] opacity-70" />}
      </span>
    </>
  );
  const cls = "settings-row row-btn flex w-full items-center gap-3.5 pl-4 text-left";
  return href ? (
    <a href={href} target="_blank" rel="noreferrer" className={cls}>{inner}</a>
  ) : (
    <button type="button" onClick={onClick} className={cls}>{inner}</button>
  );
}

export type SettingsPage = null | "github" | "conto" | `conto/${string}` | "contanti" | "aiuto" | "privacy" | "cerca" | "cancella" | "nuovo-conto";
type Page = SettingsPage;
export const SETTINGS_TITLE: Record<string, string> = {
  github: "Account GitHub",
  conto: "Saldo iniziale",
  contanti: "Contanti iniziali",
  aiuto: "Come si usa",
  privacy: "Privacy",
  cerca: "Cerca",
  cancella: "Cancella tutto",
  "nuovo-conto": "Nuovo conto",
};

export function SettingsView({
  page,
  open,
  ledger,
  update,
  config,
  setConfig,
  status,
  syncNow,
  onDeleteAll,
  hidden,
}: {
  page: SettingsPage;
  open: (p: SettingsPage) => void;
  ledger: Ledger;
  update: (fn: (l: Ledger) => Ledger) => void;
  config: SyncConfig | null;
  setConfig: (c: SyncConfig | null) => void;
  status: SyncStatus;
  syncNow: () => void;
  onDeleteAll: () => Promise<boolean>;
  hidden: boolean;
}) {
  const setPage = open;
  const [msg, setMsg] = useState("");
  const accounts = activeBankAccounts(ledger);
  const selectedAccountId = page?.startsWith("conto/") ? page.slice("conto/".length) : null;
  const selectedAccount = accounts.find((a) => a.id === selectedAccountId) ?? accounts[0]!;
  const saveAccount = (account: BankAccount, name: string, cents: number) => {
    const now = Date.now();
    update((l) => {
      const next = activeBankAccounts(l).map((a) =>
        a.id === account.id
          ? { ...a, name: name.trim() || a.name, initialBalanceCents: cents, initialBalanceUpdatedAt: now, updatedAt: now }
          : a.updatedAt > 0
            ? a
            : { ...a, updatedAt: now },
      );
      const first = next[0]!;
      return { ...l, accounts: next, initialBalanceCents: first.initialBalanceCents, initialBalanceUpdatedAt: first.initialBalanceUpdatedAt };
    });
    setPage(null);
  };
  const addAccount = (name: string, cents: number) => {
    const now = Date.now();
    update((l) => {
      const list = activeBankAccounts(l).map((a) => (a.updatedAt > 0 ? a : { ...a, updatedAt: now }));
      const created: BankAccount = {
        id: uid(),
        name: name.trim() || `Conto ${list.length + 1}`,
        initialBalanceCents: cents,
        initialBalanceUpdatedAt: now,
        createdAt: now,
        updatedAt: now,
      };
      const next = [...list, created];
      const first = next[0]!;
      return { ...l, accounts: next, initialBalanceCents: first.initialBalanceCents, initialBalanceUpdatedAt: first.initialBalanceUpdatedAt };
    });
    setPage(null);
  };
  const deleteAccount = (account: BankAccount) => {
    const now = Date.now();
    update((l) => {
      const list = activeBankAccounts(l);
      if (list.length <= 1) return l;
      const next = list.map((a) => (a.id === account.id ? { ...a, deleted: true, updatedAt: now } : a));
      const first = next.find((a) => !a.deleted)!;
      return {
        ...l,
        accounts: next,
        initialBalanceCents: first.initialBalanceCents,
        initialBalanceUpdatedAt: first.initialBalanceUpdatedAt,
        transactions: l.transactions.map((x) =>
          !x.deleted && accountIdOf(x) === account.id ? { ...x, deleted: true, updatedAt: now } : x,
        ),
        rules: l.rules.map((x) =>
          !x.deleted && accountIdOf(x) === account.id ? { ...x, active: false, deleted: true, updatedAt: now } : x,
        ),
      };
    });
    setPage(null);
  };
  const fileRef = useRef<HTMLInputElement>(null);

  const onFile = async (file: File) => {
    try {
      const text = await file.text();
      if (/\.json$/i.test(file.name) || text.trim().startsWith("{")) {
        const incoming = parseLedger(JSON.parse(text));
        const now = Date.now();
        const stamped: Ledger = {
          ...incoming,
          clearedAt: 0,
          initialBalanceUpdatedAt: now,
          initialCashUpdatedAt: now,
          transactions: incoming.transactions.map((t) => ({ ...t, updatedAt: now })),
          rules: incoming.rules.map((r) => ({ ...r, updatedAt: now })),
          accounts: activeBankAccounts(incoming).map((a) => ({ ...a, initialBalanceUpdatedAt: now, updatedAt: now })),
        };
        update((l) => mergeLedgers(l, stamped));
        setMsg(`Importati ${incoming.transactions.length} movimenti.`);
      } else {
        const txs = parseCsv(text);
        if (txs.length === 0) throw new Error("nessun movimento trovato");
        update((l) => ({ ...l, transactions: [...l.transactions, ...txs] }));
        setMsg(`Importati ${txs.length} movimenti.`);
      }
    } catch (e) {
      setMsg(`Importazione non riuscita: ${e instanceof Error ? e.message : "file non valido"}.`);
    }
  };

  const syncValue =
    status.state === "synced" ? new Date(status.at).toLocaleTimeString("it-IT", { hour: "2-digit", minute: "2-digit" })
    : status.state === "syncing" ? "In corso…"
    : status.state === "offline" ? "Offline"
    : status.state === "error" ? <span className="text-[var(--expense)]">Errore</span>
    : "";

  const syncLine =
    !config ? "Solo su questo dispositivo"
    : status.state === "synced" ? `Sincronizzato alle ${new Date(status.at).toLocaleTimeString("it-IT", { hour: "2-digit", minute: "2-digit" })}`
    : status.state === "syncing" ? "Sincronizzazione in corso…"
    : status.state === "offline" ? "Offline"
    : status.state === "error" ? "Errore di sincronizzazione"
    : "";

  return (
    <div className="mx-auto max-w-xl">
      {page === null && (
        <div className="pb-4">
          <button type="button" onClick={() => setPage("cerca")} className="card search-pill flex h-11 w-full items-center gap-2.5 !rounded-full px-4 text-left text-[16px] text-[var(--dim)]">
            <Search size={18} aria-hidden /> Cerca movimenti
          </button>

          <button type="button" onClick={() => setPage("github")} className="card row-btn mt-5 flex w-full items-center gap-4 !rounded-[20px] p-4 text-left">
            <picture className="shrink-0">
              <source srcSet="./logo-dark.png" media="(prefers-color-scheme: dark)" />
              <img src="./logo.png" alt="" className="h-14 w-14 rounded-full shadow-sm" />
            </picture>
            <span className="min-w-0 flex-1">
              <span className="block text-[20px] font-bold tracking-tight">Wallet</span>
              <span className="mt-0.5 flex items-center gap-1.5 truncate text-[14px]" style={{ color: status.state === "error" ? "var(--expense)" : config ? "var(--accent)" : "var(--dim)" }}>
                {config ? <Cloud size={15} aria-hidden /> : <CloudOff size={15} aria-hidden />} {syncLine}
              </span>
            </span>
            <ChevronRight size={18} aria-hidden className="shrink-0 text-[var(--dim)] opacity-70" />
          </button>

          <Group title="Sincronizzazione">
            <Row icon={<Cloud size={17} />} label="Account GitHub" value={config ? config.repo : "Non collegato"} onClick={() => setPage("github")} />
            {config && <Row icon={<RefreshCw size={17} />} label="Sincronizza ora" value={syncValue} onClick={syncNow} chevron={false} />}
          </Group>
          <Group title="Saldi iniziali">
            {accounts.map((account) => (
              <Row
                key={account.id}
                icon={<Landmark size={17} />}
                label={account.name}
                value={fmt(account.initialBalanceCents, hidden)}
                onClick={() => setPage(`conto/${account.id}`)}
              />
            ))}
            <Row icon={<Banknote size={17} />} label="Contanti" value={fmt(ledger.initialCashCents, hidden)} onClick={() => setPage("contanti")} />
            <Row icon={<Plus size={17} />} label="Aggiungi conto" onClick={() => setPage("nuovo-conto")} />
          </Group>
          <Group title="Dati">
            <Row icon={<Download size={17} />} label="Esporta CSV" chevron={false} onClick={() => void shareOrDownload(buildCsv(ledger))} />
            <Row
              icon={<FileJson size={17} />}
              label="Backup completo"
              chevron={false}
              onClick={() => void shareOrDownload({ filename: `wallet-backup-${new Date().toISOString().slice(0, 10)}.json`, content: serializeLedger(ledger), mime: "application/json" })}
            />
            <Row icon={<Upload size={17} />} label="Importa" value="CSV o backup" chevron={false} onClick={() => fileRef.current?.click()} />
          </Group>
          {msg && <p role="status" className="mt-2 px-4 text-sm">{msg}</p>}
          <input
            ref={fileRef}
            type="file"
            accept=".csv,.json,text/csv,application/json"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void onFile(f);
              e.target.value = "";
            }}
          />
          <Group title="Informazioni">
            <Row icon={<CircleHelp size={17} />} label="Come si usa" onClick={() => setPage("aiuto")} />
            <Row icon={<ShieldCheck size={17} />} label="Privacy" onClick={() => setPage("privacy")} />
            <Row icon={<Code size={17} />} label="Codice sorgente" href="https://github.com/acbruni/wallet" />
          </Group>
          <Group>
            <Row icon={<Trash2 size={17} />} label="Cancella tutto" danger onClick={() => setPage("cancella")} />
          </Group>
          <div className="mt-8 text-center text-[13px] text-[var(--dim)]">
            <p className="flex items-baseline justify-center gap-2">
              <span className="font-semibold">Wallet</span>
              <span aria-hidden>·</span>
              <span className="font-semibold">Open Source</span>
            </p>
            <p className="mt-1">
              <a href="https://github.com/acbruni" target="_blank" rel="noreferrer" className="text-[11px] lowercase">acbruni</a>
            </p>
          </div>
        </div>
      )}
      {page === "github" && <SyncSection config={config} setConfig={setConfig} status={status} syncNow={syncNow} />}
      {(page === "conto" || page?.startsWith("conto/")) && (
        <AccountPage
          account={selectedAccount}
          canDelete={accounts.length > 1}
          deleteHasData={
            ledger.transactions.some((x) => !x.deleted && accountIdOf(x) === selectedAccount.id) ||
            ledger.rules.some((x) => !x.deleted && accountIdOf(x) === selectedAccount.id)
          }
          onSave={(name, cents) => saveAccount(selectedAccount, name, cents)}
          onDelete={() => deleteAccount(selectedAccount)}
        />
      )}
      {page === "nuovo-conto" && (
        <AccountPage
          account={null}
          suggestedName={`Conto ${accounts.length + 1}`}
          canDelete={false}
          deleteHasData={false}
          onSave={addAccount}
          onDelete={null}
        />
      )}
      {page === "contanti" && <AmountPage label="Contanti da cui partire" cents={ledger.initialCashCents} onSave={(c) => { update((l) => ({ ...l, initialCashCents: c, initialCashUpdatedAt: Date.now() })); setPage(null); }} />}
      {page === "aiuto" && <HelpPage />}
      {page === "privacy" && <PrivacyPage />}
      {page === "cancella" && (
        <DeletePage
          config={config}
          onDeleteAll={onDeleteAll}
          done={() => {
            setPage(null);
            setMsg("Tutti i dati sono stati cancellati.");
          }}
        />
      )}
    </div>
  );
}

function DeletePage({
  config,
  onDeleteAll,
  done,
}: {
  config: SyncConfig | null;
  onDeleteAll: () => Promise<boolean>;
  done: () => void;
}) {
  const [word, setWord] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const run = async () => {
    setBusy(true);
    setMsg("");
    const ok = await onDeleteAll();
    setBusy(false);
    if (ok) done();
    else
      setMsg(
        "I dati sono stati cancellati su questo dispositivo, ma non è stato possibile aggiornare la repository privata. Controlla la connessione e riprova: la cancellazione verrà completata anche lì.",
      );
  };
  return (
    <div className="card px-5 pb-5 pt-6">
      <span
        className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl"
        style={{ background: "var(--expense-soft)", color: "var(--expense)" }}
        aria-hidden
      >
        <Trash2 size={28} />
      </span>
      <h2 className="mt-4 text-center text-[22px] font-bold">Eliminare tutti i dati?</h2>
      <p className="mx-auto mt-2 max-w-sm text-center text-[15px] leading-relaxed text-[var(--dim)]">
        Vengono cancellati movimenti, abbonamenti e saldi iniziali su questo dispositivo
        {config
          ? ` e il file nella repository privata ${config.owner}/${config.repo} viene svuotato, così la cancellazione raggiunge anche gli altri dispositivi collegati. GitHub viene scollegato e il token rimosso da questo dispositivo.`
          : "."}{" "}
        L'operazione è irreversibile: se vuoi conservare una copia, prima salva un backup da Impostazioni › Dati.
      </p>
      {config && (
        <p className="mx-auto mt-2 max-w-sm text-center text-[15px] leading-relaxed text-[var(--dim)]">
          La cronologia della repository su GitHub conserva però le versioni precedenti del file: per eliminarle del tutto,
          cancella la repository da GitHub e revoca il token.
        </p>
      )}
      <label className="mt-5 block text-center text-sm text-[var(--dim)]" htmlFor="conferma-cancellazione">
        Scrivi CANCELLA per confermare
      </label>
      <input
        id="conferma-cancellazione"
        value={word}
        onChange={(e) => setWord(e.target.value)}
        autoComplete="off"
        autoCapitalize="characters"
        className="field mt-2 w-full text-center uppercase"
      />
      {msg && (
        <p role="alert" className="mt-3 text-center text-sm text-[var(--expense)]">
          {msg}
        </p>
      )}
      <button
        type="button"
        disabled={busy || word.trim().toUpperCase() !== "CANCELLA"}
        onClick={() => void run()}
        className="btn-primary mt-5 w-full"
        style={{ background: "var(--expense)", color: "var(--on-expense)" }}
      >
        {busy ? "Cancellazione in corso…" : "Cancella tutto"}
      </button>
    </div>
  );
}

function AccountPage({
  account,
  suggestedName,
  canDelete,
  deleteHasData,
  onSave,
  onDelete,
}: {
  account: BankAccount | null;
  suggestedName?: string;
  canDelete: boolean;
  deleteHasData: boolean;
  onSave: (name: string, cents: number) => void;
  onDelete: (() => void) | null;
}) {
  const [name, setName] = useState(account?.name ?? "");
  const [value, setValue] = useState(account ? centsToInput(account.initialBalanceCents) : "");
  const [msg, setMsg] = useState("");
  const [confirmDelete, setConfirmDelete] = useState(false);
  const save = (e: FormEvent) => {
    e.preventDefault();
    const c = parseAmountToCents(value, true);
    if (c === null) return setMsg("Importo non valido.");
    onSave(name.trim() || suggestedName || account?.name || "Conto", c);
  };
  return (
    <form onSubmit={save} className="card px-5 pb-5 pt-6">
      <label className="block text-center text-sm text-[var(--dim)]" htmlFor="nome-conto">
        Nome del conto
      </label>
      <input
        id="nome-conto"
        type="text"
        maxLength={40}
        value={name}
        onChange={(e) => setName(e.target.value)}
        placeholder={suggestedName ?? "Conto"}
        className="field mt-2 w-full text-center"
      />
      <label className="mt-5 block text-center text-sm text-[var(--dim)]" htmlFor="saldo-iniziale-conto">
        {account ? "Saldo da cui partire" : "Quanto c'è adesso su questo conto"}
      </label>
      <div className="mt-2 flex items-baseline justify-center gap-1.5">
        <input
          id="saldo-iniziale-conto"
          inputMode="decimal"
          value={value}
          onChange={(e) => {
            setValue(e.target.value);
            setMsg("");
          }}
          placeholder="0,00"
          className="font-display min-w-0 max-w-full bg-transparent text-center text-[44px] font-bold outline-none"
          style={{ width: `${Math.max(4, value.length) + 0.5}ch` }}
        />
        <span className="font-display text-[32px] font-bold">€</span>
      </div>
      {msg && (
        <p role="alert" className="mt-1 text-center text-sm text-[var(--expense)]">
          {msg}
        </p>
      )}
      <button type="submit" className="btn-primary mt-5 w-full">
        {account ? "Salva" : "Aggiungi conto"}
      </button>
      {account && canDelete && onDelete && !confirmDelete && (
        <button
          type="button"
          onClick={() => setConfirmDelete(true)}
          className="mt-4 flex min-h-[46px] w-full items-center justify-center gap-2 rounded-2xl bg-[var(--surface-alt)] text-[15px] text-[var(--expense)]"
        >
          <Trash2 size={16} aria-hidden /> Elimina conto
        </button>
      )}
      {account && canDelete && onDelete && confirmDelete && (
        <div className="mt-4">
          <p className="mb-3 text-center text-sm">
            {deleteHasData
              ? "Verranno eliminati anche tutti i movimenti e gli abbonamenti di questo conto."
              : "Eliminare questo conto?"}
          </p>
          <div className="flex justify-center gap-2">
          <button type="button" className="btn" onClick={() => setConfirmDelete(false)}>
            Annulla
          </button>
            <button type="button" className="btn !bg-[var(--expense)] !text-white" onClick={onDelete}>
              Sì, elimina
            </button>
          </div>
        </div>
      )}
    </form>
  );
}

function AmountPage({ label, cents, onSave }: { label: string; cents: number; onSave: (c: number) => void }) {
  const [value, setValue] = useState(centsToInput(cents));
  const [msg, setMsg] = useState("");
  const save = (e: FormEvent) => {
    e.preventDefault();
    const c = parseAmountToCents(value, true);
    if (c === null) return setMsg("Importo non valido.");
    onSave(c);
  };
  return (
    <form onSubmit={save} className="card px-5 pb-5 pt-6 text-center">
      <label className="block text-sm text-[var(--dim)]" htmlFor="importo-iniziale">{label}</label>
      <div className="mt-2 flex items-baseline justify-center gap-1.5">
        <input
          id="importo-iniziale"
          inputMode="decimal"
          value={value}
          onChange={(e) => { setValue(e.target.value); setMsg(""); }}
          className="font-display min-w-0 max-w-full bg-transparent text-center text-[44px] font-bold outline-none"
          style={{ width: `${Math.max(4, value.length) + 0.5}ch` }}
        />
        <span className="font-display text-[32px] font-bold">€</span>
      </div>
      {msg && <p role="alert" className="mt-1 text-sm text-[var(--expense)]">{msg}</p>}
      <button type="submit" className="btn-primary mt-5 w-full">Salva</button>
    </form>
  );
}

const PRIVACY: [ReactNode, string, string][] = [
  [<Code size={17} />, "Open source", "Il codice di Wallet è pubblico su GitHub: chiunque può leggerlo e verificare cosa fa l'app."],
  [<Smartphone size={17} />, "Dati sul tuo dispositivo", "Wallet non ha un server. I movimenti sono salvati nel browser di questo dispositivo e non lasciano il telefono o il computer, a meno che tu non scelga di sincronizzarli."],
  [<Cloud size={17} />, "Sincronizzazione facoltativa", "Se colleghi GitHub, i dati vengono scritti direttamente nella tua repository privata, senza passare da altri servizi. Solo tu puoi vederla. Anche nomi e saldi dei conti aggiuntivi stanno nello stesso file e vengono cancellati con Cancella tutto."],
  [<KeyRound size={17} />, "Il tuo token", "Il token di GitHub resta salvato solo su questo dispositivo e può accedere unicamente alla repository dei dati che hai scelto. Puoi revocarlo in qualsiasi momento dalle impostazioni di GitHub."],
  [<QrCode size={17} />, "Il codice QR", "Il codice QR per collegare un altro dispositivo contiene il tuo token di GitHub: chi lo inquadra può collegarsi alla repository dei tuoi dati. Trattalo come una password: non mostrarlo, fotografarlo o inviarlo ad altri. Se sospetti che qualcuno l'abbia visto, revoca il token dalle impostazioni di GitHub e creane uno nuovo."],
  [<EyeOff size={17} />, "Nessun tracciamento", "Niente pubblicità, statistiche o cookie di profilazione. Wallet non raccoglie, non vende e non condivide alcuna informazione."],
  [<Globe size={17} />, "Ospitata su GitHub Pages", "Come per qualsiasi sito, GitHub può registrare dati tecnici di accesso, come l'indirizzo IP, secondo la propria informativa sulla privacy."],
  [<Trash2 size={17} />, "Cancellare tutto", "In fondo alle Impostazioni, Cancella tutto elimina movimenti, abbonamenti e saldi iniziali da questo dispositivo e, se GitHub è collegato, svuota il file nella repository privata, raggiungendo anche gli altri dispositivi collegati; GitHub viene scollegato e il token rimosso da questo dispositivo. La cronologia della repository su GitHub conserva però le versioni precedenti del file: per eliminarle del tutto cancella la repository da GitHub e revoca il token."],
];

function PrivacyPage() {
  return (
    <div>
      <InfoHeader icon={<ShieldCheck size={28} />} title="I tuoi dati restano tuoi" text="Wallet è pensata per funzionare senza raccogliere nulla su di te." />
      <InfoList items={PRIVACY} />
    </div>
  );
}

type HelpItem = { icon: ReactNode; title: string; text: string; steps?: string[] };
const HELP_SECTIONS: { title: string; items: HelpItem[] }[] = [
  {
    title: "Primi passi",
    items: [
      {
        icon: <Rocket size={17} />,
        title: "Imposta i saldi di partenza",
        text: "Wallet calcola i saldi partendo da una cifra iniziale. Impostala una volta e da lì in poi ogni movimento la aggiorna.",
        steps: ["Apri Impostazioni › Saldi iniziali.", "Tocca Conto e scrivi quanto hai oggi sul conto.", "Tocca Contanti e scrivi quanti contanti hai nel portafoglio."],
      },
      {
        icon: <Smartphone size={17} />,
        title: "Installa l'app",
        text: "Wallet funziona nel browser, ma aggiunta alla schermata Home si apre a tutto schermo come un'app vera.",
        steps: ["iPhone e iPad: in Safari tocca Condividi › Aggiungi alla schermata Home.", "Android: in Chrome apri il menu › Installa app.", "Mac: in Safari scegli File › Aggiungi al Dock."],
      },
    ],
  },
  {
    title: "Conto",
    items: [
      {
        icon: <Landmark size={17} />,
        title: "Aggiungere un movimento",
        text: "Ogni entrata o uscita del conto si registra in pochi secondi.",
        steps: ["Tocca Aggiungi movimento.", "Scegli Uscita o Entrata e scrivi l'importo.", "Scegli la categoria (o creane una nuova), la data ed eventualmente una nota.", "Tocca Aggiungi."],
      },
      {
        icon: <Landmark size={17} />,
        title: "Più conti",
        text: "Se hai più di un conto, aggiungilo da Impostazioni › Saldi iniziali › Aggiungi conto, con un nome e quanto c'è sopra all'inizio. Da quel momento la pagina Conto diventa una lista: tocchi un conto e si apre il suo contenuto, con saldo, abbonamenti, movimenti e storico solo di quel conto; se ne apre uno alla volta. Con un conto solo, invece, resta tutto com'era. Dalle Impostazioni puoi anche rinominare un conto, correggerne il saldo iniziale o eliminarlo con i suoi movimenti e abbonamenti; deve però restare almeno un conto.",
        steps: [
          "Apri Impostazioni › Saldi iniziali.",
          "Tocca Aggiungi conto, scrivi il nome e quanto c'è adesso sul conto.",
          "Nella pagina Conto, tocca il conto che vuoi aprire.",
        ],
      },
      {
        icon: <CalendarClock size={17} />,
        title: "Saldo previsto",
        text: "Sotto il saldo trovi quanto avrai a fine mese, considerando i movimenti con data futura e gli abbonamenti ancora da addebitare.",
      },
    ],
  },
  {
    title: "Abbonamenti",
    items: [
      {
        icon: <Repeat size={17} />,
        title: "Aggiungere un abbonamento",
        text: "Netflix, affitto, palestra, telefono: le uscite fisse si inseriscono una volta sola e Wallet le registra da solo a ogni scadenza.",
        steps: ["Nel Conto tocca + accanto ad Abbonamenti.", "Scrivi nome e importo, scegli la categoria.", "Scegli se si ripete ogni mese o ogni anno e la data del primo addebito."],
      },
      {
        icon: <Pencil size={17} />,
        title: "Modificare o eliminare",
        text: "Tocca un abbonamento nella lista. Le modifiche valgono per gli addebiti da oggi in poi. Con Elimina abbonamento spariscono anche tutti i movimenti che aveva registrato, ovunque compaiano.",
      },
    ],
  },
  {
    title: "Contanti",
    items: [
      {
        icon: <Banknote size={17} />,
        title: "Tenere traccia dei contanti",
        text: "I contanti hanno un saldo separato dal conto. Registra quando ne ricevi e quando ne spendi: in alto vedi quanti ne hai, le entrate e le uscite del mese e, sotto, in cosa li hai spesi divisi per categoria.",
      },
      {
        icon: <ArrowLeftRight size={17} />,
        title: "Conto o contanti",
        text: "In ogni movimento la riga Pagato con (o Ricevuto su) indica se riguarda il conto o i contanti. Puoi cambiarla in qualsiasi momento modificando il movimento.",
      },
    ],
  },
  {
    title: "Storico e ricerca",
    items: [
      {
        icon: <History size={17} />,
        title: "Consultare lo storico",
        text: "In fondo a Conto e Contanti trovi lo storico diviso per anni. Tocca un anno per vedere i mesi e un mese per vedere i suoi movimenti, la ripartizione delle uscite per categoria e i filtri Entrate e Uscite.",
      },
      {
        icon: <Trash2 size={17} />,
        title: "Modificare o eliminare un movimento",
        text: "Tocca un movimento nello storico per vedere Modifica ed Elimina. L'eliminazione vale ovunque: il movimento sparisce dallo storico e dai saldi. Se il movimento viene da un abbonamento puoi eliminare solo quello o l'abbonamento intero.",
      },
      {
        icon: <Search size={17} />,
        title: "Cercare",
        text: "Impostazioni › Cerca movimenti trova qualsiasi movimento per categoria, nota o data, in tutti gli anni, e mostra il totale dei risultati.",
      },
    ],
  },
  {
    title: "Dati e dispositivi",
    items: [
      {
        icon: <Cloud size={17} />,
        title: "Sincronizzare con GitHub",
        text: "Collegando una tua repository privata di GitHub ritrovi gli stessi dati su telefono, tablet e computer. La sincronizzazione parte da sola all'apertura e ogni pochi minuti; puoi forzarla da Sincronizza ora.",
        steps: ["Apri Impostazioni › Account GitHub.", "Accedi a GitHub o registrati gratis dal collegamento nella pagina.", "Segui i passaggi numerati, uno alla volta, fino a premere Collega.", "Per un altro dispositivo usa il codice QR nella stessa pagina."],
      },
      {
        icon: <Download size={17} />,
        title: "Backup ed esportazione",
        text: "Da Impostazioni › Dati puoi esportare i movimenti in CSV (per Excel o Numbers), salvare un backup completo e reimportarlo quando vuoi. L'importazione aggiunge i movimenti a quelli già presenti.",
      },
      {
        icon: <Trash2 size={17} />,
        title: "Cancellare tutto",
        text: "In fondo alle Impostazioni trovi Cancella tutto: elimina movimenti, abbonamenti e saldi iniziali da questo dispositivo e, se hai collegato GitHub, svuota anche il file nella repository privata, così la cancellazione raggiunge gli altri dispositivi collegati. GitHub viene scollegato e il token rimosso da questo dispositivo. Se vuoi conservare una copia, salva prima un backup completo: potrai reimportarlo in qualsiasi momento.",
        steps: ["Apri Impostazioni e scorri fino in fondo.", "Tocca Cancella tutto.", "Scrivi CANCELLA e conferma."],
      },
      {
        icon: <EyeOff size={17} />,
        title: "Nascondere gli importi",
        text: "Tocca l'occhio accanto al saldo per nascondere o mostrare tutte le cifre, utile quando usi l'app in pubblico.",
      },
      {
        icon: <Keyboard size={17} />,
        title: "Scorciatoie sul computer",
        text: "1 e 2 aprono Conto e Contanti, N aggiunge un movimento, / apre la ricerca, H nasconde o mostra gli importi.",
      },
    ],
  },
];

function HelpSection({ title, items }: { title: string; items: HelpItem[] }) {
  return (
    <section className="mt-7">
      <h3 className="mb-2 px-4 text-[12px] font-semibold uppercase tracking-[0.08em] text-[var(--dim)]">{title}</h3>
      <ul className="card overflow-hidden">
        {items.map((it, i) => (
          <li key={it.title} className={`flex gap-3.5 px-4 py-4 ${i > 0 ? "border-t border-[var(--border)]" : ""}`}>
            <span className="settings-icon mt-0.5 flex h-[30px] w-[30px] shrink-0 items-center justify-center rounded-[9px] text-white" aria-hidden>{it.icon}</span>
            <span className="min-w-0 flex-1">
              <span className="block text-[16px] font-semibold">{it.title}</span>
              <span className="mt-0.5 block text-[15px] leading-snug text-[var(--dim)]">{it.text}</span>
              {it.steps && (
                <ol className="mt-2.5 space-y-1.5">
                  {it.steps.map((st, n) => (
                    <li key={n} className="flex gap-2.5 text-[15px] leading-snug">
                      <span className="mt-px flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[var(--accent-soft)] text-[12px] font-bold text-[var(--accent)]">{n + 1}</span>
                      <span>{st}</span>
                    </li>
                  ))}
                </ol>
              )}
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}

function InfoList({ items }: { items: [ReactNode, string, string][] }) {
  return (
    <ul className="card mt-4 overflow-hidden">
      {items.map(([icon, title, text], i) => (
        <li key={title} className={`flex gap-3.5 px-4 py-4 ${i > 0 ? "border-t border-[var(--border)]" : ""}`}>
          <span className="settings-icon mt-0.5 flex h-[30px] w-[30px] shrink-0 items-center justify-center rounded-[9px] text-white" aria-hidden>{icon}</span>
          <span className="min-w-0">
            <span className="block text-[16px] font-semibold">{title}</span>
            <span className="mt-0.5 block text-[15px] leading-snug text-[var(--dim)]">{text}</span>
          </span>
        </li>
      ))}
    </ul>
  );
}

function InfoHeader({ icon, title, text }: { icon: ReactNode; title: string; text: string }) {
  return (
    <div className="card px-6 pb-6 pt-7 text-center">
      <span className="settings-icon mx-auto flex h-14 w-14 items-center justify-center rounded-2xl text-white" aria-hidden>{icon}</span>
      <h2 className="mt-4 text-[22px] font-bold">{title}</h2>
      <p className="mx-auto mt-2 max-w-sm text-[15px] leading-relaxed text-[var(--dim)]">{text}</p>
    </div>
  );
}

function HelpPage() {
  return (
    <div>
      <InfoHeader icon={<CircleHelp size={28} />} title="Come si usa Wallet" text="Una guida completa, sezione per sezione, per tenere sotto controllo conto, contanti e abbonamenti." />
      {HELP_SECTIONS.map((sec) => <HelpSection key={sec.title} title={sec.title} items={sec.items} />)}
    </div>
  );
}

function SyncSection({
  config,
  setConfig,
  status,
  syncNow,
}: {
  config: SyncConfig | null;
  setConfig: (c: SyncConfig | null) => void;
  status: SyncStatus;
  syncNow: () => void;
}) {
  const [owner, setOwner] = useState(config?.owner ?? DEFAULT_OWNER);
  const [token, setToken] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const [showQr, setShowQr] = useState(false);
  const [copied, setCopied] = useState(false);

  const link = config ? setupLink(config) : "";
  const qrSvg = useMemo(() => {
    if (!showQr || !link) return "";
    const qr = qrcode(0, "M");
    qr.addData(link);
    qr.make();
    return qr.createSvgTag({ cellSize: 4, margin: 2, scalable: true });
  }, [showQr, link]);

  const connect = async (e: FormEvent) => {
    e.preventDefault();
    const cfg: SyncConfig = { owner: owner.trim(), repo: DEFAULT_REPO, token: token.trim(), branch: DEFAULT_BRANCH, path: DEFAULT_PATH };
    if (!cfg.owner || !cfg.token) return setMsg("Compila nome utente e token.");
    if (!/^(github_pat_|ghp_)[A-Za-z0-9_]{20,}$/.test(cfg.token))
      return setMsg("Quello incollato non è un token: deve iniziare con «github_pat_». Copialo di nuovo con l'icona di copia accanto al token su GitHub.");
    setBusy(true);
    setMsg("");
    try {
      await readRemote(cfg);
      setConfig(cfg);
      setToken("");
    } catch (err) {
      setMsg(err instanceof SyncError ? err.message : "Non riesco a raggiungere GitHub. Controlla la connessione.");
    } finally {
      setBusy(false);
    }
  };

  if (config) {
    return (
      <Section title="Sincronizzazione" icon={<Cloud size={15} aria-hidden />}>
        <p className="text-sm">
          Collegata a <b>{config.owner}/{config.repo}</b>
          <span className="text-[var(--dim)]"> · file {config.path}</span>
        </p>
        <p className="mt-1 text-sm text-[var(--dim)]">
          {status.state === "synced" && `Ultima sincronizzazione alle ${new Date(status.at).toLocaleTimeString("it-IT", { hour: "2-digit", minute: "2-digit" })}.`}
          {status.state === "syncing" && "Sincronizzazione in corso…"}
          {status.state === "offline" && "Sei offline: le modifiche restano sul dispositivo e partono appena torna la rete."}
          {status.state === "error" && <span className="text-[var(--expense)]">{status.message}</span>}
        </p>
        <div className="mt-3 flex flex-wrap gap-2">
          <button type="button" className="btn" onClick={syncNow}><RefreshCw size={15} aria-hidden /> Sincronizza ora</button>
          <button type="button" className="btn" onClick={() => setShowQr((v) => !v)}><QrCode size={15} aria-hidden /> Collega un altro dispositivo</button>
          <a className="btn" href={`https://github.com/${config.owner}/${config.repo}/commits/${config.branch}/${config.path}`} target="_blank" rel="noreferrer">
            <ExternalLink size={15} aria-hidden /> Cronologia su GitHub
          </a>
          <button type="button" className="btn text-[var(--expense)]" onClick={() => setConfig(null)}><LogOut size={15} aria-hidden /> Scollega</button>
        </div>
        {showQr && (
          <div className="mt-4 flex flex-col items-center gap-3 rounded-2xl bg-white p-4 text-center text-[#1c2420] sm:flex-row sm:text-left">
            <div className="h-44 w-44 shrink-0" dangerouslySetInnerHTML={{ __html: qrSvg }} />
            <div className="text-sm">
              <p className="font-semibold">Inquadra con la fotocamera dell'altro dispositivo</p>
              <p className="mt-1 text-[#5d6862]">
                Si apre l'app già collegata alla repo. Il codice contiene il tuo token: non mostrarlo ad altri.
              </p>
              <button
                type="button"
                className="btn mt-3 !bg-[#f3f1ea] !text-[#1c2420]"
                onClick={async () => {
                  try { await navigator.clipboard.writeText(link); setCopied(true); setTimeout(() => setCopied(false), 2000); } catch {}
                }}
              >
                {copied ? <Check size={15} aria-hidden /> : <Copy size={15} aria-hidden />} {copied ? "Copiato" : "Copia il link"}
              </button>
            </div>
          </div>
        )}
      </Section>
    );
  }

  return (
    <div>
      <InfoHeader
        icon={<Cloud size={28} />}
        title="Sincronizzazione con GitHub"
        text={`Ora i dati sono solo su questo dispositivo. Per ritrovarli anche sugli altri, collega una repository privata di GitHub chiamata ${DEFAULT_REPO}. Segui i passaggi in ordine: prima crei la repository, poi il token, e solo alla fine torni in Wallet.`}
      />
      <ul className="card mt-4 overflow-hidden">
        <li className="flex gap-3.5 px-4 py-4">
          <span className="settings-icon mt-0.5 flex h-[30px] w-[30px] shrink-0 items-center justify-center rounded-[9px] text-white" aria-hidden>
            <Cloud size={17} />
          </span>
          <span className="min-w-0 flex-1">
            <ol className="space-y-2.5">
              <li className="flex gap-2.5 text-[15px] leading-snug">
                <span className="mt-px flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[var(--accent-soft)] text-[12px] font-bold text-[var(--accent)]">1</span>
                <span>
                  <a className="underline" href="https://github.com/login" target="_blank" rel="noreferrer">
                    Accedi a GitHub
                  </a>
                  . Se non hai un account,{" "}
                  <a className="underline" href="https://github.com/signup" target="_blank" rel="noreferrer">
                    registrati gratis
                  </a>
                  , conferma l'email e poi accedi.
                </span>
              </li>
              <li className="flex gap-2.5 text-[15px] leading-snug">
                <span className="mt-px flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[var(--accent-soft)] text-[12px] font-bold text-[var(--accent)]">2</span>
                <span>
                  Apri{" "}
                  <a className="underline" href={`https://github.com/new?name=${encodeURIComponent(DEFAULT_REPO)}&visibility=private&description=${encodeURIComponent("I miei dati di Wallet")}`} target="_blank" rel="noreferrer">
                    New repository
                  </a>
                  : il nome e la visibilità sono già compilati.
                </span>
              </li>
              <li className="flex gap-2.5 text-[15px] leading-snug">
                <span className="mt-px flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[var(--accent-soft)] text-[12px] font-bold text-[var(--accent)]">3</span>
                <span>
                  Imposta <i>Repository name</i> su <b>{DEFAULT_REPO}</b> e controlla che sia spuntata la voce <i>Private</i>.
                  Attiva <i>Add a README file</i>, poi premi <i>Create repository</i>.
                </span>
              </li>
              <li className="flex gap-2.5 text-[15px] leading-snug">
                <span className="mt-px flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[var(--accent-soft)] text-[12px] font-bold text-[var(--accent)]">4</span>
                <span>
                  Vai in <i>Settings</i> › <i>Developer settings</i> › <i>Personal access tokens</i> › <i>Fine-grained tokens</i>.
                </span>
              </li>
              <li className="flex gap-2.5 text-[15px] leading-snug">
                <span className="mt-px flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[var(--accent-soft)] text-[12px] font-bold text-[var(--accent)]">5</span>
                <span>
                  Premi <i>Generate new token</i>.
                </span>
              </li>
              <li className="flex gap-2.5 text-[15px] leading-snug">
                <span className="mt-px flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[var(--accent-soft)] text-[12px] font-bold text-[var(--accent)]">6</span>
                <span>
                  In <i>Token name</i> scrivi <b>Wallet</b>, in <i>Expiration</i> scegli <b>365 days</b> e in <i>Resource owner</i>{" "}
                  lascia il tuo nome utente.
                </span>
              </li>
              <li className="flex gap-2.5 text-[15px] leading-snug">
                <span className="mt-px flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[var(--accent-soft)] text-[12px] font-bold text-[var(--accent)]">7</span>
                <span>
                  In <i>Repository access</i> scegli <i>Only select repositories</i>. Poi, in <i>Select repositories</i>,
                  seleziona solo <b>{DEFAULT_REPO}</b>.
                </span>
              </li>
              <li className="flex gap-2.5 text-[15px] leading-snug">
                <span className="mt-px flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[var(--accent-soft)] text-[12px] font-bold text-[var(--accent)]">8</span>
                <span>
                  In <i>Permissions</i> › <i>Repository permissions</i> imposta <i>Contents</i> su <i>Read and write</i>. Gli
                  altri permessi non servono: lasciali come sono.
                </span>
              </li>
              <li className="flex gap-2.5 text-[15px] leading-snug">
                <span className="mt-px flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[var(--accent-soft)] text-[12px] font-bold text-[var(--accent)]">9</span>
                <span>
                  Premi <i>Generate token</i> e copia subito il token con l'icona di copia: GitHub lo mostra una volta sola.
                </span>
              </li>
              <li className="flex gap-2.5 text-[15px] leading-snug">
                <span className="mt-px flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[var(--accent-soft)] text-[12px] font-bold text-[var(--accent)]">10</span>
                <span>
                  Torna in Wallet, scrivi qui sotto il tuo nome utente GitHub, incolla il token e premi <b>Collega</b>.
                </span>
              </li>            </ol>
            <p className="mt-3.5 text-[15px] leading-snug text-[var(--dim)]">
              Il token scade dopo un anno. Quando succede, crea un nuovo token ripetendo i passaggi 4–9 e incollalo qui.
            </p>
          </span>
        </li>
      </ul>
      <form onSubmit={connect} className="card mt-4 grid gap-2 p-5 sm:grid-cols-2">
        <input className="field sm:col-span-2" placeholder="Utente GitHub" autoCapitalize="none" autoCorrect="off" value={owner} onChange={(e) => setOwner(e.target.value)} aria-label="Utente GitHub" />
        <input className="field sm:col-span-2" type="password" placeholder="Token (github_pat_…)" autoComplete="off" value={token} onChange={(e) => setToken(e.target.value)} aria-label="Token GitHub" />
        <button type="submit" disabled={busy} className="btn-primary sm:col-span-2">{busy ? "Verifico…" : "Collega"}</button>
      </form>
      {msg && <p role="alert" className="mt-2 text-sm text-[var(--expense)]">{msg}</p>}
    </div>
  );
}
