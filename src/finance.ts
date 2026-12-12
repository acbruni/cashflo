import {
  accountIdOf,
  accountOf,
  activeBankAccounts,
  bankIdOf,
  currentMonthKey,
  dayInMonth,
  shiftMonthKey,
  todayLocal,
  type Ledger,
  type Rule,
  type Tx,
} from "./ledger";

export type Scope = string;

export const liveTx = (l: Ledger) => l.transactions.filter((t) => !t.deleted);
export const liveRules = (l: Ledger) => l.rules.filter((r) => !r.deleted);

export function signed(tx: Tx, scope: Scope): number {
  if (tx.kind === "trasferimento") {
    if (scope === "tutto") return 0;
    const toCash = accountOf(tx) === "contanti";
    if (scope === "contanti") return toCash ? tx.amountCents : -tx.amountCents;
    if (bankIdOf(tx) !== scope) return 0;
    return toCash ? -tx.amountCents : tx.amountCents;
  }
  if (scope !== "tutto" && accountIdOf(tx) !== scope) return 0;
  return tx.kind === "entrata" ? tx.amountCents : -tx.amountCents;
}

export function inScope(tx: Tx, scope: Scope): boolean {
  if (scope === "tutto") return true;
  if (tx.kind === "trasferimento") return scope === "contanti" || bankIdOf(tx) === scope;
  return accountIdOf(tx) === scope;
}

export function initialFor(l: Ledger, scope: Scope): number {
  const accounts = activeBankAccounts(l);
  if (scope === "contanti") return l.initialCashCents;
  if (scope === "tutto") return accounts.reduce((s, a) => s + a.initialBalanceCents, 0) + l.initialCashCents;
  return accounts.find((a) => a.id === scope)?.initialBalanceCents ?? 0;
}

export function balanceAt(l: Ledger, scope: Scope, iso: string): number {
  let b = initialFor(l, scope);
  for (const t of liveTx(l)) if (t.date <= iso) b += signed(t, scope);
  return b;
}

export type MonthAgg = { month: string; inc: number; exp: number; count: number };

export function monthsFor(rows: Tx[], scope: Scope, nowKey: string) {
  const byMonth = new Map<string, MonthAgg>();
  for (const tx of rows) {
    if (!inScope(tx, scope)) continue;
    const v = signed(tx, scope);
    const m = tx.date.slice(0, 7);
    const b = byMonth.get(m) ?? { month: m, inc: 0, exp: 0, count: 0 };
    if (v > 0) b.inc += v;
    else b.exp += -v;
    b.count++;
    byMonth.set(m, b);
  }
  if (!byMonth.has(nowKey)) byMonth.set(nowKey, { month: nowKey, inc: 0, exp: 0, count: 0 });
  const months = [...byMonth.values()].sort((a, b) => b.month.localeCompare(a.month));
  const years: { year: string; inc: number; exp: number; months: MonthAgg[] }[] = [];
  for (const m of months) {
    const y = m.month.slice(0, 4);
    let g = years[years.length - 1];
    if (!g || g.year !== y) {
      g = { year: y, inc: 0, exp: 0, months: [] };
      years.push(g);
    }
    g.inc += m.inc;
    g.exp += m.exp;
    g.months.push(m);
  }
  return { years, current: byMonth.get(nowKey)! };
}

function nextDates(rule: Rule, fromIso: string, toIso: string): string[] {
  const out: string[] = [];
  const step = rule.every === "anno" ? 12 : 1;
  let key = rule.startMonth;
  for (let guard = 0; guard < 1200 && key <= toIso.slice(0, 7); guard++) {
    const d = dayInMonth(key, rule.day);
    if (d > fromIso && d <= toIso) out.push(d);
    key = shiftMonthKey(key, step);
  }
  return out;
}

export function monthlyCost(rule: Rule): number {
  return rule.every === "anno" ? Math.round(rule.amountCents / 12) : rule.amountCents;
}

export function nextDateOf(rule: Rule): string | null {
  const until = shiftMonthKey(currentMonthKey(), 25) + "-28";
  return nextDates(rule, shiftDay(todayLocal(), -1), until)[0] ?? null;
}

export function shiftDay(iso: string, delta: number): string {
  const d = new Date(`${iso}T00:00:00`);
  d.setDate(d.getDate() + delta);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
