import { useMemo, useState } from "react";
import { Area, AreaChart, Bar, BarChart, CartesianGrid, ReferenceLine, ResponsiveContainer, XAxis, YAxis } from "recharts";
import { ChartColumn, ChartLine } from "lucide-react";
import { todayLocal, type Tx } from "./ledger";
import { HIDDEN, Segmented } from "./ui";

const axisMoney = new Intl.NumberFormat("it-IT", {
  style: "currency",
  currency: "EUR",
  maximumFractionDigits: 0,
  notation: "compact",
});

const axisPlain = new Intl.NumberFormat("it-IT", { style: "currency", currency: "EUR", maximumFractionDigits: 0 });

type Point = { t: number; saldo: number };

function buildCurve(rows: Tx[], initialCents: number) {
  const sorted = [...rows].sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id));
  const day = 86_400_000;
  const todayT = new Date(`${todayLocal()}T00:00:00`).getTime();
  let points: Point[];
  if (sorted.length === 0) {
    points = [
      { t: todayT - 30 * day, saldo: initialCents / 100 },
      { t: todayT, saldo: initialCents / 100 },
    ];
  } else {
    const firstT = new Date(`${sorted[0]!.date}T00:00:00`).getTime();
    const lastT = new Date(`${sorted[sorted.length - 1]!.date}T00:00:00`).getTime();
    const endT = Math.max(todayT, lastT);
    const startT = firstT - Math.max(day, (endT - firstT) * 0.06);
    let running = initialCents;
    points = [{ t: startT, saldo: running / 100 }];
    for (const tx of sorted) {
      running += tx.kind === "entrata" ? tx.amountCents : -tx.amountCents;
      const t = new Date(`${tx.date}T00:00:00`).getTime();
      const last = points[points.length - 1]!;
      if (last.t === t) last.saldo = running / 100;
      else points.push({ t, saldo: running / 100 });
    }
    const last = points[points.length - 1]!;
    if (last.t < endT) points.push({ t: endT, saldo: running / 100 });
  }
  const vals = points.map((p) => p.saldo);
  const min = Math.min(...vals);
  const max = Math.max(...vals);
  const pad = max - min > 0 ? (max - min) * 0.15 : Math.max(1, Math.abs(max) * 0.1);
  return {
    points,
    time: [points[0]!.t, points[points.length - 1]!.t] as [number, number],
    value: [min - pad, max + pad] as [number, number],
    final: points[points.length - 1]!.saldo,
  };
}

function buildMonths(rows: Tx[]) {
  const now = new Date();
  const keys: string[] = [];
  for (let i = 11; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    keys.push(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`);
  }
  const map = new Map(keys.map((k) => [k, { entrate: 0, uscite: 0 }]));
  for (const tx of rows) {
    const b = map.get(tx.date.slice(0, 7));
    if (!b) continue;
    if (tx.kind === "entrata") b.entrate += tx.amountCents / 100;
    else b.uscite += tx.amountCents / 100;
  }
  return keys.map((k) => ({
    k,
    label: new Intl.DateTimeFormat("it-IT", { month: "narrow" }).format(new Date(`${k}-01T00:00:00`)),
    ...map.get(k)!,
  }));
}

export function ChartCard({ rows, initialCents, hidden, monthKey }: { rows: Tx[]; initialCents: number; hidden: boolean; monthKey: string }) {
  const [view, setView] = useState<"saldo" | "mesi">("saldo");
  const curve = useMemo(() => buildCurve(rows, initialCents), [rows, initialCents, monthKey]);
  const months = useMemo(() => buildMonths(rows), [rows, monthKey]);
  const tick = { fontSize: 11, fill: "var(--dim)" };
  const yFmt = (v: number) => (hidden ? HIDDEN : Math.abs(v) >= 10000 ? axisMoney.format(v) : axisPlain.format(v));
  const span = Math.max(1, (curve.time[1] - curve.time[0]) / 86_400_000);
  const xFmt = (t: number) =>
    new Intl.DateTimeFormat("it-IT", span <= 120 ? { day: "numeric", month: "short" } : { month: "short", year: "2-digit" }).format(new Date(t));
  const seen = new Set<string>();
  const xTicks = [curve.time[0], (curve.time[0] + curve.time[1]) / 2, curve.time[1]].filter((t) => {
    const l = xFmt(t);
    if (seen.has(l)) return false;
    seen.add(l);
    return true;
  });
  const lineColor = hidden ? "var(--dim)" : curve.final < 0 ? "var(--expense)" : "var(--accent)";

  return (
    <section aria-label="Grafici" className="card p-4">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-sm font-semibold text-[var(--dim)]">{view === "saldo" ? "Andamento del saldo" : "Ultimi 12 mesi"}</h2>
        <div className="w-44">
          <Segmented
            size="sm"
            label="Tipo di grafico"
            value={view}
            onChange={setView}
            options={[
              { value: "saldo", label: <><ChartLine size={13} aria-hidden /> Saldo</> },
              { value: "mesi", label: <><ChartColumn size={13} aria-hidden /> Mesi</> },
            ]}
          />
        </div>
      </div>
      <div className="pointer-events-none mt-3 select-none" role="img" aria-label={view === "saldo" ? "Grafico dell'andamento del saldo" : "Grafico di entrate e uscite degli ultimi 12 mesi"}>
        <ResponsiveContainer width="100%" height={190}>
          {view === "saldo" ? (
            <AreaChart data={curve.points} margin={{ top: 6, right: 12, bottom: 0, left: 0 }} accessibilityLayer={false}>
              <defs>
                <linearGradient id="saldoFill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={lineColor} stopOpacity={0.28} />
                  <stop offset="100%" stopColor={lineColor} stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid vertical={false} stroke="var(--border)" strokeDasharray="3 3" />
              <XAxis dataKey="t" type="number" domain={curve.time} ticks={xTicks} tickFormatter={xFmt} tick={tick} axisLine={{ stroke: "var(--border)" }} tickLine={false} tickMargin={6} />
              <YAxis domain={curve.value} tickCount={4} tickFormatter={yFmt} tick={tick} axisLine={false} tickLine={false} width={58} />
              {curve.value[0] < 0 && curve.value[1] > 0 && <ReferenceLine y={0} stroke="var(--dim)" strokeDasharray="4 3" />}
              <Area type="stepAfter" dataKey="saldo" stroke={lineColor} strokeWidth={2.5} fill="url(#saldoFill)" dot={false} activeDot={false} isAnimationActive={false} />
            </AreaChart>
          ) : (
            <BarChart data={months} margin={{ top: 6, right: 4, bottom: 0, left: 0 }} barGap={2} accessibilityLayer={false}>
              <CartesianGrid vertical={false} stroke="var(--border)" strokeDasharray="3 3" />
              <XAxis dataKey="label" tick={tick} axisLine={{ stroke: "var(--border)" }} tickLine={false} interval={0} />
              <YAxis tickCount={4} tickFormatter={yFmt} tick={tick} axisLine={false} tickLine={false} width={58} />
              <Bar dataKey="entrate" fill={hidden ? "var(--dim)" : "var(--accent)"} radius={[4, 4, 0, 0]} isAnimationActive={false} />
              <Bar dataKey="uscite" fill={hidden ? "var(--border)" : "var(--expense)"} radius={[4, 4, 0, 0]} isAnimationActive={false} />
            </BarChart>
          )}
        </ResponsiveContainer>
      </div>
      {(
        <div className={`mt-2 flex justify-center gap-4 text-xs text-[var(--dim)] ${view === "mesi" ? "" : "invisible"}`} aria-hidden={view !== "mesi"}>
          <span className="flex items-center gap-1.5"><i className="h-2.5 w-2.5 rounded-sm bg-[var(--accent)]" /> Entrate</span>
          <span className="flex items-center gap-1.5"><i className="h-2.5 w-2.5 rounded-sm bg-[var(--expense)]" /> Uscite</span>
        </div>
      )}
    </section>
  );
}
