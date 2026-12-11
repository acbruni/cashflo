import { useMemo, useRef, useState, type FormEvent, type ReactNode } from "react";
import qrcode from "qrcode-generator";
import {
  Banknote,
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
  LogOut,
  QrCode,
  RefreshCw,
  Repeat,
  Search,
  ShieldCheck,
  Smartphone,
  Target,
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
}: {
  icon: ReactNode;
  label: string;
  value?: ReactNode;
  onClick?: () => void;
  href?: string;
  chevron?: boolean;
}) {
  const inner = (
    <>
      <span className="settings-icon flex h-[30px] w-[30px] shrink-0 items-center justify-center rounded-[9px] text-white" aria-hidden>
        {icon}
      </span>
      <span className="settings-label flex min-h-[54px] min-w-0 flex-1 items-center gap-3 pr-4">
        <span className="min-w-0 flex-1 truncate text-[16px]">{label}</span>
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

export type SettingsPage = null | "github" | "conto" | "contanti" | "aiuto" | "privacy" | "cerca";
type Page = SettingsPage;
export const SETTINGS_TITLE: Record<Exclude<SettingsPage, null>, string> = {
  github: "Account GitHub",
  conto: "Saldo iniziale",
  contanti: "Contanti iniziali",
  aiuto: "Come si usa",
  privacy: "Privacy",
  cerca: "Cerca",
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
  hidden: boolean;
}) {
  const setPage = open;
  const [msg, setMsg] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);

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
            <Row icon={<Landmark size={17} />} label="Conto" value={fmt(ledger.initialBalanceCents, hidden)} onClick={() => setPage("conto")} />
            <Row icon={<Banknote size={17} />} label="Contanti" value={fmt(ledger.initialCashCents, hidden)} onClick={() => setPage("contanti")} />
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
          <p className="mt-8 text-center text-[12px] text-[var(--dim)]">Wallet · open source</p>
        </div>
      )}
      {page === "github" && <SyncSection config={config} setConfig={setConfig} status={status} syncNow={syncNow} />}
      {page === "conto" && <AmountPage label="Saldo del conto da cui partire" cents={ledger.initialBalanceCents} onSave={(c) => { update((l) => ({ ...l, initialBalanceCents: c, initialBalanceUpdatedAt: Date.now() })); setPage(null); }} />}
      {page === "contanti" && <AmountPage label="Contanti da cui partire" cents={ledger.initialCashCents} onSave={(c) => { update((l) => ({ ...l, initialCashCents: c, initialCashUpdatedAt: Date.now() })); setPage(null); }} />}
      {page === "aiuto" && <HelpPage />}
      {page === "privacy" && <PrivacyPage />}
    </div>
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
          className="font-display min-w-0 max-w-full bg-transparent text-right text-[44px] font-bold outline-none"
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
  [<Cloud size={17} />, "Sincronizzazione facoltativa", "Se colleghi GitHub, i dati vengono scritti direttamente nella tua repository privata, senza passare da altri servizi. Solo tu puoi vederla."],
  [<KeyRound size={17} />, "Il tuo token", "Il token di GitHub resta salvato solo su questo dispositivo e può accedere unicamente alla repository dei dati che hai scelto. Puoi revocarlo in qualsiasi momento dalle impostazioni di GitHub."],
  [<EyeOff size={17} />, "Nessun tracciamento", "Niente pubblicità, statistiche o cookie di profilazione. Wallet non raccoglie, non vende e non condivide alcuna informazione."],
  [<Globe size={17} />, "Ospitata su GitHub Pages", "Come per qualsiasi sito, GitHub può registrare dati tecnici di accesso, come l'indirizzo IP, secondo la propria informativa sulla privacy."],
  [<Trash2 size={17} />, "Cancellare tutto", "Elimina i dati del sito dalle impostazioni del browser e, se l'hai creata, la repository dei dati su GitHub."],
];

function PrivacyPage() {
  return (
    <div>
      <InfoHeader icon={<ShieldCheck size={28} />} title="I tuoi dati restano tuoi" text="Wallet è pensata per funzionare senza raccogliere nulla su di te." />
      <InfoList items={PRIVACY} />
    </div>
  );
}

const HELP: [ReactNode, string, string][] = [
  [<Landmark size={17} />, "Conto", "Registra entrate e uscite con Aggiungi movimento."],
  [<Repeat size={17} />, "Abbonamenti", "Netflix, affitto, palestra: aggiungili una volta con + e si registrano da soli ogni mese."],
  [<Banknote size={17} />, "Contanti", "Segna i contanti che ricevi e quelli che spendi, separati dal conto."],
  [<Target size={17} />, "Budget", "Scegli un nome e una cifra, poi aggiungi le spese: vedi subito quanto ti resta."],
  [<History size={17} />, "Storico", "Tocca un anno e poi un mese. Tocca un movimento per modificarlo o eliminarlo."],
  [<EyeOff size={17} />, "Nascondi gli importi", "Tocca l'occhio per mostrare o nascondere le cifre."],
  [<Cloud size={17} />, "Su tutti i dispositivi", "Collega GitHub da Account GitHub per ritrovare gli stessi dati ovunque."],
  [<Keyboard size={17} />, "Sul computer", "1, 2 e 3 cambiano sezione, N aggiunge un movimento, / cerca, H nasconde gli importi."],
];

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
      <InfoHeader icon={<CircleHelp size={28} />} title="Wallet in un minuto" text="Tutto quello che serve per iniziare, in poche righe." />
      <InfoList items={HELP} />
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
          <a className="underline" href={`https://github.com/new?name=${encodeURIComponent(repo || "wallet-dati")}&visibility=private&description=${encodeURIComponent("I miei dati di Wallet")}`} target="_blank" rel="noreferrer">
            repo privata dei dati
          </a>{" "}
          (lascia <i>Private</i> e attiva <i>Add README</i>).
        </li>
        <li>
          Crea un token su{" "}
          <a className="underline" href={`https://github.com/settings/personal-access-tokens/new?${new URLSearchParams({ name: `Wallet ${new Date().toISOString().slice(0, 10)}`, description: "Dati dell'app Wallet", expires_in: "365", contents: "write", ...(owner.trim() ? { target_name: owner.trim() } : {}) })}`} target="_blank" rel="noreferrer">
            github.com › Fine-grained token
          </a>
          .
        </li>
        <li>In «Repository access» scegli <i>Only select repositories</i> e seleziona solo <b>{repo || "wallet-dati"}</b>.</li>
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
