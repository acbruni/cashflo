export type Kind = "entrata" | "spesa";

export type Tx = {
  id: string;
  kind: Kind;
  amountCents: number;
  category: string;
  date: string;
  note: string;
  ruleId: string | null;
  recurrenceMonth: string | null;
  updatedAt: number;
  deleted?: boolean;
};

export type Rule = {
  id: string;
  kind: Kind;
  amountCents: number;
  category: string;
  note: string;
  day: number;
  startMonth: string;
  active: boolean;
  updatedAt: number;
  deleted?: boolean;
};

export type Ledger = {
  version: 2;
  initialBalanceCents: number;
  initialBalanceUpdatedAt: number;
  transactions: Tx[];
  rules: Rule[];
};

export const emptyLedger = (): Ledger => ({
  version: 2,
  initialBalanceCents: 0,
  initialBalanceUpdatedAt: 0,
  transactions: [],
  rules: [],
});

export function uid(): string {
  const c = globalThis.crypto;
  if (c?.randomUUID) return c.randomUUID().replace(/-/g, "").slice(0, 16);
  return Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
}

export function todayLocal(): string {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

export const currentMonthKey = () => todayLocal().slice(0, 7);

function shiftMonthKey(key: string, delta: number): string {
  const [y = 1970, m = 1] = key.split("-").map(Number);
  const d = new Date(y, m - 1 + delta, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

export function materializeRecurring(ledger: Ledger, now = Date.now()): Ledger {
  const current = currentMonthKey();
  const existing = new Set(ledger.transactions.map((t) => t.id));
  const added: Tx[] = [];
  for (const rule of ledger.rules) {
    if (!rule.active || rule.deleted) continue;
    let key = rule.startMonth;
    let guard = 0;
    while (key <= current && guard++ < 1200) {
      const id = `r_${rule.id}_${key}`;
      if (!existing.has(id)) {
        const [y = 1970, m = 1] = key.split("-").map(Number);
        const day = Math.min(rule.day, new Date(y, m, 0).getDate());
        added.push({
          id,
          kind: rule.kind,
          amountCents: rule.amountCents,
          category: rule.category,
          date: `${key}-${String(day).padStart(2, "0")}`,
          note: rule.note,
          ruleId: rule.id,
          recurrenceMonth: key,
          updatedAt: now,
        });
        existing.add(id);
      }
      key = shiftMonthKey(key, 1);
    }
  }
  if (added.length === 0) return ledger;
  return { ...ledger, transactions: [...ledger.transactions, ...added] };
}

function mergeById<T extends { id: string; updatedAt: number }>(a: T[], b: T[]): T[] {
  const map = new Map<string, T>();
  for (const item of a) map.set(item.id, item);
  for (const item of b) {
    const cur = map.get(item.id);
    if (!cur || item.updatedAt > cur.updatedAt) map.set(item.id, item);
  }
  return [...map.values()];
}

export function mergeLedgers(a: Ledger, b: Ledger): Ledger {
  const newerBalance = b.initialBalanceUpdatedAt > a.initialBalanceUpdatedAt ? b : a;
  return {
    version: 2,
    initialBalanceCents: newerBalance.initialBalanceCents,
    initialBalanceUpdatedAt: newerBalance.initialBalanceUpdatedAt,
    transactions: mergeById(a.transactions, b.transactions),
    rules: mergeById(a.rules, b.rules),
  };
}

export function serializeLedger(l: Ledger): string {
  const txs = [...l.transactions].sort(
    (x, y) => x.date.localeCompare(y.date) || x.id.localeCompare(y.id),
  );
  const rules = [...l.rules].sort((x, y) => x.id.localeCompare(y.id));
  const lines = [
    "{",
    `  "version": 2,`,
    `  "initialBalanceCents": ${l.initialBalanceCents},`,
    `  "initialBalanceUpdatedAt": ${l.initialBalanceUpdatedAt},`,
    `  "rules": [${rules.length ? "\n" + rules.map((r) => "    " + JSON.stringify(r)).join(",\n") + "\n  " : ""}],`,
    `  "transactions": [${txs.length ? "\n" + txs.map((t) => "    " + JSON.stringify(t)).join(",\n") + "\n  " : ""}]`,
    "}",
    "",
  ];
  return lines.join("\n");
}

const KIND = new Set(["entrata", "spesa"]);
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const MONTH = /^\d{4}-\d{2}$/;

export function parseLedger(raw: unknown): Ledger {
  if (!raw || typeof raw !== "object") throw new Error("File non valido");
  const obj = raw as Record<string, unknown>;
  const now = Date.now();
  if (obj.version === 1) return fromV1Backup(obj, now);
  if (obj.version !== 2) throw new Error("Versione del file non riconosciuta");
  const txs = Array.isArray(obj.transactions) ? obj.transactions : [];
  const rules = Array.isArray(obj.rules) ? obj.rules : [];
  return {
    version: 2,
    initialBalanceCents: Number(obj.initialBalanceCents) || 0,
    initialBalanceUpdatedAt: Number(obj.initialBalanceUpdatedAt) || 0,
    transactions: txs.filter(isTx),
    rules: rules.filter(isRule),
  };
}

function isTx(t: unknown): t is Tx {
  const x = t as Tx;
  return (
    !!x && typeof x.id === "string" && KIND.has(x.kind) && Number.isInteger(x.amountCents) &&
    typeof x.category === "string" && DATE.test(x.date) && typeof x.updatedAt === "number"
  );
}

function isRule(r: unknown): r is Rule {
  const x = r as Rule;
  return (
    !!x && typeof x.id === "string" && KIND.has(x.kind) && Number.isInteger(x.amountCents) &&
    typeof x.category === "string" && MONTH.test(x.startMonth) && typeof x.updatedAt === "number"
  );
}

function fromV1Backup(obj: Record<string, unknown>, now: number): Ledger {
  const ruleMap = new Map<number, string>();
  const rules: Rule[] = [];
  for (const r of (obj.recurringRules as Record<string, unknown>[]) ?? []) {
    const id = uid();
    ruleMap.set(Number(r.id), id);
    rules.push({
      id,
      kind: r.kind === "entrata" ? "entrata" : "spesa",
      amountCents: Number(r.amountCents),
      category: String(r.category ?? "Altro"),
      note: String(r.note ?? ""),
      day: Number(r.day) || 1,
      startMonth: String(r.startMonth),
      active: Boolean(r.active),
      updatedAt: now,
    });
  }
  const transactions: Tx[] = [];
  for (const t of (obj.transactions as Record<string, unknown>[]) ?? []) {
    const ruleId = t.ruleId != null ? (ruleMap.get(Number(t.ruleId)) ?? null) : null;
    const month = typeof t.recurrenceMonth === "string" ? t.recurrenceMonth : null;
    transactions.push({
      id: ruleId && month ? `r_${ruleId}_${month}` : uid(),
      kind: t.kind === "entrata" ? "entrata" : "spesa",
      amountCents: Number(t.amountCents),
      category: String(t.category ?? "Altro"),
      date: String(t.date),
      note: String(t.note ?? ""),
      ruleId: ruleId && month ? ruleId : null,
      recurrenceMonth: ruleId && month ? month : null,
      updatedAt: now,
    });
  }
  return {
    version: 2,
    initialBalanceCents: Number(obj.initialBalanceCents) || 0,
    initialBalanceUpdatedAt: now,
    transactions: transactions.filter(isTx),
    rules,
  };
}

export function parseCsv(text: string): Tx[] {
  const clean = text.replace(/^﻿/, "");
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i];
    if (quoted) {
      if (ch === '"' && clean[i + 1] === '"') { cell += '"'; i++; }
      else if (ch === '"') quoted = false;
      else cell += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ";" || ch === ",") {
      if (ch === ";" || !clean.includes(";")) { row.push(cell); cell = ""; } else cell += ch;
    } else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && clean[i + 1] === "\n") i++;
      row.push(cell); rows.push(row); row = []; cell = "";
    } else cell += ch;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  const now = Date.now();
  const out: Tx[] = [];
  for (const r of rows.slice(1)) {
    const [date = "", tipo = "", category = "", importo = "", note = ""] = r.map((c) => c.trim());
    if (!DATE.test(date)) continue;
    const num = importo.replace(/[€\s]/g, "");
    const normalized = num.includes(",") ? num.replace(/\./g, "").replace(",", ".") : num;
    const cents = Math.round(Number(normalized) * 100);
    if (!Number.isFinite(cents) || cents === 0) continue;
    out.push({
      id: uid(),
      kind: /entrat/i.test(tipo) ? "entrata" : "spesa",
      amountCents: Math.abs(cents),
      category: category || "Altro",
      date,
      note,
      ruleId: null,
      recurrenceMonth: null,
      updatedAt: now,
    });
  }
  return out;
}
