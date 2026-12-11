import { useMemo, useState, type ReactNode } from "react";
import {
  ArrowDownLeft,
  ArrowDownToLine,
  ArrowUpFromLine,
  ArrowUpRight,
  Banknote,
  CalendarClock,
  ChevronDown,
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
  futureOneOff,
  liveRules,
  liveTx,
  monthlyCost,
  monthsFor,
  nextDateOf,
  shiftDay,
  signed,
  upcoming,
  type Scope,
} from "./finance";
import { HistorySection, type RowActions } from "./History";
import { accountIdOf, accountOf, activeBankAccounts, todayLocal, type Account, type BankAccount, type Ledger, type MoneyKind, type Rule } from "./ledger";
import { fmt, fmtSigned, monthLabel, monthName } from "./ui";

export type Tab = "conto" | "contanti";

export type ViewProps = {
  ledger: Ledger;
  hidden: boolean;
  setHidden: (fn: (v: boolean) => boolean) => void;
  monthKey: string;
  actions: RowActions;
  focusMonth: string | null;
  go: (t: Tab) => void;
  onAdd: (kind: MoneyKind, account: Account, accountId?: string) => void;
  onRule: (rule: Rule | null, accountId?: string) => void;
  onTransfer: (dir: "prelievo" | "versamento") => void;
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

function FixedAddButton({ onClick }: { onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className="m3-add-fixed">
      <Plus size={22} aria-hidden />
      <span>Nuovo movimento</span>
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

function AccountContent({ p, account, single }: { p: ViewProps; account: BankAccount; single: boolean }) {
  const { ledger, hidden, monthKey } = p;
  const today = todayLocal();
  const balance = balanceAt(ledger, account.id, today);
  const endBalance = balanceAt(ledger, account.id, endOfMonth(monthKey));
  const rules = useMemo(
    () =>
      liveRules(ledger)
        .filter((r) => r.active && r.kind === "spesa" && accountIdOf(r) === account.id)
        .sort((a, b) => (nextDateOf(a) ?? "9").localeCompare(nextDateOf(b) ?? "9")),
    [ledger, account.id],
  );
  const monthlyOut = rules.reduce((s, r) => s + monthlyCost(r), 0);
  const cur = useMemo(() => monthsFor(liveTx(ledger), account.id, monthKey).current, [ledger, account.id, monthKey]);

  return (
    <PageLayout
      side={
        <>
          <Hero label={single ? "Saldo del conto" : `Saldo · ${account.name}`} cents={balance} hidden={hidden} setHidden={p.setHidden}>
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
                    <button type="button" onClick={() => p.onRule(null, account.id)} aria-label="Nuovo abbonamento" className="icon-btn flex h-8 w-8 items-center justify-center rounded-full bg-[var(--surface-alt)]">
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
        </>
      }
      main={
        <>
          <div>
            <AddCard title="Aggiungi movimento" onClick={() => p.onAdd("spesa", "conto", account.id)} />
            <FixedAddButton onClick={() => p.onAdd("spesa", "conto", account.id)} />
            <HistorySection ledger={ledger} scope={account.id} hidden={hidden} monthKey={monthKey} actions={p.actions} focusMonth={p.focusMonth} emptyText="" />
          </div>
        </>
      }
    />
  );
}

export function AccountView(p: ViewProps) {
  const accounts = activeBankAccounts(p.ledger);
  const [openId, setOpenId] = useState<string | null | undefined>(undefined);
  if (accounts.length === 1) return <AccountContent p={p} account={accounts[0]!} single />;
  const open = openId === undefined ? accounts[0]!.id : accounts.some((a) => a.id === openId) ? openId : null;
  return (
    <div className="space-y-4">
      {accounts.map((account) => {
        const isOpen = account.id === open;
        const balance = balanceAt(p.ledger, account.id, todayLocal());
        return (
          <section key={account.id} aria-label={account.name} className="card overflow-hidden">
            <button
              type="button"
              aria-expanded={isOpen}
              onClick={() => setOpenId(isOpen ? null : account.id)}
              className="row-btn flex w-full items-center gap-3.5 px-4 py-4 text-left"
            >
              <span className="settings-icon flex h-[38px] w-[38px] shrink-0 items-center justify-center rounded-[11px] text-white" aria-hidden>
                <Landmark size={19} />
              </span>
              <span className="min-w-0 flex-1 truncate text-[17px] font-semibold">{account.name}</span>
              <span className="font-display shrink-0 text-lg font-semibold tabular-nums" style={{ color: p.hidden ? "var(--dim)" : balance < 0 ? "var(--expense)" : "var(--text)" }}>
                {fmt(balance, p.hidden)}
              </span>
              <ChevronDown size={20} aria-hidden className="shrink-0 text-[var(--dim)] transition-transform" style={isOpen ? { transform: "rotate(180deg)" } : undefined} />
            </button>
            {isOpen && (
              <div className="border-t border-[var(--border)] p-4">
                <AccountContent p={p} account={account} single={false} />
              </div>
            )}
          </section>
        );
      })}
    </div>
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
          <FixedAddButton onClick={() => p.onAdd("spesa", "contanti")} />
          <HistorySection ledger={ledger} scope="contanti" hidden={hidden} monthKey={monthKey} actions={p.actions} focusMonth={p.focusMonth} emptyText="" />
        </div>
      }
    />
  );
}

export const TABS: { id: Tab; label: string; icon: (s: number) => ReactNode }[] = [
  { id: "conto", label: "Conto", icon: (s) => <Landmark size={s} aria-hidden /> },
  { id: "contanti", label: "Contanti", icon: (s) => <Banknote size={s} aria-hidden /> },
];

export type { Scope };
