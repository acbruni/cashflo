import { useCallback, useEffect, useMemo, useState } from "react";
import { ChevronLeft, Cloud, Plus, CloudOff, LoaderCircle, Search, Settings, TriangleAlert } from "lucide-react";
import { RuleForm, TransferForm, type RuleDraft, type TransferDraft } from "./Forms";
import { liveTx } from "./finance";
import { TxRow, type RowActions } from "./History";
import { accountIdOf, accountOf, activeBankAccounts, todayLocal, uid, type Account, type Ledger, type MoneyKind, type Rule, type Tx } from "./ledger";
import { haptic } from "./platform";
import { SETTINGS_TITLE, SettingsView, type SettingsPage } from "./Settings";
import { DEFAULT_CATEGORIES, TxForm, type TxDraft } from "./TxForm";
import { fmtSigned, Sheet } from "./ui";
import { useLedger, type SyncStatus } from "./useLedger";
import { AccountView, CashView, Fab, TABS, type Tab, type ViewProps } from "./Views";

type Section = Tab | "impostazioni";
type Route = { tab: Section; sub: SettingsPage };

const PAGE: Record<Section, { title: string }> = {
  conto: { title: "Conto" },
  contanti: { title: "Contanti" },
  impostazioni: { title: "Impostazioni" },
};

const readRoute = (): Route => {
  const [head = "", sub = "", arg = ""] = location.hash.replace(/^#\/?/, "").split("/");
  if (head === "impostazioni") {
    if (sub === "conto" && arg) return { tab: "impostazioni", sub: `conto/${arg}` as SettingsPage };
    return { tab: "impostazioni", sub: (sub in SETTINGS_TITLE ? sub : null) as SettingsPage };
  }
  return { tab: TABS.find((t) => t.id === head)?.id ?? "conto", sub: null };
};

const settingsTitle = (sub: SettingsPage): string =>
  sub?.startsWith("conto/") ? (SETTINGS_TITLE.conto ?? "") : sub ? (SETTINGS_TITLE[sub] ?? "") : "";
const readTab = () => readRoute().tab;

function syncInfo(status: SyncStatus) {
  return {
    local: { icon: <CloudOff size={17} aria-hidden />, text: "Solo su questo dispositivo", color: "var(--dim)" },
    syncing: { icon: <LoaderCircle size={17} aria-hidden className="animate-spin" />, text: "Sincronizzo…", color: "var(--dim)" },
    synced: { icon: <Cloud size={17} aria-hidden />, text: "Sincronizzato con GitHub", color: "var(--accent)" },
    offline: { icon: <CloudOff size={17} aria-hidden />, text: "Offline", color: "var(--dim)" },
    error: { icon: <TriangleAlert size={17} aria-hidden />, text: "Errore di sincronizzazione", color: "var(--expense)" },
  }[status.state];
}

type Modal =
  | { type: "tx"; editing: Tx | null; kind: MoneyKind; account: Account; accountId?: string }
  | { type: "rule"; editing: Rule | null; accountId?: string }
  | { type: "transfer"; editing: Tx | null; direction: TransferDraft["direction"] }
  | null;

export function App() {
  const { ledger, update, config, setConfig, status, syncNow, deleteAll, monthKey } = useLedger();
  const [route, setRoute] = useState<Route>(readRoute);
  const { tab, sub } = route;
  const [hidden, setHidden] = useState(true);
  const [modal, setModal] = useState<Modal>(null);
  const [query, setQuery] = useState("");
  const [openRow, setOpenRow] = useState<string | null>(null);
  const [focus, setFocus] = useState<string | null>(null);
  const [welcome, setWelcome] = useState(() => {
    try {
      return !config && ledger.transactions.length === 0 && !localStorage.getItem("ees.welcome");
    } catch {
      return false;
    }
  });

  useEffect(() => {
    const onHash = () => setRoute(readRoute());
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);
  const accountCount = activeBankAccounts(ledger).length;
  const pageTitle = tab === "conto" && accountCount > 1 ? "Conti" : PAGE[tab].title;
  useEffect(() => {
    document.title = tab === "conto" && !sub ? "Wallet" : `${sub ? settingsTitle(sub) : pageTitle} · Wallet`;
  }, [tab, sub, pageTitle]);

  const go = useCallback((t: string) => {
    if (`#/${t}` === location.hash) return window.scrollTo({ top: 0, behavior: "smooth" });
    location.hash = `/${t}`;
    window.scrollTo({ top: 0 });
  }, []);

  const closeWelcome = (openSettings: boolean) => {
    try { localStorage.setItem("ees.welcome", "1"); } catch {}
    setWelcome(false);
    if (openSettings) go("impostazioni/github");
  };

  const rows = useMemo(() => liveTx(ledger), [ledger]);
  const usedCategories = useMemo(() => {
    const e = new Set<string>();
    const s = new Set<string>();
    for (const t of rows) {
      if (t.kind === "entrata") e.add(t.category);
      else if (t.kind === "spesa") s.add(t.category);
    }
    for (const r of ledger.rules) if (!r.deleted) (r.kind === "entrata" ? e : s).add(r.category);
    const sort = (x: Set<string>) => [...x].sort((a, b) => a.localeCompare(b, "it"));
    return { entrata: sort(e), spesa: sort(s) };
  }, [rows, ledger.rules]);

  const openAdd = useCallback((kind: MoneyKind = "spesa", account?: Account, accountId?: string) => {
    setModal({
      type: "tx",
      editing: null,
      kind,
      account: account ?? (readTab() === "contanti" ? "contanti" : "conto"),
      accountId,
    });
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (e.metaKey || e.ctrlKey || e.altKey || t.closest("input, textarea, select, [role=dialog]")) return;
      const k = e.key.toLowerCase();
      if (k === "n") { e.preventDefault(); openAdd("spesa"); }
      else if (k === "e") { e.preventDefault(); openAdd("entrata"); }
      else if (k === "/") { e.preventDefault(); go("impostazioni/cerca"); }
      else if (k === "h") setHidden((v) => !v);
      else if (["1", "2"].includes(k)) go(TABS[Number(k) - 1]!.id);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [openAdd, go]);

  const done = (date?: string) => {
    haptic(12);
    if (date) setFocus(`${date.slice(0, 7)}#${Date.now()}`);
    setModal(null);
  };

  const endRule = (l: Ledger, ruleId: string, now: number): Ledger => {
    const today = todayLocal();
    return {
      ...l,
      rules: l.rules.map((r) => (r.id === ruleId ? { ...r, active: false, updatedAt: now } : r)),
      transactions: l.transactions.map((t) => (t.ruleId === ruleId && t.date > today && !t.deleted ? { ...t, deleted: true, updatedAt: now } : t)),
    };
  };

  const saveTx = (d: TxDraft, editing: Tx | null) => {
    const now = Date.now();
    if (editing) {
      update((l) => ({
        ...l,
        transactions: l.transactions.map((t) =>
          t.id === editing.id
            ? { ...t, kind: d.kind, account: d.account, accountId: d.accountId, amountCents: d.amountCents, category: d.category, date: d.date, note: d.note, updatedAt: now }
            : t,
        ),
      }));
    } else if (d.recurring) {
      update((l) => ({
        ...l,
        rules: [
          ...l.rules,
          {
            id: uid(),
            kind: d.kind,
            account: d.account,
            accountId: d.accountId,
            every: "mese",
            amountCents: d.amountCents,
            category: d.category,
            note: d.note,
            day: Number(d.date.slice(8, 10)) || 1,
            startMonth: d.date.slice(0, 7),
            active: true,
            updatedAt: now,
          },
        ],
      }));
    } else {
      update((l) => ({
        ...l,
        transactions: [
          ...l.transactions,
          {
            id: uid(),
            kind: d.kind,
            account: d.account,
            accountId: d.accountId,
            amountCents: d.amountCents,
            category: d.category,
            date: d.date,
            note: d.note,
            ruleId: null,
            recurrenceMonth: null,
            updatedAt: now,
          },
        ],
      }));
    }
    done(d.date);
  };

  const saveRule = (d: RuleDraft, editing: Rule | null, accountId?: string) => {
    const now = Date.now();
    const day = Number(d.date.slice(8, 10)) || 1;
    const fields = { kind: d.kind, every: d.every, amountCents: d.amountCents, category: d.category, note: d.name, day, startMonth: d.date.slice(0, 7) };
    if (editing) {
      const today = todayLocal();
      update((l) => ({
        ...l,
        rules: l.rules.map((r) => (r.id === editing.id ? { ...r, ...fields, active: true, updatedAt: now } : r)),
        transactions: l.transactions.map((t) => {
          if (t.ruleId !== editing.id || t.deleted || t.date <= today) return t;
          const [y = 1970, m = 1] = t.date.split("-").map(Number);
          const dd = Math.min(day, new Date(y, m, 0).getDate());
          return { ...t, kind: d.kind, amountCents: d.amountCents, category: d.category, note: d.name, date: `${t.date.slice(0, 7)}-${String(dd).padStart(2, "0")}`, updatedAt: now };
        }),
      }));
    } else {
      update((l) => ({
        ...l,
        rules: [...l.rules, { id: uid(), account: "conto", accountId: accountId ?? activeBankAccounts(l)[0]!.id, active: true, updatedAt: now, ...fields }],
      }));
    }
    done();
  };

  const saveTransfer = (d: TransferDraft, editing: Tx | null) => {
    const now = Date.now();
    const fields = {
      kind: "trasferimento" as const,
      account: (d.direction === "prelievo" ? "contanti" : "conto") as Account,
      accountId: editing ? accountIdOf(editing) : undefined,
      amountCents: d.amountCents,
      category: d.direction === "prelievo" ? "Prelievo" : "Versamento",
      date: d.date,
      note: d.note,
      updatedAt: now,
    };
    update((l) => ({
      ...l,
      transactions: editing
        ? l.transactions.map((t) => (t.id === editing.id ? { ...t, ...fields } : t))
        : [...l.transactions, { id: uid(), ruleId: null, recurrenceMonth: null, ...fields }],
    }));
    done(d.date);
  };

  const deleteRule = (ruleId: string) => {
    const now = Date.now();
    update((l) => ({
      ...l,
      rules: l.rules.map((r) => (r.id === ruleId ? { ...r, active: false, deleted: true, updatedAt: now } : r)),
      transactions: l.transactions.map((t) => (t.ruleId === ruleId && !t.deleted ? { ...t, deleted: true, updatedAt: now } : t)),
    }));
    haptic(12);
  };

  const actions: RowActions = {
    onEdit: (tx) =>
      setModal(
        tx.kind === "trasferimento"
          ? { type: "transfer", editing: tx, direction: accountOf(tx) === "conto" ? "versamento" : "prelievo" }
          : { type: "tx", editing: tx, kind: tx.kind, account: accountOf(tx), accountId: accountIdOf(tx) },
      ),
    onDelete: (tx) => {
      update((l) => ({ ...l, transactions: l.transactions.map((t) => (t.id === tx.id ? { ...t, deleted: true, updatedAt: Date.now() } : t)) }));
      haptic(12);
    },
    onDeleteRule: (id) => deleteRule(id),
    activeRule: (id) => !!ledger.rules.find((r) => r.id === id && r.active && !r.deleted),
  };

  const viewProps: ViewProps = {
    ledger,
    hidden,
    setHidden,
    monthKey,
    actions,
    focusMonth: focus,
    go,
    onAdd: (kind, account, accountId) => openAdd(kind, account, accountId),
    onRule: (rule, accountId) => setModal({ type: "rule", editing: rule, accountId }),
    onTransfer: (direction) => setModal({ type: "transfer", editing: null, direction }),
    onSettings: () => go("impostazioni"),
  };

  const searchResults = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return [];
    return rows
      .filter((t) =>
        `${t.category} ${t.note} ${t.date} ${accountOf(t)} ${activeBankAccounts(ledger).find((a) => a.id === accountIdOf(t))?.name ?? ""}`
          .toLowerCase()
          .includes(q),
      )
      .sort((a, b) => b.date.localeCompare(a.date))
      .slice(0, 150);
  }, [rows, query]);

  const sync = syncInfo(status);
  const onSync = () => (config ? void syncNow() : go("impostazioni/github"));
  const fab =
    tab === "impostazioni"
      ? null
      : tab === "contanti"
        ? <Fab label="Nuovo movimento" onClick={() => openAdd("spesa", "contanti")} />
        : <Fab label="Nuovo movimento" onClick={() => openAdd("spesa", "conto")} />;

  return (
    <div className="app min-h-[100lvh] text-[var(--text)]">
      <div className="header-fade pointer-events-none fixed inset-x-0 top-0 z-20 h-[calc(env(safe-area-inset-top)+4.75rem)]" aria-hidden />
      <header className="appbar sticky top-[max(0.5rem,env(safe-area-inset-top))] z-30 mx-3 mt-[max(0.5rem,env(safe-area-inset-top))] flex items-center gap-2 sm:mx-auto sm:max-w-xl lg:max-w-6xl lg:gap-3">
        <a href="#/conto" onClick={(e) => { e.preventDefault(); go("conto"); }} aria-label="Wallet" className="brand logo-bubble flex h-[3.6rem] w-[3.6rem] shrink-0 items-center justify-center rounded-full">
          <picture>
            <source srcSet="./logo-dark.png" media="(prefers-color-scheme: dark)" />
            <img src="./logo.png" alt="" className="h-11 w-11 rounded-full" />
          </picture>
        </a>
        <div className="topbar flex min-w-0 flex-1 items-center gap-1 rounded-full p-1.5 lg:grid lg:grid-cols-[1fr_auto_1fr] lg:pl-5">
          <span className="brand-name hidden text-[18px] font-semibold tracking-tight lg:block">Wallet</span>
          <nav aria-label="Sezioni" className="top-nav flex min-w-0 flex-1 items-center justify-between gap-0.5 lg:flex-none lg:justify-center lg:gap-1">
            {[...TABS.map((t) => ({ id: t.id as Section, label: t.label, icon: t.icon })), { id: "impostazioni" as Section, label: "Impostazioni", icon: (n: number) => <Settings size={n} aria-hidden /> }].map((t) => (
              <a
                key={t.id}
                href={`#/${t.id}`}
                onClick={(e) => { e.preventDefault(); haptic(6); go(t.id); }}
                aria-current={tab === t.id ? "page" : undefined}
                className="nav-tab"
              >
                <span className="nav-icon relative">
                    {t.icon(20)}
                    {t.id === "impostazioni" && status.state === "error" && <span aria-hidden className="absolute -right-1 -top-0.5 h-2 w-2 rounded-full bg-[var(--expense)]" />}
                </span>
                <span className="nav-label">{t.label}</span>
              </a>
            ))}
          </nav>
          <button
            type="button"
            onClick={onSync}
            aria-label={sync.text}
            title={status.state === "error" ? status.message : sync.text}
            className="icon-btn hidden h-10 w-10 shrink-0 items-center justify-center justify-self-end rounded-full lg:flex"
            style={{ color: sync.color }}
          >
            {sync.icon}
          </button>
        </div>
      </header>

      <main className="mx-auto w-full max-w-6xl px-4 pb-[calc(env(safe-area-inset-bottom)+3rem)] pt-5 lg:px-8 lg:pb-12 lg:pt-6">
        <div className="page-head mb-4 px-1 text-center">
          <div className="min-w-0">
            {sub && (
              <a href="#/impostazioni" onClick={(e) => { e.preventDefault(); history.length > 1 ? history.back() : go("impostazioni"); }} className="mb-1 flex items-center text-left text-[16px] text-[var(--accent)]">
                <ChevronLeft size={20} aria-hidden /> Impostazioni
              </a>
            )}
            <h1 className="font-display text-[30px] font-bold leading-tight tracking-tight">
              {sub ? settingsTitle(sub) : pageTitle}
            </h1>
          </div>
        </div>

        <div key={`${tab}/${sub ?? ""}`} className="view">
                    {tab === "conto" && <AccountView {...viewProps} />}
          {tab === "contanti" && <CashView {...viewProps} />}
          {tab === "impostazioni" && sub !== "cerca" && (
            <SettingsView
              page={sub}
              open={(p) => go(p ? `impostazioni/${p}` : "impostazioni")}
              ledger={ledger}
              update={update}
              config={config}
              setConfig={setConfig}
              status={status}
              syncNow={() => void syncNow()}
              onDeleteAll={deleteAll}
              hidden={hidden}
            />
          )}
          {tab === "impostazioni" && sub === "cerca" && (
            <div className="mx-auto max-w-2xl">
              <label className="relative block">
                <span className="sr-only">Cerca in tutti i movimenti</span>
                <Search size={17} aria-hidden className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--dim)]" />
                <input
                  autoFocus
                  type="search"
                  enterKeyHint="search"
                  placeholder="Categoria, nota o data"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  className="field !rounded-full !pl-10"
                />
              </label>
              {query.trim() !== "" && searchResults.length === 0 && <p className="mt-6 text-center text-sm text-[var(--dim)]">Nessun movimento trovato.</p>}
              {searchResults.length > 0 && (
                <>
                  <p className="mt-3 px-1 text-xs text-[var(--dim)]">
                    {searchResults.length} risultati · {fmtSigned(searchResults.reduce((s, t) => s + (t.kind === "entrata" ? t.amountCents : t.kind === "spesa" ? -t.amountCents : 0), 0), hidden)}
                  </p>
                  <ul className="card mt-2 divide-y divide-[var(--border)]">
                    {searchResults.map((tx) => (
                      <TxRow
                        key={tx.id}
                        tx={tx}
                        scope="tutto"
                        hidden={hidden}
                        showMonth
                        open={openRow === tx.id}
                        onToggle={() => setOpenRow((c) => (c === tx.id ? null : tx.id))}
                        actions={actions}
                      />
                    ))}
                  </ul>
                </>
              )}
            </div>
          )}
        </div>
      </main>

      {fab}


      {welcome && (
        <Sheet title="Benvenuto in Wallet" onClose={() => closeWelcome(false)}>
          <div className="pb-2 pt-1 text-[15px]">
            <img src="./apple-touch-icon.png" alt="" className="mx-auto h-16 w-16 rounded-[16px]" />
            <p className="mt-4 text-center font-semibold">Dove salvare i movimenti?</p>
            <button type="button" onClick={() => closeWelcome(false)} className="mt-2 flex w-full items-start gap-3 rounded-2xl bg-[var(--bg)] p-4 text-left">
              <CloudOff size={20} aria-hidden className="mt-0.5 shrink-0 text-[var(--dim)]" />
              <span>
                <span className="block font-semibold">Solo su questo dispositivo</span>
              </span>
            </button>
            <button type="button" onClick={() => closeWelcome(true)} className="mt-2 flex w-full items-start gap-3 rounded-2xl bg-[var(--accent-soft)] p-4 text-left">
              <Cloud size={20} aria-hidden className="mt-0.5 shrink-0 text-[var(--accent)]" />
              <span>
                <span className="block font-semibold">Nella mia repo privata di GitHub</span>
                <span className="block text-sm text-[var(--dim)]">Sincronizzati su tutti i dispositivi</span>
              </span>
            </button>
          </div>
        </Sheet>
      )}

      {modal?.type === "tx" && (
        <TxForm
          editing={modal.editing}
          initialKind={modal.kind}
          initialAccount={modal.account}
          initialAccountId={modal.accountId}
          accounts={activeBankAccounts(ledger)}
          usedCategories={usedCategories}
          onSave={(d) => saveTx(d, modal.editing)}
          onClose={() => setModal(null)}
        />
      )}
      {modal?.type === "rule" && (
        <RuleForm
          editing={modal.editing}
          accountName={
            activeBankAccounts(ledger).length > 1
              ? activeBankAccounts(ledger).find((a) => a.id === (modal.accountId ?? (modal.editing ? accountIdOf(modal.editing) : undefined)))?.name
              : undefined
          }
          usedCategories={usedCategories}
          onSave={(d) => saveRule(d, modal.editing, modal.accountId)}
          onDelete={modal.editing ? () => { deleteRule(modal.editing!.id); done(); } : null}
          onClose={() => setModal(null)}
        />
      )}
      {modal?.type === "transfer" && (
        <TransferForm editing={modal.editing} initialDirection={modal.direction} onSave={(d) => saveTransfer(d, modal.editing)} onClose={() => setModal(null)} />
      )}

    </div>
  );
}
