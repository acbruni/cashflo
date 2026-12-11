import { useMemo, useRef, useState, type FormEvent, type ReactNode } from "react";
import qrcode from "qrcode-generator";
import {
  Banknote,
  Check,
  ChevronLeft,
  ChevronRight,
  CircleHelp,
  Cloud,
  Code,
  Copy,
  Download,
  ExternalLink,
  FileJson,
  Landmark,
  LogOut,
  QrCode,
  RefreshCw,
  Search,
  ShieldCheck,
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
import { mergeLedgers, parseCsv, parseLedger, serializeLedger, type Ledger } from "./ledger";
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
  const rows = l.transactions.filter((t) => !t.deleted).sort((a, b) => b.date.localeCompare(a.date));
  const lines = [
    "Data;Tipo;Conto;Categoria;Importo (€);Nota",
    ...rows.map((t) =>
      [
        t.date,
        t.kind === "entrata" ? "Entrata" : t.kind === "spesa" ? "Spesa" : "Trasferimento",
        (t.account ?? "conto") === "contanti" ? "Contanti" : "Conto",
        cell(t.category),
        (t.amountCents / 100).toFixed(2).replace(".", ","),
        cell(t.note),
      ].join(";"),
    ),
  ];
  return { filename: `cashflo-${new Date().toISOString().slice(0, 10)}.csv`, content: "﻿" + lines.join("\r\n"), mime: "text/csv;charset=utf-8" };
}

function Section({ children }: { title?: string; icon?: ReactNode; children: ReactNode }) {
  return <div className="rounded-2xl bg-[var(--bg)] p-4">{children}</div>;
}

function Group({ title, children }: { title?: string; children: ReactNode }) {
  return (
    <section className="mt-5 first:mt-1">
      {title && <h3 className="mb-1.5 px-4 text-[13px] font-medium uppercase tracking-wide text-[var(--dim)]">{title}</h3>}
      <div className="settings-group divide-y divide-[var(--border)] overflow-hidden rounded-2xl bg-[var(--bg)]">{children}</div>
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
  tone,
}: {
  icon: ReactNode;
  label: string;
  value?: ReactNode;
  onClick?: () => void;
  href?: string;
  chevron?: boolean;
  tone?: string;
}) {
  const inner = (
    <>
      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[9px] bg-[var(--accent-soft)] text-[var(--accent)]" aria-hidden>
        {icon}
      </span>
      <span className="min-w-0 flex-1 truncate text-[16px]" style={tone ? { color: tone } : undefined}>{label}</span>
      {value != null && <span className="max-w-[55%] shrink-0 truncate text-[15px] text-[var(--dim)]">{value}</span>}
      {href ? <ExternalLink size={16} aria-hidden className="shrink-0 text-[var(--dim)]" /> : chevron && <ChevronRight size={18} aria-hidden className="shrink-0 text-[var(--dim)]" />}
    </>
  );
  const cls = "row-btn flex min-h-[52px] w-full items-center gap-3 px-3.5 text-left";
  return href ? (
    <a href={href} target="_blank" rel="noreferrer" className={cls}>{inner}</a>
  ) : (
    <button type="button" onClick={onClick} className={cls}>{inner}</button>
  );
}

type Page = null | "github" | "conto" | "contanti" | "help" | "privacy";
const PAGE_TITLE: Record<Exclude<Page, null>, string> = {
  github: "Account GitHub",
  conto: "Saldo iniziale",
  contanti: "Contanti iniziali",
  help: "Come si usa",
  privacy: "Privacy",
};

export function SettingsSheet({
  ledger,
  update,
  config,
  setConfig,
  status,
  syncNow,
  onClose,
  onSearch,
  hidden,
}: {
  ledger: Ledger;
  update: (fn: (l: Ledger) => Ledger) => void;
  config: SyncConfig | null;
  setConfig: (c: SyncConfig | null) => void;
  status: SyncStatus;
  syncNow: () => void;
  onClose: () => void;
  onSearch: () => void;
  hidden: boolean;
}) {
  const [page, setPage] = useState<Page>(null);
  const [msg, setMsg] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);
  const title = page ? PAGE_TITLE[page] : "Impostazioni";

  const onFile = async (file: File) => {
    try {
      const text = await file.text();
      if (/\.json$/i.test(file.name) || text.trim().startsWith("{")) {
        const incoming = parseLedger(JSON.parse(text));
        update((l) => mergeLedgers(l, incoming));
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

  const header = (
    <div className="grid shrink-0 grid-cols-[1fr_auto_1fr] items-center gap-2 px-3 pb-2 pt-3 sm:pt-4">
      {page ? (
        <button type="button" onClick={() => setPage(null)} className="flex items-center justify-self-start py-1 text-[16px] text-[var(--accent)]">
          <ChevronLeft size={22} aria-hidden /> Indietro
        </button>
      ) : <span />}
      <h2 className="truncate text-[17px] font-semibold">{title}</h2>
      <button type="button" onClick={onClose} aria-label="Chiudi" className="flex h-9 w-9 items-center justify-center justify-self-end rounded-full bg-[var(--surface-alt)]">
        <X size={18} aria-hidden />
      </button>
    </div>
  );

  return (
    <Sheet title={title} onClose={onClose} wide header={header}>
      {page === null && (
        <div className="pb-2">
          <Group>
            <Row icon={<Search size={17} />} label="Cerca movimenti" onClick={onSearch} />
          </Group>
          <Group title="Sincronizzazione">
            <Row icon={<Cloud size={17} />} label="Account GitHub" value={config ? config.repo : "Non collegato"} onClick={() => setPage("github")} />
            {config && <Row icon={<RefreshCw size={17} />} label="Sincronizza ora" value={syncValue} onClick={syncNow} chevron={false} />}
          </Group>
          <Group title="Saldi">
            <Row icon={<Landmark size={17} />} label="Saldo iniziale conto" value={fmt(ledger.initialBalanceCents, hidden)} onClick={() => setPage("conto")} />
            <Row icon={<Banknote size={17} />} label="Contanti iniziali" value={fmt(ledger.initialCashCents, hidden)} onClick={() => setPage("contanti")} />
          </Group>
          <Group title="Dati">
            <Row icon={<Download size={17} />} label="Esporta CSV" chevron={false} onClick={() => void shareOrDownload(buildCsv(ledger))} />
            <Row
              icon={<FileJson size={17} />}
              label="Backup completo"
              chevron={false}
              onClick={() => void shareOrDownload({ filename: `cashflo-backup-${new Date().toISOString().slice(0, 10)}.json`, content: serializeLedger(ledger), mime: "application/json" })}
            />
            <Row icon={<Upload size={17} />} label="Importa CSV o backup" chevron={false} onClick={() => fileRef.current?.click()} />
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
            <Row icon={<CircleHelp size={17} />} label="Come si usa" onClick={() => setPage("help")} />
            <Row icon={<ShieldCheck size={17} />} label="Privacy" onClick={() => setPage("privacy")} />
            <Row icon={<Code size={17} />} label="Codice sorgente" href="https://github.com/acbruni/cashflo" />
          </Group>
          <p className="mt-6 text-center text-xs text-[var(--dim)]">Cashflo</p>
        </div>
      )}
      {page === "github" && <SyncSection config={config} setConfig={setConfig} status={status} syncNow={syncNow} />}
      {page === "conto" && <AmountPage label="Saldo del conto da cui partire" cents={ledger.initialBalanceCents} onSave={(c) => { update((l) => ({ ...l, initialBalanceCents: c, initialBalanceUpdatedAt: Date.now() })); setPage(null); }} />}
      {page === "contanti" && <AmountPage label="Contanti da cui partire" cents={ledger.initialCashCents} onSave={(c) => { update((l) => ({ ...l, initialCashCents: c, initialCashUpdatedAt: Date.now() })); setPage(null); }} />}
      {page === "help" && <HelpPage />}
      {page === "privacy" && <PrivacyPage />}
    </Sheet>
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
    <form onSubmit={save} className="pt-1">
      <label className="block text-sm text-[var(--dim)]" htmlFor="importo-iniziale">{label}</label>
      <div className="mt-2 flex gap-2">
        <input id="importo-iniziale" className="field flex-1" inputMode="decimal" value={value} onChange={(e) => setValue(e.target.value)} />
        <button type="submit" className="btn-primary">Salva</button>
      </div>
      {msg && <p role="alert" className="mt-2 text-sm text-[var(--expense)]">{msg}</p>}
    </form>
  );
}

function PrivacyPage() {
  return (
    <div className="space-y-3 pb-2 text-[15px] leading-relaxed">
      <p>Cashflo è un'app open source: tutto il codice è pubblico e chiunque può verificarlo.</p>
      <p>Non esiste un server di Cashflo. I movimenti restano su questo dispositivo oppure, se colleghi GitHub, vengono salvati direttamente nella tua repo privata, che puoi vedere solo tu.</p>
      <p>Nessun dato viene raccolto, analizzato o condiviso. Non ci sono account, pubblicità né sistemi di tracciamento.</p>
      <p>Il token di GitHub resta salvato solo sul dispositivo e serve unicamente a leggere e scrivere il file dei tuoi dati.</p>
      <p className="text-[var(--dim)]">Per cancellare tutto basta eliminare i dati del sito dal browser e, se l'hai creata, la repo dei dati su GitHub.</p>
    </div>
  );
}

const HELP: [string, string][] = [
  ["Conto", "I movimenti digitali. Tocca Aggiungi movimento per un'entrata o un'uscita."],
  ["Abbonamenti", "Le uscite fisse, mensili o annuali, si registrano da sole a ogni scadenza. Nel grafico la linea tratteggiata è il saldo previsto."],
  ["Contanti", "Prelievo sposta soldi dal conto ai contanti, Versamento li riporta sul conto. Il totale non cambia."],
  ["Budget", "Dai un nome e una cifra, per esempio Regali 50 €. Le uscite con quella categoria la consumano: vedi quanto resta o di quanto sfori. Tocca il budget per vedere le spese o aggiungerne una."],
  ["Storico", "Tocca un anno, poi un mese. Tocca un movimento per modificarlo o eliminarlo."],
  ["Importi", "L'occhio nasconde o mostra le cifre."],
  ["Sincronizzazione", "Con GitHub collegato i dati si sincronizzano da soli all'apertura e ogni pochi minuti, oppure da Sincronizza ora."],
  ["Sul computer", "Tasti 1, 2 e 3 per le sezioni, N per un nuovo movimento, / per cercare, H per nascondere gli importi."],
];

function HelpPage() {
  return (
    <dl className="space-y-3 pb-2 text-[15px]">
      {HELP.map(([k, v]) => (
        <div key={k}>
          <dt className="font-semibold">{k}</dt>
          <dd className="text-[var(--dim)]">{v}</dd>
        </div>
      ))}
    </dl>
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
  const [repo, setRepo] = useState(config?.repo ?? DEFAULT_REPO);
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
    const cfg: SyncConfig = { owner: owner.trim(), repo: repo.trim(), token: token.trim(), branch: DEFAULT_BRANCH, path: DEFAULT_PATH };
    if (!cfg.owner || !cfg.repo || !cfg.token) return setMsg("Compila tutti e tre i campi.");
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
    <Section title="Sincronizzazione con GitHub" icon={<Cloud size={15} aria-hidden />}>
      <p className="text-sm text-[var(--dim)]">
        Ora i dati sono solo su questo dispositivo. Collega una repo privata di GitHub per averli ovunque.
      </p>
      <ol className="mt-3 list-decimal space-y-1 pl-5 text-sm">
        <li>
          Se non ce l'hai, crea la{" "}
          <a className="underline" href={`https://github.com/new?name=${encodeURIComponent(repo || "cashflo-dati")}&visibility=private&description=${encodeURIComponent("I miei dati di Cashflo")}`} target="_blank" rel="noreferrer">
            repo privata dei dati
          </a>{" "}
          (lascia <i>Private</i> e attiva <i>Add README</i>).
        </li>
        <li>
          Crea un token su{" "}
          <a className="underline" href={`https://github.com/settings/personal-access-tokens/new?${new URLSearchParams({ name: `Cashflo ${new Date().toISOString().slice(0, 10)}`, description: "Dati dell'app Cashflo", expires_in: "365", contents: "write", ...(owner.trim() ? { target_name: owner.trim() } : {}) })}`} target="_blank" rel="noreferrer">
            github.com › Fine-grained token
          </a>
          .
        </li>
        <li>In «Repository access» scegli <i>Only select repositories</i> e seleziona solo <b>{repo || "cashflo-dati"}</b>.</li>
        <li>In «Permissions › Repository permissions» imposta <b>Contents: Read and write</b>.</li>
        <li>Premi <i>Generate token</i>, copia il token con l'icona di copia e incollalo qui sotto.</li>
      </ol>
      <form onSubmit={connect} className="mt-4 grid gap-2 sm:grid-cols-2">
        <input className="field" placeholder="Utente GitHub" autoCapitalize="none" autoCorrect="off" value={owner} onChange={(e) => setOwner(e.target.value)} aria-label="Utente GitHub" />
        <input className="field" placeholder="Nome della repo" autoCapitalize="none" autoCorrect="off" value={repo} onChange={(e) => setRepo(e.target.value)} aria-label="Nome della repo" />
        <input className="field sm:col-span-2" type="password" placeholder="Token (github_pat_…)" autoComplete="off" value={token} onChange={(e) => setToken(e.target.value)} aria-label="Token GitHub" />
        <button type="submit" disabled={busy} className="btn-primary sm:col-span-2">{busy ? "Verifico…" : "Collega"}</button>
      </form>
      {msg && <p role="alert" className="mt-2 text-sm text-[var(--expense)]">{msg}</p>}
    </Section>
  );
}
