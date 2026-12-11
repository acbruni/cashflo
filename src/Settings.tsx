import { useMemo, useRef, useState, type FormEvent, type ReactNode } from "react";
import qrcode from "qrcode-generator";
import {
  Check,
  Cloud,
  Copy,
  Download,
  ExternalLink,
  FileJson,
  LogOut,
  QrCode,
  RefreshCw,
  Repeat,
  Settings,
  Upload,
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
    "Data;Tipo;Categoria;Importo (€);Nota",
    ...rows.map((t) =>
      [t.date, t.kind === "entrata" ? "Entrata" : "Spesa", cell(t.category), (t.amountCents / 100).toFixed(2).replace(".", ","), cell(t.note)].join(";"),
    ),
  ];
  return { filename: `entrate-e-spese-${new Date().toISOString().slice(0, 10)}.csv`, content: "﻿" + lines.join("\r\n"), mime: "text/csv;charset=utf-8" };
}

function Section({ title, icon, children }: { title: string; icon: ReactNode; children: ReactNode }) {
  return (
    <section className="mt-5 first:mt-1">
      <h3 className="flex items-center gap-2 text-sm font-semibold uppercase tracking-wide text-[var(--dim)]">
        {icon}
        {title}
      </h3>
      <div className="mt-2 rounded-2xl bg-[var(--bg)] p-4">{children}</div>
    </section>
  );
}

export function SettingsSheet({
  ledger,
  update,
  config,
  setConfig,
  status,
  syncNow,
  onClose,
  hidden,
}: {
  ledger: Ledger;
  update: (fn: (l: Ledger) => Ledger) => void;
  config: SyncConfig | null;
  setConfig: (c: SyncConfig | null) => void;
  status: SyncStatus;
  syncNow: () => void;
  onClose: () => void;
  hidden: boolean;
}) {
  return (
    <Sheet title="Impostazioni" icon={<Settings size={18} aria-hidden />} onClose={onClose} wide>
      <SyncSection config={config} setConfig={setConfig} status={status} syncNow={syncNow} />
      <BalanceSection ledger={ledger} update={update} hidden={hidden} />
      <RulesSection ledger={ledger} update={update} hidden={hidden} />
      <DataSection ledger={ledger} update={update} />
      <p className="mt-6 text-center text-xs text-[var(--dim)]">
        Entrate e Spese · i dati restano sul dispositivo e, se collegata, nella tua repo GitHub.
      </p>
    </Sheet>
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
        Ora i dati sono salvati solo su questo dispositivo. Collega una tua repo privata di GitHub (gratis) per salvarli lì e ritrovarli su iPhone, iPad e Mac. Solo tu potrai vederli.
      </p>
      <ol className="mt-3 list-decimal space-y-1 pl-5 text-sm">
        <li>
          Se non ce l'hai, crea la{" "}
          <a className="underline" href={`https://github.com/new?name=${encodeURIComponent(repo || "entrate-e-spese-dati")}&visibility=private&description=${encodeURIComponent("I miei dati di Entrate e Spese")}`} target="_blank" rel="noreferrer">
            repo privata dei dati
          </a>{" "}
          (lascia <i>Private</i> e attiva <i>Add README</i>).
        </li>
        <li>
          Crea un token su{" "}
          <a className="underline" href={`https://github.com/settings/personal-access-tokens/new?${new URLSearchParams({ name: `Entrate e Spese ${new Date().toISOString().slice(0, 10)}`, description: "Dati dell'app Entrate e Spese", expires_in: "365", contents: "write", ...(owner.trim() ? { target_name: owner.trim() } : {}) })}`} target="_blank" rel="noreferrer">
            github.com › Fine-grained token
          </a>
          .
        </li>
        <li>In «Repository access» scegli <i>Only select repositories</i> e seleziona solo <b>{repo || "entrate-e-spese-dati"}</b>.</li>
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

function BalanceSection({ ledger, update, hidden }: { ledger: Ledger; update: (fn: (l: Ledger) => Ledger) => void; hidden: boolean }) {
  const [value, setValue] = useState(centsToInput(ledger.initialBalanceCents));
  const [msg, setMsg] = useState("");
  const save = (e: FormEvent) => {
    e.preventDefault();
    const cents = parseAmountToCents(value, true);
    if (cents === null) return setMsg("Importo non valido, per esempio 1.250,00 (può essere negativo).");
    update((l) => ({ ...l, initialBalanceCents: cents, initialBalanceUpdatedAt: Date.now() }));
    setMsg("Saldo iniziale salvato.");
  };
  return (
    <Section title="Saldo iniziale" icon={<span aria-hidden>€</span>}>
      <p className="text-sm text-[var(--dim)]">Il punto di partenza da cui si calcola il saldo totale. Attuale: {fmt(ledger.initialBalanceCents, hidden)}</p>
      <form onSubmit={save} className="mt-3 flex gap-2">
        <input className="field flex-1" inputMode="decimal" value={value} onChange={(e) => setValue(e.target.value)} aria-label="Saldo iniziale in euro" />
        <button type="submit" className="btn-primary">Salva</button>
      </form>
      {msg && <p role="status" className="mt-2 text-sm">{msg}</p>}
    </Section>
  );
}

function RulesSection({ ledger, update, hidden }: { ledger: Ledger; update: (fn: (l: Ledger) => Ledger) => void; hidden: boolean }) {
  const rules = ledger.rules.filter((r) => r.active && !r.deleted);
  return (
    <Section title="Voci ricorrenti" icon={<Repeat size={15} aria-hidden />}>
      {rules.length === 0 ? (
        <p className="text-sm text-[var(--dim)]">Nessuna voce mensile attiva. Attiva «Ripeti ogni mese» quando aggiungi una voce.</p>
      ) : (
        <ul className="divide-y divide-[var(--border)]">
          {rules.map((r) => (
            <li key={r.id} className="flex items-center gap-3 py-2">
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-medium">{r.category}{r.note ? ` · ${r.note}` : ""}</span>
                <span className="block text-xs text-[var(--dim)]">Il giorno {r.day} di ogni mese</span>
              </span>
              <span className="shrink-0 text-sm font-semibold" style={{ color: r.kind === "entrata" ? "var(--accent)" : "var(--expense)" }}>
                {r.kind === "entrata" ? "+" : "−"}{fmt(r.amountCents, hidden)}
              </span>
              <button
                type="button"
                className="btn !px-2.5 !py-1 text-xs"
                onClick={() => update((l) => ({ ...l, rules: l.rules.map((x) => (x.id === r.id ? { ...x, active: false, updatedAt: Date.now() } : x)) }))}
              >
                Ferma
              </button>
            </li>
          ))}
        </ul>
      )}
    </Section>
  );
}

function DataSection({ ledger, update }: { ledger: Ledger; update: (fn: (l: Ledger) => Ledger) => void }) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [msg, setMsg] = useState("");

  const onFile = async (file: File) => {
    try {
      const text = await file.text();
      if (/\.json$/i.test(file.name) || text.trim().startsWith("{")) {
        const incoming = parseLedger(JSON.parse(text));
        update((l) => mergeLedgers(l, incoming));
        setMsg(`Importate ${incoming.transactions.length} voci e ${incoming.rules.length} ricorrenze.`);
      } else {
        const txs = parseCsv(text);
        if (txs.length === 0) throw new Error("Nessuna voce trovata nel CSV");
        update((l) => ({ ...l, transactions: [...l.transactions, ...txs] }));
        setMsg(`Importate ${txs.length} voci dal CSV.`);
      }
    } catch (e) {
      setMsg(`Importazione non riuscita: ${e instanceof Error ? e.message : "file non valido"}.`);
    }
  };

  return (
    <Section title="Dati" icon={<FileJson size={15} aria-hidden />}>
      <div className="flex flex-wrap gap-2">
        <button type="button" className="btn" onClick={() => void shareOrDownload(buildCsv(ledger))}>
          <Download size={15} aria-hidden /> Esporta CSV
        </button>
        <button
          type="button"
          className="btn"
          onClick={() =>
            void shareOrDownload({
              filename: `entrate-e-spese-backup-${new Date().toISOString().slice(0, 10)}.json`,
              content: serializeLedger(ledger),
              mime: "application/json",
            })
          }
        >
          <FileJson size={15} aria-hidden /> Backup completo (JSON)
        </button>
        <button type="button" className="btn" onClick={() => fileRef.current?.click()}>
          <Upload size={15} aria-hidden /> Importa CSV o backup
        </button>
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
      </div>
      <p className="mt-2 text-xs text-[var(--dim)]">
        L'importazione aggiunge le voci a quelle esistenti. Accetta il CSV esportato dall'app e il backup JSON (anche quello della vecchia versione).
      </p>
      {msg && <p role="status" className="mt-2 text-sm">{msg}</p>}
    </Section>
  );
}
