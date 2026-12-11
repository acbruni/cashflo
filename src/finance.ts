import {
  accountOf,
  ALL_EXPENSES,
  currentMonthKey,
  shiftMonthKey,
  todayLocal,
  type Account,
  type Budget,
  type Ledger,
  type Rule,
  type Tx,
} from "./ledger";

export type Scope = "tutto" | Account;

export const liveTx = (l: Ledger) => l.transactions.filter((t) => !t.deleted);
export const liveRules = (l: Ledger) => l.rules.filter((r) => !r.deleted);
export const liveBudgets = (l: Ledger) => l.budgets.filter((b) => !b.deleted);

export function signed(tx: Tx, scope: Scope): number {
  if (tx.kind === "trasferimento") {
    if (scope === "tutto") return 0;
    return accountOf(tx) === scope ? tx.amountCents : -tx.amountCents;
  }
  if (scope !== "tutto" && accountOf(tx) !== scope) return 0;
  return tx.kind === "entrata" ? tx.amountCents : -tx.amountCents;
}

export function inScope(tx: Tx, scope: Scope): boolean {
  if (scope === "tutto") return true;
  return tx.kind === "trasferimento" || accountOf(tx) === scope;
}

export function initialFor(l: Ledger, scope: Scope): number {
  if (scope === "conto") return l.initialBalanceCents;
  if (scope === "contanti") return l.initialCashCents;
  return l.initialBalanceCents + l.initialCashCents;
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

export type Occurrence = { date: string; rule: Rule; amountCents: number; kind: Rule["kind"] };

export function nextDates(rule: Rule, fromIso: string, toIso: string): string[] {
  const out: string[] = [];
  const step = rule.every === "anno" ? 12 : 1;
  let key = rule.startMonth;
  for (let guard = 0; guard < 1200 && key <= toIso.slice(0, 7); guard++) {
    const [y = 1970, m = 1] = key.split("-").map(Number);
    const day = Math.min(rule.day, new Date(y, m, 0).getDate());
    const d = `${key}-${String(day).padStart(2, "0")}`;
    if (d > fromIso && d <= toIso) out.push(d);
    key = shiftMonthKey(key, step);
  }
  return out;
}

export function upcoming(l: Ledger, scope: Scope, toIso: string): Occurrence[] {
  const today = todayLocal();
  const materializedUntil = currentMonthKey();
  const out: Occurrence[] = [];
  const rules = liveRules(l).filter((r) => r.active && (scope === "tutto" || accountOf(r) === scope));
  const byId = new Map(rules.map((r) => [r.id, r]));
  for (const t of liveTx(l)) {
    if (t.date <= today || t.date > toIso || !t.ruleId) continue;
    const r = byId.get(t.ruleId);
    if (!r || t.kind === "trasferimento") continue;
    out.push({ date: t.date, rule: r, amountCents: t.amountCents, kind: t.kind });
  }
  for (const r of rules) {
    for (const d of nextDates(r, today, toIso)) {
      if (d.slice(0, 7) <= materializedUntil) continue;
      out.push({ date: d, rule: r, amountCents: r.amountCents, kind: r.kind });
    }
  }
  return out.sort((a, b) => a.date.localeCompare(b.date));
}

export function futureOneOff(l: Ledger, scope: Scope, toIso: string): Tx[] {
  const today = todayLocal();
  return liveTx(l).filter((t) => t.date > today && t.date <= toIso && !t.ruleId && inScope(t, scope));
}

export function monthlyCost(rule: Rule): number {
  return rule.every === "anno" ? Math.round(rule.amountCents / 12) : rule.amountCents;
}

export function nextDateOf(rule: Rule): string | null {
  const today = todayLocal();
  const until = shiftMonthKey(currentMonthKey(), 25) + "-28";
  return nextDates(rule, shiftDay(today, -1), until)[0] ?? null;
}

export function shiftDay(iso: string, delta: number): string {
  const d = new Date(`${iso}T00:00:00`);
  d.setDate(d.getDate() + delta);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export type BudgetStatus = {
  budget: Budget;
  label: string;
  monthly: boolean;
  from: string;
  to: string | null;
  phase: "attivo" | "concluso" | "futuro";
  spent: number;
  limit: number;
  ratio: number;
  state: "ok" | "attenzione" | "sforato";
  txs: Tx[];
};

export const budgetLabel = (category: string) => (category === ALL_EXPENSES ? "Tutte le uscite" : category);

export function budgetStatus(l: Ledger, today = todayLocal()): BudgetStatus[] {
  const month = today.slice(0, 7);
  const [y = 1970, m = 1] = month.split("-").map(Number);
  const monthEnd = `${month}-${String(new Date(y, m, 0).getDate()).padStart(2, "0")}`;
  const expenses = liveTx(l).filter((t) => t.kind === "spesa");
  const order = { attivo: 0, futuro: 1, concluso: 2 };
  return liveBudgets(l)
    .map((b): BudgetStatus => {
      const monthly = b.every !== "una";
      const from = monthly ? `${month}-01` : (b.from ?? `${month}-01`);
      const to = monthly ? monthEnd : (b.to ?? null);
      const txs = expenses
        .filter((t) => (b.category === ALL_EXPENSES || t.category === b.category) && t.date >= from && (to === null || t.date <= to))
        .sort((x, z) => z.date.localeCompare(x.date));
      const spent = txs.reduce((s, t) => s + t.amountCents, 0);
      const ratio = b.amountCents > 0 ? spent / b.amountCents : 0;
      const state: BudgetStatus["state"] = ratio > 1 ? "sforato" : ratio >= 0.8 ? "attenzione" : "ok";
      const phase: BudgetStatus["phase"] = from > today ? "futuro" : to !== null && to < today ? "concluso" : "attivo";
      return { budget: b, label: budgetLabel(b.category), monthly, from, to, phase, spent, limit: b.amountCents, ratio, state, txs };
    })
    .sort((a, b) => order[a.phase] - order[b.phase] || (a.to ?? "9").localeCompare(b.to ?? "9") || a.label.localeCompare(b.label, "it"));
}
