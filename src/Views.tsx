import { useMemo, useState, type ReactNode } from "react";
import {
  ArrowDownLeft,
  ArrowDownToLine,
  ArrowUpFromLine,
  ArrowUpRight,
  Banknote,
  CalendarClock,
  ChevronLeft,
  ChevronRight,
  Eye,
  EyeOff,
  Landmark,
  Pencil,
  Plus,
  Repeat,
  Target,
  Trash2,
} from "lucide-react";
import {
  balanceAt,
  budgetStatus,
  futureOneOff,
  liveRules,
  liveTx,
  monthlyCost,
  monthsFor,
  nextDateOf,
  shiftDay,
  signed,
  upcoming,
  type BudgetStatus,
  type Scope,
} from "./finance";
import { HistorySection, type RowActions } from "./History";
import { accountOf, ALL_EXPENSES, currentMonthKey, shiftMonthKey, todayLocal, type Account, type Budget, type Ledger, type MoneyKind, type Rule } from "./ledger";
import { fmt, fmtSigned, monthLabel, monthName } from "./ui";

export type Tab = "conto" | "contanti" | "budget";

export type ViewProps = {
  ledger: Ledger;
  hidden: boolean;
  setHidden: (fn: (v: boolean) => boolean) => void;
  monthKey: string;
  actions: RowActions;
  focusMonth: string | null;
  go: (t: Tab) => void;
  onAdd: (kind: MoneyKind, account: Account) => void;
  onRule: (rule: Rule | null) => void;
  onTransfer: (dir: "prelievo" | "versamento") => void;
  onBudget: (b: Budget | null) => void;
  onAddTo: (category: string) => void;
  onDeleteBudget: (b: Budget, txIds: string[]) => void;
  onSettings: () => void;
};

const shortDate = (iso: string) => new Intl.DateTimeFormat("it-IT", { day: "numeric", month: "short" }).format(new Date(`${iso}T00:00:00`));
const endOfMonth = (key: string) => {
  const [y = 1970, m = 1] = key.split("-").map(Number);
  return `${key}-${String(new Date(y, m, 0).getDate()).padStart(2, "0")}`;
};
const daysLeftInMonth = () => {
  const d = new Date();
  return new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate() - d.getDate() + 1;
};

function EyeButton({ hidden, setHidden }: { hidden: boolean; setHidden: ViewProps["setHidden"] }) {
  return (
    <button
      type="button"
      onClick={() => setHidden((v) => !v)}
      aria-pressed={hidden}
      aria-label={hidden ? "Mostra gli importi" : "Nascondi gli importi"}
      className="icon-btn flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[var(--surface-alt)]"
    >
      {hidden ? <EyeOff size={21} aria-hidden /> : <Eye size={21} aria-hidden />}
    </button>
  );
}

function Hero({ label, cents, hidden, setHidden, children }: { label: string; cents: number; hidden: boolean; setHidden: ViewProps["setHidden"]; children?: ReactNode }) {
  return (
    <section aria-label={label} className="card hero overflow-hidden p-5">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-sm font-medium text-[var(--dim)]">{label}</p>
          <p
            className="font-display mt-1 truncate text-[44px] font-semibold leading-none tabular-nums sm:text-5xl"
            style={{ color: hidden ? "var(--dim)" : cents < 0 ? "var(--expense)" : "var(--text)" }}
          >
            {fmt(cents, hidden)}
          </p>
        </div>
        <EyeButton hidden={hidden} setHidden={setHidden} />
      </div>
      {children}
    </section>
  );
}

function Stat({ label, cents, hidden, tone, icon }: { label: string; cents: number; hidden: boolean; tone: "in" | "out" | "neutral"; icon: ReactNode }) {
  const bg = tone === "in" ? "var(--accent-soft)" : tone === "out" ? "var(--expense-soft)" : "var(--surface-alt)";
  const fg = tone === "in" ? "var(--accent)" : tone === "out" ? "var(--expense)" : "var(--dim)";
  return (
    <div className="stat min-w-0 rounded-2xl px-3 py-2.5" style={{ background: bg }}>
      <p className="flex items-center gap-1 truncate text-xs font-medium" style={{ color: fg }}>{icon} {label}</p>
      <p className="font-display mt-0.5 truncate text-xl font-semibold tabular-nums">{fmt(cents, hidden)}</p>
    </div>
  );
}

function CardTitle({ icon, title, action }: { icon: ReactNode; title: string; action?: ReactNode }) {
  return (
    <div className="flex items-center gap-2">
      <h2 className="flex min-w-0 flex-1 items-center gap-2 text-base font-semibold">
        {icon}
        <span className="truncate">{title}</span>
      </h2>
      {action}
    </div>
  );
}

function AddCard({ title, onClick }: { title: string; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className="card add-card mb-6 flex w-full items-center gap-3 px-4 py-3.5 text-left">
      <span
        className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full shadow-sm"
        style={{ background: "var(--accent)", color: "var(--on-accent)" }}
      >
        <Plus size={21} aria-hidden />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-base font-semibold">{title}</span>
      </span>
      <ChevronRight size={20} aria-hidden className="shrink-0 text-[var(--dim)]" />
    </button>
  );
}

export function Fab({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className="m3-fab" aria-label={label}>
      <Plus size={22} aria-hidden />
      <span>{label}</span>
    </button>
  );
}

function PageLayout({ side, main }: { side: ReactNode; main: ReactNode }) {
  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(340px,420px)_1fr] lg:gap-8">
      <div className="min-w-0 space-y-4">{side}</div>
      <div className="min-w-0 space-y-4">{main}</div>
    </div>
  );
}

function RuleRow({ rule, hidden, onClick }: { rule: Rule; hidden: boolean; onClick: () => void }) {
  const next = nextDateOf(rule);
  const income = rule.kind === "entrata";
  const when = rule.every === "anno" ? "ogni anno" : "ogni mese";
  return (
    <li>
      <button type="button" onClick={onClick} className="row-btn flex w-full items-center gap-3 px-4 py-2.5 text-left">
        <span
          aria-hidden
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-sm font-semibold"
          style={{ background: income ? "var(--accent-soft)" : "var(--expense-soft)", color: income ? "var(--accent)" : "var(--expense)" }}
        >
          {(rule.note || rule.category).charAt(0).toUpperCase()}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[15px] font-medium">{rule.note || rule.category}</span>
          <span className="block truncate text-[13px] text-[var(--dim)]">{rule.category} · {when}</span>
        </span>
        <span className="shrink-0 text-right">
          <span className="font-display block text-lg font-semibold tabular-nums" style={{ color: hidden ? "var(--dim)" : income ? "var(--accent)" : "var(--expense)" }}>
            {hidden ? fmt(0, true) : `${income ? "+" : "−"}${fmt(rule.amountCents, false)}`}
          </span>
          {next && <span className="block text-[12px] text-[var(--dim)]">prossimo {shortDate(next)}</span>}
        </span>
      </button>
    </li>
  );
}

export function AccountView(p: ViewProps) {
  const { ledger, hidden, monthKey } = p;
  const today = todayLocal();
  const balance = balanceAt(ledger, "conto", today);
  const endBalance = balanceAt(ledger, "conto", endOfMonth(monthKey));
  const rules = useMemo(
    () =>
      liveRules(ledger)
        .filter((r) => r.active && r.kind === "spesa" && accountOf(r) === "conto")
        .sort((a, b) => (nextDateOf(a) ?? "9").localeCompare(nextDateOf(b) ?? "9")),
    [ledger],
  );
  const monthlyOut = rules.reduce((s, r) => s + monthlyCost(r), 0);
  const horizon = shiftDay(today, 30);
  const next30 = useMemo(() => {
    const occ = upcoming(ledger, "conto", horizon).map((o) => ({ key: `${o.rule.id}${o.date}`, date: o.date, name: o.rule.note || o.rule.category, cents: o.kind === "entrata" ? o.amountCents : -o.amountCents, recurring: true }));
    const one = futureOneOff(ledger, "conto", horizon).map((t) => ({ key: t.id, date: t.date, name: t.kind === "trasferimento" ? "Versamento" : t.category, cents: signed(t, "conto"), recurring: false }));
    return [...occ, ...one].sort((a, b) => a.date.localeCompare(b.date));
  }, [ledger, horizon]);
  const next30Total = next30.reduce((s, x) => s + x.cents, 0);
  const cur = useMemo(() => monthsFor(liveTx(ledger), "conto", monthKey).current, [ledger, monthKey]);

  return (
    <PageLayout
      side={
        <>
          <Hero label="Saldo del conto" cents={balance} hidden={hidden} setHidden={p.setHidden}>
            <div className="mt-5 grid grid-cols-2 gap-2">
              <Stat label={`Entrate · ${monthName(monthKey).toLowerCase()}`} cents={cur.inc} hidden={hidden} tone="in" icon={<ArrowUpRight size={14} aria-hidden />} />
              <Stat label={`Uscite · ${monthName(monthKey).toLowerCase()}`} cents={cur.exp} hidden={hidden} tone="out" icon={<ArrowDownLeft size={14} aria-hidden />} />
            </div>
            <p className="mt-3 flex items-center justify-between gap-2 px-1 text-sm text-[var(--dim)]">
              <span>Previsto a fine mese</span>
              <span className="font-semibold tabular-nums" style={{ color: hidden ? "var(--dim)" : endBalance < 0 ? "var(--expense)" : "var(--text)" }}>{fmt(endBalance, hidden)}</span>
            </p>
          </Hero>

          <section aria-label="Abbonamenti" className="card overflow-hidden">
            <div className="px-4 pb-3 pt-4">
              <CardTitle
                icon={<Repeat size={17} aria-hidden />}
                title="Abbonamenti"
                action={
                  <span className="flex items-center gap-2">
                    {rules.length > 0 && <span className="text-sm tabular-nums text-[var(--dim)]">{fmt(monthlyOut, hidden)}/mese</span>}
                    <button type="button" onClick={() => p.onRule(null)} aria-label="Nuovo abbonamento" className="icon-btn flex h-8 w-8 items-center justify-center rounded-full bg-[var(--surface-alt)]">
                      <Plus size={17} aria-hidden />
                    </button>
                  </span>
                }
              />
            </div>
            {rules.length > 0 && (
              <ul className="divide-y divide-[var(--border)] border-t border-[var(--border)]">
                {rules.map((r) => <RuleRow key={r.id} rule={r} hidden={hidden} onClick={() => p.onRule(r)} />)}
              </ul>
            )}
          </section>

          <section aria-label="Prossimi 30 giorni" className="card p-4">
            <CardTitle
              icon={<CalendarClock size={17} aria-hidden />}
              title="Prossimi 30 giorni"
              action={next30.length > 0 ? <span className="font-display text-lg font-semibold tabular-nums" style={{ color: hidden ? "var(--dim)" : next30Total < 0 ? "var(--expense)" : "var(--accent)" }}>{fmtSigned(next30Total, hidden)}</span> : undefined}
            />
            {next30.length === 0 ? (
              <p className="mt-2 text-sm text-[var(--dim)]">Nessun addebito.</p>
            ) : (
              <ul className="mt-2 space-y-1.5">
                {next30.slice(0, 6).map((x) => (
                  <li key={x.key} className="flex items-center gap-3 text-sm">
                    <span className="w-14 shrink-0 tabular-nums text-[var(--dim)]">{shortDate(x.date)}</span>
                    <span className="min-w-0 flex-1 truncate">{x.name}</span>
                    <span className="shrink-0 font-medium tabular-nums" style={{ color: hidden ? "var(--dim)" : x.cents < 0 ? "var(--expense)" : "var(--accent)" }}>{fmtSigned(x.cents, hidden)}</span>
                  </li>
                ))}
                {next30.length > 6 && <li className="text-xs text-[var(--dim)]">e altri {next30.length - 6}</li>}
              </ul>
            )}
          </section>
        </>
      }
      main={
        <>
          <div>
            <AddCard title="Aggiungi movimento" onClick={() => p.onAdd("spesa", "conto")} />
            <HistorySection ledger={ledger} scope="conto" hidden={hidden} monthKey={monthKey} actions={p.actions} focusMonth={p.focusMonth} emptyText="" />
          </div>
        </>
      }
    />
  );
}

export function CashView(p: ViewProps) {
  const { ledger, hidden, monthKey } = p;
  const today = todayLocal();
  const balance = balanceAt(ledger, "contanti", today);
  const month = useMemo(() => {
    let inc = 0;
    let exp = 0;
    const by = new Map<string, number>();
    for (const t of liveTx(ledger)) {
      if (!t.date.startsWith(monthKey) || accountOf(t) !== "contanti" || t.kind === "trasferimento") continue;
      if (t.kind === "entrata") inc += t.amountCents;
      else {
        exp += t.amountCents;
        by.set(t.category, (by.get(t.category) ?? 0) + t.amountCents);
      }
    }
    return { inc, exp, cats: [...by.entries()].sort((a, b) => b[1] - a[1]) };
  }, [ledger, monthKey]);
  const m = monthName(monthKey).toLowerCase();

  return (
    <PageLayout
      side={
        <>
          <Hero label="Contanti" cents={balance} hidden={hidden} setHidden={p.setHidden}>
            <div className="mt-5 grid grid-cols-2 gap-2">
              <Stat label={`Entrate · ${m}`} cents={month.inc} hidden={hidden} tone="in" icon={<ArrowUpRight size={14} aria-hidden />} />
              <Stat label={`Uscite · ${m}`} cents={month.exp} hidden={hidden} tone="out" icon={<ArrowDownLeft size={14} aria-hidden />} />
            </div>
          </Hero>
          {month.cats.length > 0 && (
            <section aria-label="In cosa" className="card p-4">
              <CardTitle icon={<Banknote size={17} aria-hidden />} title={`In cosa · ${m}`} />
              <ul className="mt-3 space-y-3">
                {month.cats.map(([cat, cents]) => {
                  const pct = month.exp > 0 ? Math.round((cents / month.exp) * 100) : 0;
                  return (
                    <li key={cat}>
                      <div className="flex items-baseline justify-between gap-3 text-sm">
                        <span className="min-w-0 truncate font-medium">{cat}</span>
                        <span className="shrink-0 tabular-nums">{fmt(cents, hidden)}</span>
                      </div>
                      <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-[var(--surface-alt)]" aria-hidden>
                        <div className="h-full rounded-full bg-[var(--expense)]" style={{ width: `${Math.max(pct, 3)}%`, opacity: hidden ? 0.3 : 0.85 }} />
                      </div>
                    </li>
                  );
                })}
              </ul>
            </section>
          )}
        </>
      }
      main={
        <div>
          <AddCard title="Aggiungi movimento" onClick={() => p.onAdd("spesa", "contanti")} />
          <HistorySection ledger={ledger} scope="contanti" hidden={hidden} monthKey={monthKey} actions={p.actions} focusMonth={p.focusMonth} emptyText="" />
        </div>
      }
    />
  );
}

function BudgetCard({ s, hidden, onEdit, onAdd, onDelete }: { s: BudgetStatus; hidden: boolean; onEdit: () => void; onAdd: () => void; onDelete: () => void }) {
  const [open, setOpen] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const left = s.limit - s.spent;
  const over = left < 0;
  const color = over ? "var(--expense)" : "var(--accent)";
  return (
    <li className="card overflow-hidden">
      <button type="button" onClick={() => setOpen((v) => !v)} aria-expanded={open} className="row-btn block w-full px-4 pb-3 pt-4 text-left">
        <span className="flex items-baseline gap-3">
          <span className="min-w-0 flex-1 truncate text-[17px] font-semibold">{s.label}</span>
          <span className="shrink-0 text-right">
            <span className="text-[12px] text-[var(--dim)]">{over ? "sforato di " : "restano "}</span>
            <span className="font-display text-xl font-bold tabular-nums" style={{ color: hidden ? "var(--dim)" : over ? "var(--expense)" : "var(--text)" }}>
              {fmt(Math.abs(left), hidden)}
            </span>
          </span>
        </span>
        <div className="mt-3 h-2 overflow-hidden rounded-full bg-[var(--surface-alt)]" aria-hidden>
          <div className="h-full rounded-full" style={{ width: `${Math.min(100, Math.max(s.spent > 0 ? 3 : 0, s.ratio * 100))}%`, background: hidden ? "var(--dim)" : color, opacity: hidden ? 0.35 : 1 }} />
        </div>
        <span className="mt-2 flex items-center justify-between text-[13px] tabular-nums text-[var(--dim)]">
          <span>{fmt(s.spent, hidden)} di {fmt(s.limit, hidden)}</span>
          {s.txs.length > 0 && (
            <span className="flex items-center gap-0.5">
              {s.txs.length} {s.txs.length === 1 ? "spesa" : "spese"}
              <ChevronRight size={15} aria-hidden className="transition-transform" style={open ? { transform: "rotate(90deg)" } : undefined} />
            </span>
          )}
        </span>
      </button>
      {open && s.txs.length > 0 && (
        <ul className="space-y-1.5 border-t border-[var(--border)] px-4 py-3">
          {s.txs.slice(0, 10).map((t) => (
            <li key={t.id} className="flex items-center gap-3 text-sm">
              <span className="w-14 shrink-0 tabular-nums text-[var(--dim)]">{shortDate(t.date)}</span>
              <span className="min-w-0 flex-1 truncate">{t.note || t.category}</span>
              <span className="shrink-0 tabular-nums">{fmt(t.amountCents, hidden)}</span>
            </li>
          ))}
        </ul>
      )}
      {confirm ? (
        <div className="flex items-center gap-2 border-t border-[var(--border)] px-4 py-2.5">
          <span className="min-w-0 flex-1 text-sm">
            Eliminare il budget{s.txs.length > 0 ? ` e ${s.txs.length === 1 ? "la sua spesa" : `le sue ${s.txs.length} spese`}` : ""}?
          </span>
          <button type="button" onClick={() => setConfirm(false)} className="btn !py-1.5 text-sm">Annulla</button>
          <button type="button" onClick={onDelete} className="btn !bg-[var(--expense)] !py-1.5 text-sm !text-white">Elimina</button>
        </div>
      ) : (
        <div className="grid grid-cols-3 border-t border-[var(--border)]">
          <button type="button" onClick={onAdd} disabled={s.budget.category === ALL_EXPENSES} className="row-btn flex items-center justify-center gap-1.5 py-2.5 text-sm font-semibold text-[var(--accent)] disabled:opacity-40">
            <Plus size={16} aria-hidden /> Spesa
          </button>
          <button type="button" onClick={onEdit} className="row-btn flex items-center justify-center gap-1.5 border-l border-[var(--border)] py-2.5 text-sm font-semibold">
            <Pencil size={15} aria-hidden /> Modifica
          </button>
          <button type="button" onClick={() => setConfirm(true)} className="row-btn flex items-center justify-center gap-1.5 border-l border-[var(--border)] py-2.5 text-sm font-semibold text-[var(--expense)]">
            <Trash2 size={15} aria-hidden /> Elimina
          </button>
        </div>
      )}
    </li>
  );
}

export function BudgetView(p: ViewProps) {
  const { ledger, hidden } = p;
  const status = useMemo(() => budgetStatus(ledger), [ledger, p.monthKey]);

  if (status.length === 0) {
    return (
      <div className="mx-auto max-w-md pt-6 text-center">
        <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-[var(--accent-soft)] text-[var(--accent)]">
          <Target size={28} aria-hidden />
        </span>
        <p className="mt-3 text-[var(--dim)]">Nessun budget</p>
        <button type="button" onClick={() => p.onBudget(null)} className="btn-primary mt-4">
          <Plus size={18} aria-hidden /> Nuovo budget
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {status.map((s) => (
          <BudgetCard key={s.budget.id} s={s} hidden={hidden} onEdit={() => p.onBudget(s.budget)} onAdd={() => p.onAddTo(s.budget.category)} onDelete={() => p.onDeleteBudget(s.budget, s.txs.map((t) => t.id))} />
        ))}
      </ul>
    </div>
  );
}

export const TABS: { id: Tab; label: string; icon: (s: number) => ReactNode }[] = [
  { id: "conto", label: "Conto", icon: (s) => <Landmark size={s} aria-hidden /> },
  { id: "contanti", label: "Contanti", icon: (s) => <Banknote size={s} aria-hidden /> },
  { id: "budget", label: "Budget", icon: (s) => <Target size={s} aria-hidden /> },
];

export type { Scope };
