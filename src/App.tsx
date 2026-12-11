import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ArrowDownLeft,
  ArrowUpRight,
  ChevronDown,
  ChevronRight,
  Cloud,
  CloudOff,
  Eye,
  EyeOff,
  History,
  LoaderCircle,
  Pencil,
  Plus,
  Repeat,
  Search,
  Settings,
  Trash2,
  TriangleAlert,
  X,
} from "lucide-react";
import { ChartCard } from "./charts";
import { uid, type Kind, type Ledger, type Tx } from "./ledger";
import { SettingsSheet } from "./Settings";
import { TxForm, type TxDraft } from "./TxForm";
import { dayLabel, fmt, fmtSigned, monthLabel, monthName, Sheet } from "./ui";
import { useLedger, type SyncStatus } from "./useLedger";

function SyncBadge({ status, onClick }: { status: SyncStatus; onClick: () => void }) {
  const map = {
    local: { icon: <CloudOff size={14} aria-hidden />, text: "Solo su questo dispositivo", color: "var(--dim)" },
    syncing: { icon: <LoaderCircle size={14} aria-hidden className="animate-spin" />, text: "Salvo…", color: "var(--dim)" },
    synced: { icon: <Cloud size={14} aria-hidden />, text: "Salvato su GitHub", color: "var(--accent)" },
    offline: { icon: <CloudOff size={14} aria-hidden />, text: "Offline", color: "var(--dim)" },
    error: { icon: <TriangleAlert size={14} aria-hidden />, text: "Errore di sincronizzazione", color: "var(--expense)" },
  }[status.state];
  return (
    <button
      type="button"
      onClick={onClick}
      title={status.state === "error" ? status.message : map.text}
      className="flex h-9 min-w-0 items-center gap-1.5 rounded-full bg-[var(--surface-alt)] px-3 text-xs font-medium"
      style={{ color: map.color }}
    >
      {map.icon}
      <span className="hidden truncate sm:inline">{map.text}</span>
    </button>
  );
}

function TxRow({
  tx,
  hidden,
  open,
  onToggle,
  onEdit,
  onDelete,
  onStopRule,
  showMonth = false,
}: {
  tx: Tx;
  hidden: boolean;
  open: boolean;
  onToggle: () => void;
  onEdit: () => void;
  onDelete: () => void;
  onStopRule: (() => void) | null;
  showMonth?: boolean;
}) {
  const [confirm, setConfirm] = useState(false);
  useEffect(() => {
    if (!open) setConfirm(false);
  }, [open]);
  const income = tx.kind === "entrata";
  return (
    <li className="px-4 py-2.5">
      <button type="button" onClick={onToggle} aria-expanded={open} className="row-btn flex w-full items-center gap-3 text-left">
        <span
          aria-hidden
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full"
          style={{ background: income ? "var(--accent-soft)" : "var(--expense-soft)", color: income ? "var(--accent)" : "var(--expense)" }}
        >
          {income ? <ArrowUpRight size={18} /> : <ArrowDownLeft size={18} />}
        </span>
        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-1.5 text-[15px] font-medium">
            <span className="truncate">{tx.category}</span>
            {tx.ruleId && (
              <span className="flex shrink-0 items-center gap-0.5 rounded-full bg-[var(--surface-alt)] px-1.5 py-0.5 text-[11px] font-medium text-[var(--dim)]">
                <Repeat size={11} aria-hidden /> mensile
              </span>
            )}
          </span>
          <span className="block truncate text-[13px] text-[var(--dim)]">
            {showMonth
              ? new Intl.DateTimeFormat("it-IT", { day: "numeric", month: "short", year: "numeric" }).format(new Date(`${tx.date}T00:00:00`))
              : dayLabel(tx.date)}
            {tx.note ? ` · ${tx.note}` : ""}
          </span>
        </span>
        <span className="font-display shrink-0 text-lg font-semibold tabular-nums" style={{ color: hidden ? "var(--dim)" : income ? "var(--accent)" : "var(--expense)" }}>
          {hidden ? fmt(0, true) : `${income ? "+" : "−"}${fmt(tx.amountCents, false)}`}
        </span>
      </button>
      {open && !confirm && (
        <div className="mt-2 flex flex-wrap gap-1.5 pl-12">
          <button type="button" className="btn !py-1.5 text-sm" onClick={onEdit}><Pencil size={14} aria-hidden /> Modifica</button>
          {onStopRule && (
            <button type="button" className="btn !py-1.5 text-sm" onClick={onStopRule}><Repeat size={14} aria-hidden /> Ferma la ricorrenza</button>
          )}
          <button type="button" className="btn !py-1.5 text-sm text-[var(--expense)]" onClick={() => setConfirm(true)}><Trash2 size={14} aria-hidden /> Elimina</button>
        </div>
      )}
      {open && confirm && (
        <div className="mt-2 flex flex-wrap items-center gap-2 pl-12">
          <span className="text-sm">Eliminare questo movimento?</span>
          <button type="button" className="btn !bg-[var(--expense)] !py-1.5 text-sm !text-white" onClick={onDelete}>Sì, elimina</button>
          <button type="button" className="btn !py-1.5 text-sm" onClick={() => setConfirm(false)}>No</button>
        </div>
      )}
    </li>
  );
}

export function App() {
  const { ledger, update, config, setConfig, status, syncNow, monthKey } = useLedger();

  const [hidden, setHidden] = useState(true);
  const [openMonth, setOpenMonth] = useState<string | null>(null);
  const [expandedYears, setExpandedYears] = useState<ReadonlySet<string>>(() => new Set());
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Tx | null>(null);
  const [newKind, setNewKind] = useState<Kind>("spesa");
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [openRow, setOpenRow] = useState<string | null>(null);
  const [filter, setFilter] = useState<"tutte" | Kind>("tutte");
  const [searchOpen, setSearchOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [welcome, setWelcome] = useState(() => {
    try {
      return !config && ledger.transactions.length === 0 && !localStorage.getItem("ees.welcome");
    } catch {
      return false;
    }
  });
  const closeWelcome = (openSettings: boolean) => {
    try { localStorage.setItem("ees.welcome", "1"); } catch {}
    setWelcome(false);
    if (openSettings) setSettingsOpen(true);
  };

  const rows = useMemo(() => ledger.transactions.filter((t) => !t.deleted), [ledger]);

  const derived = useMemo(() => {
    let inc = 0;
    let exp = 0;
    const byMonth = new Map<string, { inc: number; exp: number; count: number }>();
    for (const tx of rows) {
      const m = tx.date.slice(0, 7);
      const b = byMonth.get(m) ?? { inc: 0, exp: 0, count: 0 };
      if (tx.kind === "entrata") { inc += tx.amountCents; b.inc += tx.amountCents; }
      else { exp += tx.amountCents; b.exp += tx.amountCents; }
      b.count++;
      byMonth.set(m, b);
    }
    const nowKey = monthKey;
    const keys = new Set(byMonth.keys());
    keys.add(nowKey);
    const months = [...keys].sort().reverse().map((month) => ({ month, ...(byMonth.get(month) ?? { inc: 0, exp: 0, count: 0 }) }));
    const years: { year: string; inc: number; exp: number; months: typeof months }[] = [];
    for (const m of months) {
      const y = m.month.slice(0, 4);
      let g = years[years.length - 1];
      if (!g || g.year !== y) { g = { year: y, inc: 0, exp: 0, months: [] }; years.push(g); }
      g.inc += m.inc; g.exp += m.exp; g.months.push(m);
    }
    const cur = byMonth.get(nowKey) ?? { inc: 0, exp: 0, count: 0 };
    return { total: ledger.initialBalanceCents + inc - exp, years, current: cur };
  }, [rows, ledger.initialBalanceCents, monthKey]);

  const usedCategories = useMemo(() => {
    const e = new Set<string>();
    const s = new Set<string>();
    for (const t of rows) (t.kind === "entrata" ? e : s).add(t.category);
    const sort = (x: Set<string>) => [...x].sort((a, b) => a.localeCompare(b, "it"));
    return { entrata: sort(e), spesa: sort(s) };
  }, [rows]);

  const openAdd = useCallback((k: Kind = "spesa") => { setEditing(null); setNewKind(k); setFormOpen(true); }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (e.metaKey || e.ctrlKey || e.altKey || t.closest("input, textarea, select, [role=dialog]")) return;
      if (e.key === "n" || e.key === "N") { e.preventDefault(); openAdd("spesa"); }
      else if (e.key === "e" || e.key === "E") { e.preventDefault(); openAdd("entrata"); }
      else if (e.key === "/") { e.preventDefault(); setSearchOpen(true); }
      else if (e.key === "h" || e.key === "H") setHidden((v) => !v);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [openAdd]);

  const saveDraft = (d: TxDraft) => {
    const now = Date.now();
    if (editing) {
      update((l) => ({
        ...l,
        transactions: l.transactions.map((t) =>
          t.id === editing.id ? { ...t, kind: d.kind, amountCents: d.amountCents, category: d.category, date: d.date, note: d.note, updatedAt: now } : t,
        ),
      }));
    } else if (d.recurring) {
      const ruleId = uid();
      update((l) => ({
        ...l,
        rules: [
          ...l.rules,
          { id: ruleId, kind: d.kind, amountCents: d.amountCents, category: d.category, note: d.note, day: Number(d.date.slice(8, 10)) || 1, startMonth: d.date.slice(0, 7), active: true, updatedAt: now },
        ],
      }));
    } else {
      update((l) => ({
        ...l,
        transactions: [...l.transactions, { id: uid(), kind: d.kind, amountCents: d.amountCents, category: d.category, date: d.date, note: d.note, ruleId: null, recurrenceMonth: null, updatedAt: now }],
      }));
    }
    const month = d.date.slice(0, 7);
    setExpandedYears((cur) => new Set(cur).add(month.slice(0, 4)));
    setOpenMonth(month);
    setFormOpen(false);
    setEditing(null);
  };

  const deleteTx = (id: string) => {
    update((l: Ledger) => ({ ...l, transactions: l.transactions.map((t) => (t.id === id ? { ...t, deleted: true, updatedAt: Date.now() } : t)) }));
    setOpenRow(null);
  };
  const stopRule = (ruleId: string) => {
    update((l) => ({ ...l, rules: l.rules.map((r) => (r.id === ruleId ? { ...r, active: false, updatedAt: Date.now() } : r)) }));
    setOpenRow(null);
  };

  const rowProps = (tx: Tx, showMonth = false) => ({
    tx,
    hidden,
    showMonth,
    open: openRow === tx.id,
    onToggle: () => setOpenRow((c) => (c === tx.id ? null : tx.id)),
    onEdit: () => { setEditing(tx); setFormOpen(true); setOpenRow(null); },
    onDelete: () => deleteTx(tx.id),
    onStopRule: tx.ruleId && ledger.rules.find((r) => r.id === tx.ruleId)?.active ? () => stopRule(tx.ruleId!) : null,
  });

  const toggleMonth = (m: string) => {
    setFilter("tutte");
    setOpenRow(null);
    setOpenMonth((c) => (c === m ? null : m));
  };

  const monthDetail = (month: string) => {
    const list = rows
      .filter((t) => t.date.startsWith(month))
      .sort((a, b) => b.date.localeCompare(a.date) || b.updatedAt - a.updatedAt);
    const expenses = list.filter((t) => t.kind === "spesa");
    const totalExp = expenses.reduce((s, t) => s + t.amountCents, 0);
    const byCat = new Map<string, number>();
    for (const t of expenses) byCat.set(t.category, (byCat.get(t.category) ?? 0) + t.amountCents);
    const breakdown = [...byCat.entries()].sort((a, b) => b[1] - a[1]);
    const shown = list.filter((t) => filter === "tutte" || t.kind === filter);
    return (
      <div className="border-t border-[var(--border)] bg-[var(--bg)] px-3 py-4 sm:px-4">
        {breakdown.length > 0 && (
          <section aria-label={`Spese di ${monthLabel(month)} per categoria`} className="card p-4">
            <h3 className="text-sm font-semibold">Dove sono andati i soldi</h3>
            <ul className="mt-3 space-y-3">
              {breakdown.map(([cat, cents]) => {
                const pct = totalExp > 0 ? Math.round((cents / totalExp) * 100) : 0;
                return (
                  <li key={cat}>
                    <div className="flex items-baseline justify-between gap-3 text-sm">
                      <span className="min-w-0 truncate font-medium">{cat}</span>
                      <span className="shrink-0 tabular-nums text-[var(--dim)]">{fmt(cents, hidden)} · {hidden ? "••" : `${pct}%`}</span>
                    </div>
                    <div className="mt-1 h-2 overflow-hidden rounded-full bg-[var(--surface-alt)]" aria-hidden>
                      <div className="h-full rounded-full bg-[var(--expense)]" style={{ width: `${Math.max(pct, 2)}%`, opacity: hidden ? 0.3 : 1 }} />
                    </div>
                  </li>
                );
              })}
            </ul>
          </section>
        )}
        <div className="mt-4 flex items-center justify-between gap-2">
          <h3 className="text-sm font-semibold">{list.length} {list.length === 1 ? "movimento" : "movimenti"}</h3>
          <div className="flex gap-1" role="group" aria-label="Filtra per tipo">
            {([["tutte", "Tutte"], ["entrata", "Entrate"], ["spesa", "Spese"]] as const).map(([v, label]) => (
              <button
                key={v}
                type="button"
                aria-pressed={filter === v}
                onClick={() => setFilter(v)}
                className="rounded-full px-3 py-1 text-xs font-medium"
                style={filter === v ? { background: "var(--text)", color: "var(--bg)" } : { background: "var(--surface-alt)", color: "var(--text)" }}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
        {shown.length === 0 ? (
          <p className="mt-3 text-sm text-[var(--dim)]">
            {list.length === 0 ? `Nessun movimento in ${monthLabel(month).toLowerCase()}: aggiungi il primo con «Aggiungi movimento».` : "Nessun movimento con questo filtro."}
          </p>
        ) : (
          <ul className="card mt-2 divide-y divide-[var(--border)]">
            {shown.map((tx) => <TxRow key={tx.id} {...rowProps(tx)} />)}
          </ul>
        )}
      </div>
    );
  };

  const searchResults = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return [];
    return rows
      .filter((t) => `${t.category} ${t.note} ${t.date}`.toLowerCase().includes(q))
      .sort((a, b) => b.date.localeCompare(a.date))
      .slice(0, 150);
  }, [rows, query]);

  const nowKey = monthKey;
  const hero = (
    <section aria-label="Riepilogo" className="card hero overflow-hidden p-5">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-sm font-medium text-[var(--dim)]">Saldo totale</p>
          <p
            className="font-display mt-1 truncate text-[44px] font-semibold leading-none tabular-nums sm:text-5xl"
            style={{ color: hidden ? "var(--dim)" : derived.total < 0 ? "var(--expense)" : "var(--text)" }}
          >
            {fmt(derived.total, hidden)}
          </p>
        </div>
        <button
          type="button"
          onClick={() => setHidden((v) => !v)}
          aria-pressed={hidden}
          aria-label={hidden ? "Mostra gli importi" : "Nascondi gli importi"}
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[var(--surface-alt)]"
        >
          {hidden ? <EyeOff size={21} aria-hidden /> : <Eye size={21} aria-hidden />}
        </button>
      </div>
      <div className="mt-5 grid grid-cols-2 gap-2">
        <div className="rounded-2xl bg-[var(--accent-soft)] px-3 py-2.5">
          <p className="flex items-center gap-1 text-xs font-medium text-[var(--accent)]"><ArrowUpRight size={14} aria-hidden /> Entrate · {monthName(nowKey).toLowerCase()}</p>
          <p className="font-display mt-0.5 truncate text-xl font-semibold tabular-nums">{fmt(derived.current.inc, hidden)}</p>
        </div>
        <div className="rounded-2xl bg-[var(--expense-soft)] px-3 py-2.5">
          <p className="flex items-center gap-1 text-xs font-medium text-[var(--expense)]"><ArrowDownLeft size={14} aria-hidden /> Uscite · {monthName(nowKey).toLowerCase()}</p>
          <p className="font-display mt-0.5 truncate text-xl font-semibold tabular-nums">{fmt(derived.current.exp, hidden)}</p>
        </div>
      </div>
      <button type="button" onClick={() => setSettingsOpen(true)} className="mt-3 text-xs text-[var(--dim)] underline-offset-2 hover:underline">
        Saldo iniziale: {fmt(ledger.initialBalanceCents, hidden)}
      </button>
    </section>
  );

  const storico = (
    <section aria-label="Storico">
      <h2 className="flex items-center gap-2 px-1 text-base font-semibold">
        <History size={17} aria-hidden /> Storico
      </h2>
      <div className="card mt-3 overflow-hidden">
        <ul className="divide-y divide-[var(--border)]">
          {derived.years.map((y) => {
            const bal = y.inc - y.exp;
            const yOpen = expandedYears.has(y.year);
            return (
              <li key={y.year}>
                <button
                  type="button"
                  onClick={() => setExpandedYears((cur) => { const n = new Set(cur); if (n.has(y.year)) n.delete(y.year); else n.add(y.year); return n; })}
                  aria-expanded={yOpen}
                  className="row-btn block w-full px-4 py-3.5 text-left"
                >
                  <span className="flex items-center gap-2">
                    <span className="font-display min-w-0 flex-1 truncate text-2xl font-semibold">{y.year}</span>
                    <span className="font-display shrink-0 text-xl font-semibold tabular-nums" style={{ color: hidden ? "var(--dim)" : bal < 0 ? "var(--expense)" : "var(--accent)" }}>
                      {fmtSigned(bal, hidden)}
                    </span>
                    <ChevronDown size={22} aria-hidden className="shrink-0 text-[var(--dim)] transition-transform" style={yOpen ? { transform: "rotate(180deg)" } : undefined} />
                  </span>
                  <span className="mt-0.5 block text-sm text-[var(--dim)]">
                    Entrate <span className="text-[var(--accent)]">+{fmt(y.inc, hidden)}</span> · Uscite <span className="text-[var(--expense)]">−{fmt(y.exp, hidden)}</span>
                  </span>
                </button>
                {yOpen && (
                  <ul className="divide-y divide-[var(--border)] border-t border-[var(--border)]">
                    {y.months.map((m) => {
                      const b = m.inc - m.exp;
                      const mOpen = m.month === openMonth;
                      return (
                        <li key={m.month}>
                          <button
                            type="button"
                            onClick={() => toggleMonth(m.month)}
                            aria-expanded={mOpen}
                            className="row-btn block w-full py-3 pl-7 pr-4 text-left"
                            style={mOpen ? { background: "var(--surface-alt)" } : undefined}
                          >
                            <span className="flex items-center gap-2">
                              <span className="min-w-0 flex-1 truncate text-base font-semibold">
                                {monthName(m.month)}
                                {m.month === nowKey && (
                                  <span className="ml-2 whitespace-nowrap rounded-full bg-[var(--accent)] px-2 py-0.5 align-middle text-[11px] font-medium text-[var(--on-accent)]">mese corrente</span>
                                )}
                              </span>
                              <span className="font-display shrink-0 text-lg font-semibold tabular-nums" style={{ color: hidden ? "var(--dim)" : b < 0 ? "var(--expense)" : "var(--accent)" }}>
                                {fmtSigned(b, hidden)}
                              </span>
                              <ChevronDown size={18} aria-hidden className="shrink-0 text-[var(--dim)] transition-transform" style={mOpen ? { transform: "rotate(180deg)" } : undefined} />
                            </span>
                            <span className="mt-0.5 block text-sm text-[var(--dim)]">
                              Entrate <span className="text-[var(--accent)]">+{fmt(m.inc, hidden)}</span> · Uscite <span className="text-[var(--expense)]">−{fmt(m.exp, hidden)}</span>
                            </span>
                          </button>
                          {mOpen && monthDetail(m.month)}
                        </li>
                      );
                    })}
                  </ul>
                )}
              </li>
            );
          })}
        </ul>
      </div>
      {rows.length === 0 && (
        <p className="mt-3 px-1 text-sm text-[var(--dim)]">
          Non hai ancora registrato nessun movimento. Tocca «Aggiungi movimento» per iniziare, oppure importa un CSV o un backup dalle Impostazioni.
        </p>
      )}
    </section>
  );

  return (
    <div className="min-h-[100lvh] text-[var(--text)]">
      <div className="header-fade pointer-events-none fixed inset-x-0 top-0 z-20 h-[calc(env(safe-area-inset-top)+4.25rem)]" aria-hidden />
      <header className="topbar sticky top-[max(0.5rem,env(safe-area-inset-top))] z-30 mx-3 mt-[max(0.5rem,env(safe-area-inset-top))] flex items-center gap-2 rounded-full py-1.5 pl-2 pr-1.5 lg:mx-auto lg:max-w-6xl">
        <div className="contents">
          <div className="flex min-w-0 flex-1 items-center gap-2.5">
            <picture className="shrink-0">
              <source srcSet="./logo-dark.png" media="(prefers-color-scheme: dark)" />
              <img src="./logo.png" alt="" className="h-9 w-9 rounded-[10px] shadow-sm" />
            </picture>
            <h1 className="font-display truncate text-xl font-semibold">Cashflo</h1>
          </div>
          <SyncBadge status={status} onClick={() => (config ? syncNow() : setSettingsOpen(true))} />
          <button type="button" aria-label="Cerca" title="Cerca ( / )" onClick={() => setSearchOpen(true)} className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--surface-alt)]">
            <Search size={17} aria-hidden />
          </button>
          <button type="button" aria-label="Impostazioni" onClick={() => setSettingsOpen(true)} className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--surface-alt)]">
            <Settings size={17} aria-hidden />
          </button>
          
        </div>
      </header>

      {!config && rows.length > 0 && (
        <div className="mx-auto max-w-6xl px-4 pt-3 lg:px-8">
          <button type="button" onClick={() => setSettingsOpen(true)} className="flex w-full items-center gap-2 rounded-2xl border border-dashed border-[var(--border)] px-4 py-3 text-left text-sm">
            <CloudOff size={16} aria-hidden className="shrink-0 text-[var(--dim)]" />
            <span className="min-w-0 flex-1">I movimenti sono salvati solo su questo dispositivo. <b>Collega GitHub</b> per averle ovunque.</span>
          </button>
        </div>
      )}

      <main className="mx-auto grid w-full max-w-6xl gap-4 px-4 pb-12 pt-4 lg:grid-cols-[minmax(340px,420px)_1fr] lg:gap-8 lg:px-8 lg:pb-12">
        <div className="space-y-4 lg:sticky lg:top-[calc(env(safe-area-inset-top)+4.5rem)] lg:self-start">
          {hero}
          <ChartCard rows={rows} initialCents={ledger.initialBalanceCents} hidden={hidden} monthKey={monthKey} />
          <p className="hidden px-1 text-xs text-[var(--dim)] lg:block">Scorciatoie: <kbd>N</kbd> nuovo movimento · <kbd>/</kbd> cerca · <kbd>H</kbd> mostra/nascondi importi</p>
        </div>
        <div className="min-w-0">
          <button type="button" onClick={() => openAdd("spesa")} className="card add-card mb-6 flex w-full items-center gap-3 px-4 py-3.5 text-left">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[var(--accent)] text-[var(--on-accent)] shadow-sm">
              <Plus size={21} aria-hidden />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-base font-semibold">Aggiungi movimento</span>
              <span className="block text-sm text-[var(--dim)]">Entrata o uscita</span>
            </span>
            <ChevronRight size={20} aria-hidden className="shrink-0 text-[var(--dim)]" />
          </button>
          {storico}
        </div>
      </main>

      {searchOpen && (
        <div className="sheet-backdrop fixed inset-0 z-50 flex justify-center sm:items-start sm:p-6 sm:pt-[10vh]" role="dialog" aria-modal="true" aria-label="Cerca" onMouseDown={(e) => e.target === e.currentTarget && (setSearchOpen(false), setQuery(""))}>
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
                  onKeyDown={(e) => e.key === "Escape" && (setSearchOpen(false), setQuery(""))}
                  className="field !rounded-full !pl-10"
                />
              </label>
              <button type="button" onClick={() => { setSearchOpen(false); setQuery(""); }} aria-label="Chiudi la ricerca" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[var(--surface-alt)]">
                <X size={18} aria-hidden />
              </button>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
              {query.trim() === "" ? (
                <p className="mt-6 text-center text-sm text-[var(--dim)]">Cerca in tutti i movimenti, di tutti gli anni.</p>
              ) : searchResults.length === 0 ? (
                <p className="mt-6 text-center text-sm text-[var(--dim)]">Nessun movimento trovato.</p>
              ) : (
                <>
                  <p className="mt-2 text-xs text-[var(--dim)]">
                    {searchResults.length} risultati · totale {fmtSigned(searchResults.reduce((s, t) => s + (t.kind === "entrata" ? t.amountCents : -t.amountCents), 0), hidden)}
                  </p>
                  <ul className="card mt-2 divide-y divide-[var(--border)]">
                    {searchResults.map((tx) => <TxRow key={tx.id} {...rowProps(tx, true)} />)}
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
            <p className="mt-4 text-center">Il tuo registro di entrate e spese: saldo, storico mese per mese, grafici e movimenti ricorrenti.</p>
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
                <span className="block text-sm text-[var(--dim)]">Gratis. Ritrovi gli stessi dati su iPhone, iPad e Mac, con la cronologia di ogni modifica. Solo tu puoi vederli.</span>
              </span>
            </button>
            <p className="mt-4 text-center text-xs text-[var(--dim)]">I tuoi dati non passano mai da altri server: restano sul dispositivo o vanno direttamente nella tua repo.</p>
          </div>
        </Sheet>
      )}

      {formOpen && (
        <TxForm
          editing={editing}
          initialKind={newKind}
          usedCategories={usedCategories}
          onSave={saveDraft}
          onClose={() => { setFormOpen(false); setEditing(null); }}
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
