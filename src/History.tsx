import { useEffect, useMemo, useState } from "react";
import { ArrowDownLeft, ArrowLeftRight, ArrowUpRight, Banknote, ChevronDown, History as HistoryIcon, Pencil, Repeat, Trash2 } from "lucide-react";
import { accountOf, type Ledger, type Tx } from "./ledger";
import { inScope, liveTx, monthsFor, signed, type Scope } from "./finance";
import { dayLabel, fmt, fmtSigned, monthLabel, monthName } from "./ui";

export type RowActions = {
  onEdit: (tx: Tx) => void;
  onDelete: (tx: Tx) => void;
  onDeleteRule: (ruleId: string) => void;
  activeRule: (ruleId: string) => boolean;
};

export function txTitle(tx: Tx): string {
  if (tx.kind === "trasferimento") return accountOf(tx) === "contanti" ? "Prelievo" : "Versamento";
  return tx.category;
}

export function TxRow({
  tx,
  scope,
  hidden,
  open,
  onToggle,
  actions,
  showMonth = false,
}: {
  tx: Tx;
  scope: Scope;
  hidden: boolean;
  open: boolean;
  onToggle: () => void;
  actions: RowActions;
  showMonth?: boolean;
}) {
  const [confirm, setConfirm] = useState(false);
  useEffect(() => {
    if (!open) setConfirm(false);
  }, [open]);
  const transfer = tx.kind === "trasferimento";
  const v = transfer && scope === "tutto" ? 0 : signed(tx, scope);
  const positive = v > 0;
  const color = hidden ? "var(--dim)" : transfer && scope === "tutto" ? "var(--dim)" : positive ? "var(--accent)" : "var(--expense)";
  const cash = accountOf(tx) === "contanti" && !transfer;
  return (
    <li className="px-4 py-2.5">
      <button type="button" onClick={onToggle} aria-expanded={open} className="row-btn flex w-full items-center gap-3 text-left">
        <span
          aria-hidden
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full"
          style={{
            background: transfer ? "var(--surface-alt)" : tx.kind === "entrata" ? "var(--accent-soft)" : "var(--expense-soft)",
            color: transfer ? "var(--dim)" : tx.kind === "entrata" ? "var(--accent)" : "var(--expense)",
          }}
        >
          {transfer ? <ArrowLeftRight size={17} /> : tx.kind === "entrata" ? <ArrowUpRight size={18} /> : <ArrowDownLeft size={18} />}
        </span>
        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-1.5 text-[15px] font-medium">
            <span className="truncate">{txTitle(tx)}</span>
            {tx.ruleId && (
              <span className="tag">
                <Repeat size={11} aria-hidden /> ricorrente
              </span>
            )}
            {cash && scope === "tutto" && (
              <span className="tag">
                <Banknote size={11} aria-hidden /> contanti
              </span>
            )}
          </span>
          <span className="block truncate text-[13px] text-[var(--dim)]">
            {showMonth
              ? new Intl.DateTimeFormat("it-IT", { day: "numeric", month: "short", year: "numeric" }).format(new Date(`${tx.date}T00:00:00`))
              : dayLabel(tx.date)}
            {transfer && scope === "tutto" ? (accountOf(tx) === "contanti" ? " · dal conto ai contanti" : " · dai contanti al conto") : ""}
            {tx.note ? ` · ${tx.note}` : ""}
          </span>
        </span>
        <span className="font-display shrink-0 text-lg font-semibold tabular-nums" style={{ color }}>
          {hidden ? fmt(0, true) : transfer && scope === "tutto" ? fmt(tx.amountCents, false) : `${positive ? "+" : "−"}${fmt(Math.abs(v), false)}`}
        </span>
      </button>
      {open && !confirm && (
        <div className="mt-2 flex flex-wrap gap-1.5 pl-12">
          <button type="button" className="btn !py-1.5 text-sm" onClick={() => actions.onEdit(tx)}><Pencil size={14} aria-hidden /> Modifica</button>
          <button type="button" className="btn !py-1.5 text-sm text-[var(--expense)]" onClick={() => setConfirm(true)}><Trash2 size={14} aria-hidden /> Elimina</button>
        </div>
      )}
      {open && confirm && (
        <div className="mt-2 flex flex-wrap items-center gap-2 pl-12">
          {tx.ruleId && actions.activeRule(tx.ruleId) ? (
            <>
              <span className="w-full text-sm">Eliminare solo questo o tutto l'abbonamento?</span>
              <button type="button" className="btn !py-1.5 text-sm" onClick={() => actions.onDelete(tx)}>Solo questo</button>
              <button type="button" className="btn !bg-[var(--expense)] !py-1.5 text-sm !text-white" onClick={() => actions.onDeleteRule(tx.ruleId!)}>Tutto l'abbonamento</button>
              <button type="button" className="btn !py-1.5 text-sm" onClick={() => setConfirm(false)}>No</button>
            </>
          ) : (
            <>
              <span className="text-sm">Eliminare questo movimento?</span>
              <button type="button" className="btn !bg-[var(--expense)] !py-1.5 text-sm !text-white" onClick={() => actions.onDelete(tx)}>Sì, elimina</button>
              <button type="button" className="btn !py-1.5 text-sm" onClick={() => setConfirm(false)}>No</button>
            </>
          )}
        </div>
      )}
    </li>
  );
}

export function HistorySection({
  ledger,
  scope,
  hidden,
  monthKey,
  actions,
  focusMonth,
  emptyText,
}: {
  ledger: Ledger;
  scope: Scope;
  hidden: boolean;
  monthKey: string;
  actions: RowActions;
  focusMonth: string | null;
  emptyText: string;
}) {
  const rows = useMemo(() => liveTx(ledger).filter((t) => inScope(t, scope)), [ledger, scope]);
  const { years } = useMemo(() => monthsFor(rows, scope, monthKey), [rows, scope, monthKey]);
  const [openMonth, setOpenMonth] = useState<string | null>(null);
  const [expandedYears, setExpandedYears] = useState<ReadonlySet<string>>(() => new Set());
  const [openRow, setOpenRow] = useState<string | null>(null);
  const [filter, setFilter] = useState<"tutte" | "entrate" | "uscite">("tutte");

  useEffect(() => {
    if (!focusMonth) return;
    const m = focusMonth.slice(0, 7);
    setExpandedYears((cur) => new Set(cur).add(m.slice(0, 4)));
    setOpenMonth(m);
  }, [focusMonth]);

  const wrap: RowActions = {
    ...actions,
    onDelete: (tx) => { actions.onDelete(tx); setOpenRow(null); },
    onEdit: (tx) => { actions.onEdit(tx); setOpenRow(null); },
    onDeleteRule: (id) => { actions.onDeleteRule(id); setOpenRow(null); },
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
    const shown = list.filter((t) => {
      if (filter === "tutte") return true;
      const v = signed(t, scope);
      return filter === "entrate" ? v > 0 : v < 0;
    });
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
            {([["tutte", "Tutti"], ["entrate", "Entrate"], ["uscite", "Uscite"]] as const).map(([v, label]) => (
              <button
                key={v}
                type="button"
                aria-pressed={filter === v}
                onClick={() => setFilter(v)}
                className="filter-chip rounded-full px-3 py-1 text-xs font-medium"
                style={filter === v ? { background: "var(--text)", color: "var(--bg)" } : { background: "var(--surface-alt)", color: "var(--text)" }}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
        {shown.length === 0 ? (
          <p className="mt-3 text-sm text-[var(--dim)]">
            {list.length === 0 ? `Nessun movimento in ${monthLabel(month).toLowerCase()}.` : "Nessun movimento con questo filtro."}
          </p>
        ) : (
          <ul className="card mt-2 divide-y divide-[var(--border)]">
            {shown.map((tx) => (
              <TxRow key={tx.id} tx={tx} scope={scope} hidden={hidden} open={openRow === tx.id} onToggle={() => setOpenRow((c) => (c === tx.id ? null : tx.id))} actions={wrap} />
            ))}
          </ul>
        )}
      </div>
    );
  };

  return (
    <section aria-label="Storico">
      <h2 className="section-title flex items-center gap-2 px-1 text-base font-semibold">
        <HistoryIcon size={17} aria-hidden /> Storico
      </h2>
      <div className="card mt-3 overflow-hidden">
        <ul className="divide-y divide-[var(--border)]">
          {years.map((y) => {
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
                            onClick={() => { setFilter("tutte"); setOpenRow(null); setOpenMonth((c) => (c === m.month ? null : m.month)); }}
                            aria-expanded={mOpen}
                            className="row-btn block w-full py-3 pl-7 pr-4 text-left"
                            style={mOpen ? { background: "var(--surface-alt)" } : undefined}
                          >
                            <span className="flex items-center gap-2">
                              <span className="min-w-0 flex-1 truncate text-base font-semibold">
                                {monthName(m.month)}
                                {m.month === monthKey && (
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
      {rows.length === 0 && <p className="mt-3 px-1 text-sm text-[var(--dim)]">{emptyText}</p>}
    </section>
  );
}
