import { useCallback, useEffect, useMemo, useState } from "react";
import { Cloud, CloudOff, LoaderCircle, RefreshCw, Search, Settings, TriangleAlert, X } from "lucide-react";
import { BudgetForm, RuleForm, TransferForm, type BudgetDraft, type RuleDraft, type TransferDraft } from "./Forms";
import { liveBudgets, liveTx } from "./finance";
import { TxRow, type RowActions } from "./History";
import { accountOf, ALL_EXPENSES, todayLocal, uid, type Account, type Budget, type Ledger, type MoneyKind, type Rule, type Tx } from "./ledger";
import { haptic } from "./platform";
import { SettingsSheet } from "./Settings";
import { DEFAULT_CATEGORIES, TxForm, type TxDraft } from "./TxForm";
import { fmtSigned, Sheet } from "./ui";
import { useLedger, type SyncStatus } from "./useLedger";
import { AccountView, BudgetView, CashView, Fab, TABS, type Tab, type ViewProps } from "./Views";

const PAGE: Record<Tab, { title: string; subtitle: string }> = {
  conto: { title: "Conto", subtitle: "Movimenti digitali, abbonamenti e previsioni" },
  contanti: { title: "Contanti", subtitle: "Il denaro liquido, separato dal conto" },
  budget: { title: "Budget", subtitle: "Quanto vuoi spendere, e se ci stai dentro" },
};

const readTab = (): Tab => {
  const h = location.hash.replace(/^#\/?/, "");
  return TABS.find((t) => t.id === h)?.id ?? "conto";
};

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
  | { type: "tx"; editing: Tx | null; kind: MoneyKind; account: Account; category?: string }
  | { type: "rule"; editing: Rule | null }
  | { type: "transfer"; editing: Tx | null; direction: TransferDraft["direction"] }
  | { type: "budget"; editing: Budget | null }
  | null;

export function App() {
  const { ledger, update, config, setConfig, status, syncNow, monthKey } = useLedger();
  const [tab, setTab] = useState<Tab>(readTab);
  const [hidden, setHidden] = useState(true);
  const [modal, setModal] = useState<Modal>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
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
    const onHash = () => setTab(readTab());
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);
  useEffect(() => {
    document.title = tab === "conto" ? "Cashflo" : `${PAGE[tab].title} · Cashflo`;
  }, [tab]);

  const go = useCallback((t: Tab) => {
    if (t === readTab()) return window.scrollTo({ top: 0, behavior: "smooth" });
    location.hash = `/${t}`;
    window.scrollTo({ top: 0 });
  }, []);

  const closeWelcome = (openSettings: boolean) => {
    try { localStorage.setItem("ees.welcome", "1"); } catch {}
    setWelcome(false);
    if (openSettings) setSettingsOpen(true);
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
    for (const b of ledger.budgets) if (!b.deleted && b.category !== ALL_EXPENSES) s.add(b.category);
    const sort = (x: Set<string>) => [...x].sort((a, b) => a.localeCompare(b, "it"));
    return { entrata: sort(e), spesa: sort(s) };
  }, [rows, ledger.rules, ledger.budgets]);

  const openAdd = useCallback((kind: MoneyKind = "spesa", account?: Account) => {
    setModal({ type: "tx", editing: null, kind, account: account ?? (readTab() === "contanti" ? "contanti" : "conto") });
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (e.metaKey || e.ctrlKey || e.altKey || t.closest("input, textarea, select, [role=dialog]")) return;
      const k = e.key.toLowerCase();
      if (k === "n") { e.preventDefault(); openAdd("spesa"); }
      else if (k === "e") { e.preventDefault(); openAdd("entrata"); }
      else if (k === "/") { e.preventDefault(); setSearchOpen(true); }
      else if (k === "h") setHidden((v) => !v);
      else if (["1", "2", "3"].includes(k)) go(TABS[Number(k) - 1]!.id);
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
          t.id === editing.id ? { ...t, kind: d.kind, account: d.account, amountCents: d.amountCents, category: d.category, date: d.date, note: d.note, updatedAt: now } : t,
        ),
      }));
    } else if (d.recurring) {
      update((l) => ({
        ...l,
        rules: [...l.rules, { id: uid(), kind: d.kind, account: d.account, every: "mese", amountCents: d.amountCents, category: d.category, note: d.note, day: Number(d.date.slice(8, 10)) || 1, startMonth: d.date.slice(0, 7), active: true, updatedAt: now }],
      }));
    } else {
      update((l) => ({
        ...l,
        transactions: [...l.transactions, { id: uid(), kind: d.kind, account: d.account, amountCents: d.amountCents, category: d.category, date: d.date, note: d.note, ruleId: null, recurrenceMonth: null, updatedAt: now }],
      }));
    }
    done(d.date);
  };

  const saveRule = (d: RuleDraft, editing: Rule | null) => {
    const now = Date.now();
    const rule: Rule = {
      id: uid(),
      kind: d.kind,
      account: "conto",
      every: d.every,
      amountCents: d.amountCents,
      category: d.category,
      note: d.name,
      day: Number(d.date.slice(8, 10)) || 1,
      startMonth: d.date.slice(0, 7),
      active: true,
      updatedAt: now,
    };
    update((l) => {
      const base = editing ? endRule(l, editing.id, now) : l;
      return { ...base, rules: [...base.rules, rule] };
    });
    done();
  };

  const saveTransfer = (d: TransferDraft, editing: Tx | null) => {
    const now = Date.now();
    const fields = {
      kind: "trasferimento" as const,
      account: (d.direction === "prelievo" ? "contanti" : "conto") as Account,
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

  const saveBudget = (d: BudgetDraft, editing: Budget | null) => {
    const now = Date.now();
    const fields = { category: d.category, amountCents: d.amountCents, every: d.every, from: d.from, to: d.to, updatedAt: now };
    update((l) => ({
      ...l,
      budgets: editing ? l.budgets.map((b) => (b.id === editing.id ? { ...b, ...fields } : b)) : [...l.budgets, { id: uid(), ...fields }],
    }));
    done();
  };

  const actions: RowActions = {
    onEdit: (tx) =>
      setModal(
        tx.kind === "trasferimento"
          ? { type: "transfer", editing: tx, direction: accountOf(tx) === "conto" ? "versamento" : "prelievo" }
          : { type: "tx", editing: tx, kind: tx.kind, account: accountOf(tx) },
      ),
    onDelete: (tx) => {
      update((l) => ({ ...l, transactions: l.transactions.map((t) => (t.id === tx.id ? { ...t, deleted: true, updatedAt: Date.now() } : t)) }));
      haptic(12);
    },
    onStopRule: (id) => update((l) => endRule(l, id, Date.now())),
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
    onAdd: (kind, account) => openAdd(kind, account),
    onRule: (rule) => setModal({ type: "rule", editing: rule }),
    onTransfer: (direction) => setModal({ type: "transfer", editing: null, direction }),
    onBudget: (b) => setModal({ type: "budget", editing: b }),
    onAddTo: (category) => setModal({ type: "tx", editing: null, kind: "spesa", account: "conto", category }),
    onSettings: () => setSettingsOpen(true),
  };

  const searchResults = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return [];
    return rows
      .filter((t) => `${t.category} ${t.note} ${t.date} ${accountOf(t)}`.toLowerCase().includes(q))
      .sort((a, b) => b.date.localeCompare(a.date))
      .slice(0, 150);
  }, [rows, query]);

  const sync = syncInfo(status);
  const onSync = () => (config ? void syncNow() : setSettingsOpen(true));
  const closeSearch = () => { setSearchOpen(false); setQuery(""); setOpenRow(null); };
  const budgets = liveBudgets(ledger);
  const fab =
    tab === "budget"
      ? budgets.length > 0 ? <Fab label="Nuovo budget" onClick={() => setModal({ type: "budget", editing: null })} /> : null
      : tab === "contanti"
        ? <Fab label="Nuovo movimento" onClick={() => openAdd("spesa", "contanti")} />
        : <Fab label="Nuovo movimento" onClick={() => openAdd("spesa", "conto")} />;

  return (
    <div className="app min-h-[100lvh] text-[var(--text)]">
      <div className="header-fade pointer-events-none fixed inset-x-0 top-0 z-20 h-[env(safe-area-inset-top)] lg:h-[calc(env(safe-area-inset-top)+4.25rem)]" aria-hidden />
      <header className="topbar sticky top-[max(0.5rem,env(safe-area-inset-top))] z-30 mx-3 mt-[max(0.5rem,env(safe-area-inset-top))] hidden items-center gap-2 lg:flex rounded-full py-1.5 pl-2 pr-1.5 lg:mx-auto lg:max-w-6xl">
        <a href="#/conto" onClick={(e) => { e.preventDefault(); go("conto"); }} className="brand flex min-w-0 shrink-0 items-center gap-2.5 rounded-full pr-2">
          <picture className="shrink-0">
            <source srcSet="./logo-dark.png" media="(prefers-color-scheme: dark)" />
            <img src="./logo.png" alt="" className="h-9 w-9 rounded-full shadow-sm" />
          </picture>
          <span className="font-display brand-name truncate text-xl font-semibold">Cashflo</span>
        </a>
                <nav aria-label="Sezioni" className="top-nav mx-auto hidden items-center gap-1 lg:flex">
          {TABS.map((t) => (
            <a
              key={t.id}
              href={`#/${t.id}`}
              onClick={(e) => { e.preventDefault(); go(t.id); }}
              aria-current={tab === t.id ? "page" : undefined}
              className="nav-link flex items-center gap-1.5 rounded-full px-3.5 py-2 text-sm font-medium"
            >
              {t.icon(16)} {t.label}
            </a>
          ))}
        </nav>
        <button type="button" onClick={() => setSearchOpen(true)} className="search-trigger hidden h-9 w-52 items-center gap-2 rounded-full px-3 text-sm text-[var(--dim)] lg:flex">
          <Search size={16} aria-hidden />
          <span className="flex-1 text-left">Cerca movimenti</span>
          <kbd>/</kbd>
        </button>
        <button
          type="button"
          onClick={onSync}
          aria-label={sync.text}
          title={status.state === "error" ? status.message : sync.text}
          className="icon-btn flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--surface-alt)]"
          style={{ color: sync.color }}
        >
          {sync.icon}
        </button>
        <button type="button" aria-label="Impostazioni" onClick={() => setSettingsOpen(true)} className="icon-btn flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--surface-alt)]">
          <Settings size={17} aria-hidden />
        </button>
      </header>

      <main className="mx-auto w-full max-w-6xl px-4 pb-[calc(env(safe-area-inset-bottom)+7rem)] pt-[calc(env(safe-area-inset-top)+1rem)] lg:px-8 lg:pb-12 lg:pt-4">
        <div className="page-head mb-4 flex items-end justify-between gap-3 px-1">
          <div className="min-w-0">
            <p className="page-brand mb-2 flex items-center gap-2 lg:hidden">
              <picture className="shrink-0">
                <source srcSet="./logo-dark.png" media="(prefers-color-scheme: dark)" />
                <img src="./logo.png" alt="" className="h-8 w-8 rounded-full shadow-sm" />
              </picture>
              <span className="font-display text-lg font-semibold">Cashflo</span>
            </p>
            <h1 className="font-display text-[32px] font-semibold leading-tight">{PAGE[tab].title}</h1>
            <p className="text-sm text-[var(--dim)]">{PAGE[tab].subtitle}</p>
          </div>
          {config && (
            <button type="button" onClick={onSync} className="hidden shrink-0 items-center gap-1.5 pb-0.5 text-xs text-[var(--dim)] sm:flex">
              <RefreshCw size={13} aria-hidden /> {sync.text}
            </button>
          )}
        </div>

        {!config && rows.length > 0 && (
          <button type="button" onClick={() => setSettingsOpen(true)} className="mb-4 flex w-full items-center gap-2 rounded-2xl border border-dashed border-[var(--border)] px-4 py-3 text-left text-sm">
            <CloudOff size={16} aria-hidden className="shrink-0 text-[var(--dim)]" />
            <span className="min-w-0 flex-1">I movimenti sono salvati solo su questo dispositivo. <b>Collega GitHub</b> per averli ovunque.</span>
          </button>
        )}

        <div key={tab} className="view">
                    {tab === "conto" && <AccountView {...viewProps} />}
          {tab === "contanti" && <CashView {...viewProps} />}
          {tab === "budget" && <BudgetView {...viewProps} />}
        </div>
        <p className="mt-8 hidden px-1 text-xs text-[var(--dim)] lg:block">
          Scorciatoie: <kbd>1</kbd>–<kbd>3</kbd> sezioni · <kbd>N</kbd> nuovo movimento · <kbd>/</kbd> cerca · <kbd>H</kbd> mostra o nascondi gli importi
        </p>
      </main>

      {fab}

      <nav aria-label="Menu" className="tabbar fixed inset-x-0 bottom-0 z-40 lg:hidden">
        <div className="tabbar-row">
          <div className="tabbar-inner">
            {TABS.map((t) => (
              <a
                key={t.id}
                href={`#/${t.id}`}
                onClick={(e) => { e.preventDefault(); haptic(6); go(t.id); }}
                aria-current={tab === t.id ? "page" : undefined}
                className="tab-item"
              >
                <span className="tab-icon">{t.icon(22)}</span>
                <span className="tab-label">{t.label}</span>
              </a>
            ))}
          </div>
          <div className="tabbar-inner tabbar-actions">
            <button type="button" aria-label="Cerca" onClick={() => setSearchOpen(true)} className="tab-action">
              <span className="tab-icon"><Search size={21} aria-hidden /></span>
            </button>
            <button type="button" aria-label={sync.text} onClick={onSync} className="tab-action" style={{ color: sync.color }}>
              <span className="tab-icon">{sync.icon}</span>
            </button>
            <button type="button" aria-label="Impostazioni" onClick={() => setSettingsOpen(true)} className="tab-action">
              <span className="tab-icon"><Settings size={21} aria-hidden /></span>
            </button>
          </div>
        </div>
      </nav>

      {searchOpen && (
        <div className="sheet-backdrop search-backdrop fixed inset-0 z-50 flex justify-center sm:items-start sm:p-6 sm:pt-[10vh]" role="dialog" aria-modal="true" aria-label="Cerca" onMouseDown={(e) => e.target === e.currentTarget && closeSearch()}>
          <div className="sheet-panel flex h-full w-full flex-col bg-[var(--bg)] sm:h-auto sm:max-h-[75vh] sm:max-w-2xl sm:rounded-[22px] sm:bg-[var(--surface)] sm:shadow-2xl">
            <div className="flex items-center gap-2 px-4 pb-2 pt-[max(0.75rem,env(safe-area-inset-top))] sm:pt-4">
              <label className="relative min-w-0 flex-1">
                <span className="sr-only">Cerca in tutti i movimenti</span>
                <Search size={17} aria-hidden className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--dim)]" />
                <input
                  autoFocus
                  type="search"
                  enterKeyHint="search"
                  placeholder="Cerca categoria, nota o data"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  onKeyDown={(e) => e.key === "Escape" && closeSearch()}
                  className="field !rounded-full !pl-10"
                />
              </label>
              <button type="button" onClick={closeSearch} aria-label="Chiudi la ricerca" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[var(--surface-alt)]">
                <X size={18} aria-hidden />
              </button>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
              {query.trim() === "" ? (
                <p className="mt-6 text-center text-sm text-[var(--dim)]">Cerca in tutti i movimenti, del conto e dei contanti, di tutti gli anni.</p>
              ) : searchResults.length === 0 ? (
                <p className="mt-6 text-center text-sm text-[var(--dim)]">Nessun movimento trovato.</p>
              ) : (
                <>
                  <p className="mt-2 text-xs text-[var(--dim)]">
                    {searchResults.length} risultati · totale {fmtSigned(searchResults.reduce((s, t) => s + (t.kind === "entrata" ? t.amountCents : t.kind === "spesa" ? -t.amountCents : 0), 0), hidden)}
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
                        actions={{ ...actions, onEdit: (t) => { closeSearch(); actions.onEdit(t); } }}
                      />
                    ))}
                  </ul>
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {welcome && (
        <Sheet title="Benvenuto in Cashflo" onClose={() => closeWelcome(false)}>
          <div className="pb-2 pt-1 text-[15px]">
            <img src="./apple-touch-icon.png" alt="" className="mx-auto h-16 w-16 rounded-[16px]" />
            <p className="mt-4 text-center">Conto, contanti, abbonamenti e budget in un unico posto, con lo storico mese per mese.</p>
            <p className="mt-4 font-semibold">Dove vuoi salvare i tuoi movimenti?</p>
            <button type="button" onClick={() => closeWelcome(false)} className="mt-2 flex w-full items-start gap-3 rounded-2xl bg-[var(--bg)] p-4 text-left">
              <CloudOff size={20} aria-hidden className="mt-0.5 shrink-0 text-[var(--dim)]" />
              <span>
                <span className="block font-semibold">Solo su questo dispositivo</span>
                <span className="block text-sm text-[var(--dim)]">Nessun account. Puoi fare un backup quando vuoi e collegare GitHub più avanti.</span>
              </span>
            </button>
            <button type="button" onClick={() => closeWelcome(true)} className="mt-2 flex w-full items-start gap-3 rounded-2xl bg-[var(--accent-soft)] p-4 text-left">
              <Cloud size={20} aria-hidden className="mt-0.5 shrink-0 text-[var(--accent)]" />
              <span>
                <span className="block font-semibold">Nella mia repo privata di GitHub</span>
                <span className="block text-sm text-[var(--dim)]">Gratis. Ritrovi gli stessi dati su tutti i tuoi dispositivi, con la cronologia di ogni modifica. Solo tu puoi vederli.</span>
              </span>
            </button>
            <p className="mt-4 text-center text-xs text-[var(--dim)]">I tuoi dati non passano mai da altri server: restano sul dispositivo o vanno direttamente nella tua repo.</p>
          </div>
        </Sheet>
      )}

      {modal?.type === "tx" && (
        <TxForm
          editing={modal.editing}
          initialKind={modal.kind}
          initialAccount={modal.account}
          initialCategory={modal.category}
          usedCategories={usedCategories}
          onSave={(d) => saveTx(d, modal.editing)}
          onClose={() => setModal(null)}
        />
      )}
      {modal?.type === "rule" && (
        <RuleForm
          editing={modal.editing}
          usedCategories={usedCategories}
          onSave={(d) => saveRule(d, modal.editing)}
          onDelete={modal.editing ? () => { const id = modal.editing!.id; update((l) => endRule(l, id, Date.now())); done(); } : null}
          onClose={() => setModal(null)}
        />
      )}
      {modal?.type === "transfer" && (
        <TransferForm editing={modal.editing} initialDirection={modal.direction} onSave={(d) => saveTransfer(d, modal.editing)} onClose={() => setModal(null)} />
      )}
      {modal?.type === "budget" && (
        <BudgetForm
          editing={modal.editing}
          monthlyTaken={budgets.filter((b) => b.every !== "una").map((b) => b.category)}
          categories={[...new Set([...DEFAULT_CATEGORIES.spesa, ...usedCategories.spesa])].sort((a, b) => a.localeCompare(b, "it"))}
          onSave={(d) => saveBudget(d, modal.editing)}
          onDelete={modal.editing ? () => { const id = modal.editing!.id; update((l) => ({ ...l, budgets: l.budgets.map((b) => (b.id === id ? { ...b, deleted: true, updatedAt: Date.now() } : b)) })); done(); } : null}
          onClose={() => setModal(null)}
        />
      )}

      {settingsOpen && (
        <SettingsSheet
          ledger={ledger}
          update={update}
          config={config}
          setConfig={setConfig}
          status={status}
          syncNow={() => void syncNow()}
          onClose={() => setSettingsOpen(false)}
          hidden={hidden}
        />
      )}
    </div>
  );
}
