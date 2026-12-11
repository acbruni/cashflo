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
  LayoutGrid,
  PiggyBank,
  Plus,
  Repeat,
  Target,
} from "lucide-react";
import { ChartCard } from "./charts";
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

export type Tab = "panoramica" | "conto" | "contanti" | "budget";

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

function Hero({ label, cents, hidden, setHidden, children, tone = "accent" }: { label: string; cents: number; hidden: boolean; setHidden: ViewProps["setHidden"]; children?: ReactNode; tone?: "accent" | "cash" }) {
  return (
    <section aria-label={label} className={`card hero ${tone === "cash" ? "hero-cash" : ""} overflow-hidden p-5`}>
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

function Stat({ label, cents, hidden, tone, icon }: { label: string; cents: number; hidden: boolean; tone: "in" | "out" | "neutral" | "cash"; icon: ReactNode }) {
  const bg = tone === "in" ? "var(--accent-soft)" : tone === "out" ? "var(--expense-soft)" : tone === "cash" ? "var(--cash-soft)" : "var(--surface-alt)";
  const fg = tone === "in" ? "var(--accent)" : tone === "out" ? "var(--expense)" : tone === "cash" ? "var(--cash)" : "var(--dim)";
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

function AddCard({ title, subtitle, onClick, tone = "accent" }: { title: string; subtitle: string; onClick: () => void; tone?: "accent" | "cash" }) {
  return (
    <button type="button" onClick={onClick} className="card add-card mb-6 flex w-full items-center gap-3 px-4 py-3.5 text-left">
      <span
        className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full shadow-sm"
        style={{ background: tone === "cash" ? "var(--cash)" : "var(--accent)", color: tone === "cash" ? "var(--on-cash)" : "var(--on-accent)" }}
      >
        <Plus size={21} aria-hidden />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-base font-semibold">{title}</span>
        <span className="block text-sm text-[var(--dim)]">{subtitle}</span>
      </span>
      <ChevronRight size={20} aria-hidden className="shrink-0 text-[var(--dim)]" />
    </button>
  );
}

export function Fab({ label, onClick, tone = "accent" }: { label: string; onClick: () => void; tone?: "accent" | "cash" }) {
  return (
    <button type="button" onClick={onClick} className={`m3-fab ${tone === "cash" ? "m3-fab-cash" : ""}`} aria-label={label}>
      <Plus size={22} aria-hidden />
      <span>{label}</span>
    </button>
  );
}

function BudgetBar({ s, hidden }: { s: BudgetStatus; hidden: boolean }) {
  const color = s.state === "sforato" ? "var(--expense)" : s.state === "attenzione" ? "var(--warn)" : "var(--accent)";
  const pct = Math.min(100, Math.round(s.ratio * 100));
  return (
    <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-[var(--surface-alt)]" aria-hidden>
      <div className="h-full rounded-full transition-[width]" style={{ width: `${Math.max(pct, s.spent > 0 ? 3 : 0)}%`, background: hidden ? "var(--dim)" : color, opacity: hidden ? 0.35 : 1 }} />
    </div>
  );
}

function budgetNote(s: BudgetStatus, hidden: boolean) {
  if (s.state === "sforato") return { text: `Sforato di ${fmt(s.spent - s.limit, hidden)}`, color: "var(--expense)" };
  if (s.state === "attenzione") return { text: `Restano ${fmt(s.limit - s.spent, hidden)}`, color: "var(--warn)" };
  return { text: `Restano ${fmt(s.limit - s.spent, hidden)}`, color: "var(--dim)" };
}

function PageLayout({ side, main }: { side: ReactNode; main: ReactNode }) {
  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(340px,420px)_1fr] lg:gap-8">
      <div className="min-w-0 space-y-4">{side}</div>
      <div className="min-w-0 space-y-4">{main}</div>
    </div>
  );
}

export function Overview(p: ViewProps) {
  const { ledger, hidden, monthKey } = p;
  const today = todayLocal();
  const total = balanceAt(ledger, "tutto", today);
  const conto = balanceAt(ledger, "conto", today);
  const cash = balanceAt(ledger, "contanti", today);
  const cur = useMemo(() => monthsFor(liveTx(ledger), "tutto", monthKey).current, [ledger, monthKey]);
  const saved = cur.inc - cur.exp;
  const rate = cur.inc > 0 ? Math.round((saved / cur.inc) * 100) : null;
  const budgets = useMemo(() => budgetStatus(ledger).filter((b) => b.phase === "attivo"), [ledger, monthKey]);
  const month = monthName(monthKey).toLowerCase();

  return (
    <PageLayout
      side={
        <>
          <Hero label="Saldo totale" cents={total} hidden={hidden} setHidden={p.setHidden}>
            <div className="mt-5 grid grid-cols-2 gap-2">
              <button type="button" onClick={() => p.go("conto")} className="tile rounded-2xl bg-[var(--surface-alt)] px-3 py-2.5 text-left">
                <span className="flex items-center gap-1 text-xs font-medium text-[var(--dim)]"><Landmark size={14} aria-hidden /> Conto</span>
                <span className="font-display mt-0.5 block truncate text-xl font-semibold tabular-nums">{fmt(conto, hidden)}</span>
              </button>
              <button type="button" onClick={() => p.go("contanti")} className="tile rounded-2xl bg-[var(--surface-alt)] px-3 py-2.5 text-left">
                <span className="flex items-center gap-1 text-xs font-medium text-[var(--dim)]"><Banknote size={14} aria-hidden /> Contanti</span>
                <span className="font-display mt-0.5 block truncate text-xl font-semibold tabular-nums">{fmt(cash, hidden)}</span>
              </button>
            </div>
          </Hero>

          <section aria-label="Questo mese" className="card p-4">
            <CardTitle icon={<PiggyBank size={17} aria-hidden />} title={`${monthName(monthKey)} in breve`} />
            <div className="mt-3 grid grid-cols-2 gap-2">
              <Stat label="Entrate" cents={cur.inc} hidden={hidden} tone="in" icon={<ArrowUpRight size={14} aria-hidden />} />
              <Stat label="Uscite" cents={cur.exp} hidden={hidden} tone="out" icon={<ArrowDownLeft size={14} aria-hidden />} />
            </div>
            <div className="mt-3 flex items-baseline justify-between gap-3 px-1">
              <span className="text-sm text-[var(--dim)]">{saved >= 0 ? "Risparmiati" : "Speso più di quanto entrato"}</span>
              <span className="font-display text-xl font-semibold tabular-nums" style={{ color: hidden ? "var(--dim)" : saved < 0 ? "var(--expense)" : "var(--accent)" }}>
                {fmtSigned(saved, hidden)}
              </span>
            </div>
            {rate !== null && saved > 0 && (
              <>
                <div className="mt-2 h-2 overflow-hidden rounded-full bg-[var(--surface-alt)]" aria-hidden>
                  <div className="h-full rounded-full bg-[var(--accent)]" style={{ width: `${Math.min(100, rate)}%`, opacity: hidden ? 0.35 : 1 }} />
                </div>
                <p className="mt-1.5 px-1 text-xs text-[var(--dim)]">Hai messo da parte il {hidden ? "••" : `${rate}%`} di quello che è entrato a {month}.</p>
              </>
            )}
          </section>

          <section aria-label="Budget" className="card p-4">
            <CardTitle
              icon={<Target size={17} aria-hidden />}
              title="Budget"
              action={budgets.length > 0 ? <button type="button" onClick={() => p.go("budget")} className="text-sm font-medium text-[var(--accent)]">Vedi tutti</button> : undefined}
            />
            {budgets.length === 0 ? (
              <button type="button" onClick={() => p.onBudget(null)} className="mt-3 flex w-full items-center gap-3 rounded-2xl border border-dashed border-[var(--border)] px-3 py-3 text-left text-sm">
                <Plus size={16} aria-hidden className="shrink-0 text-[var(--accent)]" />
                <span>Metti da parte una cifra, per esempio 50 € per i regali, e guarda se ci resti dentro.</span>
              </button>
            ) : (
              <ul className="mt-3 space-y-3">
                {budgets.slice(0, 4).map((s) => {
                  const n = budgetNote(s, hidden);
                  return (
                    <li key={s.budget.id}>
                      <button type="button" className="block w-full text-left" onClick={() => p.go("budget")}>
                        <span className="flex items-baseline justify-between gap-3 text-sm">
                          <span className="min-w-0 truncate font-medium">{s.label}</span>
                          <span className="shrink-0 tabular-nums" style={{ color: n.color }}>{n.text}</span>
                        </span>
                        <BudgetBar s={s} hidden={hidden} />
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        </>
      }
      main={
        <>
          <ChartCard ledger={ledger} scope="tutto" hidden={hidden} monthKey={monthKey} forecast />
          <div className="pt-2">
            <AddCard title="Aggiungi movimento" subtitle="Entrata o uscita, dal conto o in contanti" onClick={() => p.onAdd("spesa", "conto")} />
            <HistorySection ledger={ledger} scope="tutto" hidden={hidden} monthKey={monthKey} actions={p.actions} focusMonth={p.focusMonth} emptyText="Non hai ancora registrato nessun movimento. Tocca «Aggiungi movimento» per iniziare, oppure importa un CSV o un backup dalle Impostazioni." />
          </div>
        </>
      }
    />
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
        .filter((r) => r.active && accountOf(r) === "conto")
        .sort((a, b) => (nextDateOf(a) ?? "9").localeCompare(nextDateOf(b) ?? "9")),
    [ledger],
  );
  const monthlyOut = rules.filter((r) => r.kind === "spesa").reduce((s, r) => s + monthlyCost(r), 0);
  const monthlyIn = rules.filter((r) => r.kind === "entrata").reduce((s, r) => s + monthlyCost(r), 0);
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

          <section aria-label="Abbonamenti e ricorrenti" className="card overflow-hidden">
            <div className="px-4 pb-2 pt-4">
              <CardTitle
                icon={<Repeat size={17} aria-hidden />}
                title="Abbonamenti e ricorrenti"
                action={
                  <button type="button" onClick={() => p.onRule(null)} className="btn !py-1.5 text-sm">
                    <Plus size={15} aria-hidden /> Aggiungi
                  </button>
                }
              />
              {rules.length > 0 && (
                <p className="mt-1 text-sm text-[var(--dim)]">
                  {monthlyOut > 0 && <>Costano <b className="text-[var(--expense)]">{fmt(monthlyOut, hidden)}</b> al mese</>}
                  {monthlyOut > 0 && monthlyIn > 0 && " · "}
                  {monthlyIn > 0 && <>entrano <b className="text-[var(--accent)]">{fmt(monthlyIn, hidden)}</b> al mese</>}
                </p>
              )}
            </div>
            {rules.length === 0 ? (
              <p className="px-4 pb-4 text-sm text-[var(--dim)]">
                Registra qui abbonamenti, affitto, rate e stipendio: vengono aggiunti da soli a ogni scadenza e il grafico mostra come cambierà il saldo.
              </p>
            ) : (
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
              <p className="mt-2 text-sm text-[var(--dim)]">Nessun addebito programmato.</p>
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
          <ChartCard ledger={ledger} scope="conto" hidden={hidden} monthKey={monthKey} forecast title="Saldo del conto e previsione" />
          <div className="pt-2">
            <AddCard title="Aggiungi movimento" subtitle="Entrata o uscita sul conto" onClick={() => p.onAdd("spesa", "conto")} />
            <HistorySection ledger={ledger} scope="conto" hidden={hidden} monthKey={monthKey} actions={p.actions} focusMonth={p.focusMonth} emptyText="Nessun movimento sul conto." />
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
    let spent = 0;
    let withdrawn = 0;
    for (const t of liveTx(ledger)) {
      if (!t.date.startsWith(monthKey)) continue;
      if (t.kind === "spesa" && accountOf(t) === "contanti") spent += t.amountCents;
      if (t.kind === "trasferimento" && accountOf(t) === "contanti") withdrawn += t.amountCents;
    }
    return { spent, withdrawn };
  }, [ledger, monthKey]);
  const m = monthName(monthKey).toLowerCase();

  return (
    <PageLayout
      side={
        <>
          <Hero label="Contanti nel portafoglio" cents={balance} hidden={hidden} setHidden={p.setHidden} tone="cash">
            <div className="mt-5 grid grid-cols-2 gap-2">
              <Stat label={`Spesi · ${m}`} cents={month.spent} hidden={hidden} tone="out" icon={<ArrowDownLeft size={14} aria-hidden />} />
              <Stat label={`Prelevati · ${m}`} cents={month.withdrawn} hidden={hidden} tone="cash" icon={<ArrowDownToLine size={14} aria-hidden />} />
            </div>
            <div className="mt-3 grid grid-cols-2 gap-2">
              <button type="button" onClick={() => p.onTransfer("prelievo")} className="btn justify-center !py-2.5">
                <ArrowDownToLine size={16} aria-hidden /> Prelievo
              </button>
              <button type="button" onClick={() => p.onTransfer("versamento")} className="btn justify-center !py-2.5">
                <ArrowUpFromLine size={16} aria-hidden /> Versamento
              </button>
            </div>
            <button type="button" onClick={p.onSettings} className="mt-3 px-1 text-xs text-[var(--dim)] underline-offset-2 hover:underline">
              Contanti di partenza: {fmt(ledger.initialCashCents, hidden)}
            </button>
          </Hero>
          <section className="card p-4 text-sm text-[var(--dim)]">
            <CardTitle icon={<Banknote size={17} aria-hidden />} title="Come funziona" />
            <p className="mt-2">
              Qui tieni separato il denaro liquido. Un <b className="text-[var(--text)]">prelievo</b> sposta soldi dal conto ai contanti, un <b className="text-[var(--text)]">versamento</b> li riporta sul conto: il saldo totale non cambia. Le spese in contanti scalano solo i contanti e contano nei budget.
            </p>
          </section>
        </>
      }
      main={
        <>
          <ChartCard ledger={ledger} scope="contanti" hidden={hidden} monthKey={monthKey} title="Andamento dei contanti" />
          <div className="pt-2">
            <AddCard title="Spesa in contanti" subtitle="Registra un pagamento in contanti" onClick={() => p.onAdd("spesa", "contanti")} tone="cash" />
            <HistorySection ledger={ledger} scope="contanti" hidden={hidden} monthKey={monthKey} actions={p.actions} focusMonth={p.focusMonth} emptyText="Nessun movimento in contanti. Registra un prelievo o una spesa per iniziare." />
          </div>
        </>
      }
    />
  );
}

const longDate = (iso: string) => new Intl.DateTimeFormat("it-IT", { day: "numeric", month: "long" }).format(new Date(`${iso}T00:00:00`));

function periodText(s: BudgetStatus) {
  if (s.monthly) return `Ogni mese · ${monthName(s.from.slice(0, 7)).toLowerCase()}`;
  const dal = (iso: string) => (/^(1|8|11) /.test(longDate(iso)) ? `Dall'${longDate(iso)}` : `Dal ${longDate(iso)}`);
  const al = (iso: string) => (/^(1|8|11) /.test(longDate(iso)) ? `all'${longDate(iso)}` : `al ${longDate(iso)}`);
  if (s.phase === "futuro") return `${dal(s.from)}${s.to ? ` ${al(s.to)}` : ""}`;
  if (!s.to) return `${dal(s.from)}, senza scadenza`;
  if (s.phase === "concluso") return `${dal(s.from)} ${al(s.to)}`;
  const days = Math.round((new Date(`${s.to}T00:00:00`).getTime() - new Date(`${todayLocal()}T00:00:00`).getTime()) / 86_400_000);
  return days === 0 ? "Scade oggi" : days === 1 ? "Scade domani" : `Fino ${al(s.to)} · ${days} giorni`;
}

function BudgetCard({ s, hidden, onEdit, onAdd }: { s: BudgetStatus; hidden: boolean; onEdit: () => void; onAdd: () => void }) {
  const [open, setOpen] = useState(false);
  const left = s.limit - s.spent;
  const over = left < 0;
  const color = s.state === "sforato" ? "var(--expense)" : s.state === "attenzione" ? "var(--warn)" : "var(--accent)";
  const ended = s.phase === "concluso";
  return (
    <li className="card overflow-hidden">
      <button type="button" onClick={() => setOpen((v) => !v)} aria-expanded={open} className="row-btn block w-full p-4 text-left">
        <span className="flex items-start gap-3">
          <span className="min-w-0 flex-1">
            <span className="block truncate text-[17px] font-semibold">{s.label}</span>
            <span className="block truncate text-[13px] text-[var(--dim)]">{periodText(s)}</span>
          </span>
          <span className="shrink-0 text-right">
            <span className="font-display block text-xl font-semibold tabular-nums" style={{ color: hidden ? "var(--dim)" : over ? "var(--expense)" : "var(--text)" }}>
              {fmt(Math.abs(left), hidden)}
            </span>
            <span className="block text-[12px]" style={{ color: over ? "var(--expense)" : "var(--dim)" }}>
              {over ? "oltre il budget" : ended ? "avanzati" : "restano"}
            </span>
          </span>
        </span>
        <div className="mt-3 h-2.5 overflow-hidden rounded-full bg-[var(--surface-alt)]" aria-hidden>
          <div className="h-full rounded-full" style={{ width: `${Math.min(100, Math.max(s.spent > 0 ? 3 : 0, s.ratio * 100))}%`, background: hidden ? "var(--dim)" : color, opacity: hidden ? 0.35 : 1 }} />
        </div>
        <span className="mt-2 flex items-center justify-between gap-2 text-[13px] text-[var(--dim)]">
          <span><b className="text-[var(--text)]">{fmt(s.spent, hidden)}</b> spesi di {fmt(s.limit, hidden)}</span>
          {ended ? (
            <span className="font-medium" style={{ color: over ? "var(--expense)" : "var(--accent)" }}>{over ? "Sforato" : "Rispettato"}</span>
          ) : (
            <ChevronRight size={16} aria-hidden className="transition-transform" style={open ? { transform: "rotate(90deg)" } : undefined} />
          )}
        </span>
      </button>
      {open && (
        <div className="border-t border-[var(--border)] px-4 pb-4 pt-3">
          {s.txs.length === 0 ? (
            <p className="text-sm text-[var(--dim)]">Ancora nessuna spesa{s.label !== "Tutte le uscite" ? ` nella categoria «${s.label}»` : ""}.</p>
          ) : (
            <ul className="space-y-1.5">
              {s.txs.slice(0, 8).map((t) => (
                <li key={t.id} className="flex items-center gap-3 text-sm">
                  <span className="w-14 shrink-0 tabular-nums text-[var(--dim)]">{shortDate(t.date)}</span>
                  <span className="min-w-0 flex-1 truncate">{t.note || t.category}{accountOf(t) === "contanti" ? " · contanti" : ""}</span>
                  <span className="shrink-0 tabular-nums">{fmt(t.amountCents, hidden)}</span>
                </li>
              ))}
              {s.txs.length > 8 && <li className="text-xs text-[var(--dim)]">e altre {s.txs.length - 8}</li>}
            </ul>
          )}
          <div className="mt-3 flex flex-wrap gap-2">
            {!ended && s.budget.category !== ALL_EXPENSES && (
              <button type="button" onClick={onAdd} className="btn"><Plus size={15} aria-hidden /> Aggiungi spesa</button>
            )}
            <button type="button" onClick={onEdit} className="btn">Modifica</button>
          </div>
        </div>
      )}
    </li>
  );
}

export function BudgetView(p: ViewProps) {
  const { ledger, hidden } = p;
  const status = useMemo(() => budgetStatus(ledger), [ledger, p.monthKey]);
  const [showEnded, setShowEnded] = useState(false);
  const current = status.filter((s) => s.phase !== "concluso");
  const ended = status.filter((s) => s.phase === "concluso");
  const active = status.filter((s) => s.phase === "attivo");
  const left = active.reduce((a, s) => a + Math.max(0, s.limit - s.spent), 0);
  const overCount = active.filter((s) => s.state === "sforato").length;

  if (status.length === 0) {
    return (
      <div className="mx-auto max-w-xl space-y-4">
        <section className="card p-6 text-center">
          <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-[var(--accent-soft)] text-[var(--accent)]">
            <Target size={28} aria-hidden />
          </span>
          <h2 className="mt-4 text-lg font-semibold">Quanto vuoi spendere?</h2>
          <p className="mt-2 text-sm text-[var(--dim)]">
            Metti da parte una cifra per qualcosa, per esempio 50 € per i regali di Natale, e guarda se riesci a restarci dentro. Puoi anche fissare un tetto che si rinnova ogni mese, come 400 € di spesa.
          </p>
          <button type="button" onClick={() => p.onBudget(null)} className="btn-primary mt-5">
            <Plus size={18} aria-hidden /> Crea un budget
          </button>
        </section>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="grid gap-4 lg:grid-cols-[minmax(340px,420px)_1fr] lg:items-start lg:gap-8">
        <Hero label="Ti restano da spendere" cents={left} hidden={hidden} setHidden={p.setHidden}>
          <p className="mt-2 text-sm text-[var(--dim)]">
            {active.length === 1 ? "In 1 budget attivo" : `In ${active.length} budget attivi`}
            {overCount > 0 && <> · <span className="font-medium text-[var(--expense)]">{overCount === 1 ? "1 sforato" : `${overCount} sforati`}</span></>}
          </p>
          <button type="button" onClick={() => p.onBudget(null)} className="btn-primary add-inline mt-4 w-full">
            <Plus size={18} aria-hidden /> Nuovo budget
          </button>
        </Hero>
        <div className="min-w-0 space-y-5">
      {current.length > 0 && (
        <ul className="grid gap-3 sm:grid-cols-2">
          {current.map((s) => (
            <BudgetCard key={s.budget.id} s={s} hidden={hidden} onEdit={() => p.onBudget(s.budget)} onAdd={() => p.onAddTo(s.budget.category)} />
          ))}
        </ul>
      )}

      {ended.length > 0 && (
        <section aria-label="Budget conclusi">
          <button type="button" onClick={() => setShowEnded((v) => !v)} aria-expanded={showEnded} className="section-title flex w-full items-center gap-2 px-1 text-base font-semibold">
            Conclusi <span className="text-sm font-normal text-[var(--dim)]">{ended.length}</span>
            <ChevronRight size={16} aria-hidden className="text-[var(--dim)] transition-transform" style={showEnded ? { transform: "rotate(90deg)" } : undefined} />
          </button>
          {showEnded && (
            <ul className="mt-3 grid gap-3 sm:grid-cols-2">
              {ended.map((s) => (
                <BudgetCard key={s.budget.id} s={s} hidden={hidden} onEdit={() => p.onBudget(s.budget)} onAdd={() => p.onAddTo(s.budget.category)} />
              ))}
            </ul>
          )}
        </section>
      )}
        </div>
      </div>
    </div>
  );
}

export const TABS: { id: Tab; label: string; icon: (s: number) => ReactNode }[] = [
  { id: "panoramica", label: "Panoramica", icon: (s) => <LayoutGrid size={s} aria-hidden /> },
  { id: "conto", label: "Conto", icon: (s) => <Landmark size={s} aria-hidden /> },
  { id: "contanti", label: "Contanti", icon: (s) => <Banknote size={s} aria-hidden /> },
  { id: "budget", label: "Budget", icon: (s) => <Target size={s} aria-hidden /> },
];

export type { Scope };
