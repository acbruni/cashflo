import { useMemo, useState } from "react";
import { Area, AreaChart, Bar, BarChart, CartesianGrid, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { ArrowDownRight, ArrowUpRight, ChartColumn, ChartLine } from "lucide-react";
import { todayLocal, type Tx } from "./ledger";
import { HIDDEN, Segmented } from "./ui";

const eur = new Intl.NumberFormat("it-IT", { style: "currency", currency: "EUR" });
const eur0 = new Intl.NumberFormat("it-IT", { style: "currency", currency: "EUR", maximumFractionDigits: 0 });
const eurCompact = new Intl.NumberFormat("it-IT", { style: "currency", currency: "EUR", maximumFractionDigits: 1, notation: "compact" });
const makeAxisFmt = (maxAbs: number) => (v: number) => (maxAbs >= 10000 ? eurCompact.format(v) : eur0.format(v));

type SaldoRange = "1M" | "3M" | "6M" | "1A" | "Tutto";
type MesiRange = "6M" | "1A" | "Tutto";

const DAY = 86_400_000;
const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const parse = (s: string) => new Date(`${s}T00:00:00`);

function rangeStart(range: SaldoRange | MesiRange, firstDate: string | null): Date {
  const now = parse(todayLocal());
  const months = { "1M": 1, "3M": 3, "6M": 6, "1A": 12 } as Record<string, number>;
  if (range === "Tutto") {
    if (!firstDate) return new Date(now.getTime() - 30 * DAY);
    const f = parse(firstDate);
    return new Date(f.getTime() - DAY);
  }
  const d = new Date(now);
  d.setMonth(d.getMonth() - months[range]!);
  return d;
}

type DayPoint = { t: number; d: string; saldo: number };

function buildDaily(rows: Tx[], initialCents: number, range: SaldoRange) {
  const sorted = [...rows].sort((a, b) => a.date.localeCompare(b.date));
  const first = sorted[0]?.date ?? null;
  const start = rangeStart(range, first);
  const today = parse(todayLocal());
  const lastTx = sorted[sorted.length - 1]?.date;
  const end = lastTx && parse(lastTx) > today ? parse(lastTx) : today;
  const startIso = iso(start);
  let running = initialCents;
  let i = 0;
  while (i < sorted.length && sorted[i]!.date < startIso) {
    const tx = sorted[i]!;
    running += tx.kind === "entrata" ? tx.amountCents : -tx.amountCents;
    i++;
  }
  const points: DayPoint[] = [];
  for (let t = start.getTime(); t <= end.getTime() + 1; t += DAY) {
    const d = iso(new Date(t));
    while (i < sorted.length && sorted[i]!.date <= d) {
      const tx = sorted[i]!;
      running += tx.kind === "entrata" ? tx.amountCents : -tx.amountCents;
      i++;
    }
    points.push({ t, d, saldo: running / 100 });
  }
  const vals = points.map((p) => p.saldo);
  const min = Math.min(...vals);
  const max = Math.max(...vals);
  const span = max - min;
  const pad = span > 0 ? span * 0.14 : Math.max(10, Math.abs(max) * 0.08);
  return {
    points,
    domain: [min - pad, max + pad] as [number, number],
    startValue: points[0]!.saldo,
    endValue: points[points.length - 1]!.saldo,
    time: [points[0]!.t, points[points.length - 1]!.t] as [number, number],
  };
}

function buildMonths(rows: Tx[], range: MesiRange) {
  const now = new Date();
  const first = rows.reduce<string | null>((m, t) => (m === null || t.date < m ? t.date : m), null);
  let count = range === "6M" ? 6 : 12;
  if (range === "Tutto" && first) {
    const f = parse(first);
    count = Math.max(1, (now.getFullYear() - f.getFullYear()) * 12 + now.getMonth() - f.getMonth() + 1);
  }
  const keys: string[] = [];
  for (let i = count - 1; i >= 0; i--) {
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
  const many = keys.length > 12;
  return keys.map((k) => ({
    k,
    label: new Intl.DateTimeFormat("it-IT", many ? { month: "short", year: "2-digit" } : { month: count <= 6 ? "short" : "narrow" }).format(parse(`${k}-01`)),
    name: new Intl.DateTimeFormat("it-IT", { month: "long", year: "numeric" }).format(parse(`${k}-01`)),
    ...map.get(k)!,
  }));
}

const rangeLabel: Record<string, string> = { "1M": "nell'ultimo mese", "3M": "negli ultimi 3 mesi", "6M": "negli ultimi 6 mesi", "1A": "nell'ultimo anno", Tutto: "dall'inizio" };

function Chips<T extends string>({ options, value, onChange }: { options: T[]; value: T; onChange: (v: T) => void }) {
  return (
    <div className="flex justify-between gap-1 rounded-full bg-[var(--surface-alt)] p-1" role="group" aria-label="Periodo">
      {options.map((o) => (
        <button
          key={o}
          type="button"
          aria-pressed={o === value}
          onClick={() => onChange(o)}
          className="flex-1 rounded-full py-1 text-xs font-semibold transition-colors"
          style={o === value ? { background: "var(--surface)", color: "var(--text)", boxShadow: "0 1px 3px rgb(0 0 0 / 0.1)" } : { color: "var(--dim)" }}
        >
          {o}
        </button>
      ))}
    </div>
  );
}

export function ChartCard({ rows, initialCents, hidden, monthKey }: { rows: Tx[]; initialCents: number; hidden: boolean; monthKey: string }) {
  const [view, setView] = useState<"saldo" | "mesi">("saldo");
  const [saldoRange, setSaldoRange] = useState<SaldoRange>("6M");
  const [mesiRange, setMesiRange] = useState<MesiRange>("1A");
  const [hoverSaldo, setHoverSaldo] = useState<number | null>(null);
  const [hoverMese, setHoverMese] = useState<number | null>(null);

  const daily = useMemo(() => buildDaily(rows, initialCents, saldoRange), [rows, initialCents, saldoRange, monthKey]);
  const months = useMemo(() => buildMonths(rows, mesiRange), [rows, mesiRange, monthKey]);

  const tick = { fontSize: 11, fill: "var(--dim)" };
  const saldoAxis = makeAxisFmt(Math.max(Math.abs(daily.domain[0]), Math.abs(daily.domain[1])));
  const mesiAxis = makeAxisFmt(Math.max(1, ...months.map((m) => Math.max(m.entrate, m.uscite))));
  const yFmtSaldo = (v: number) => (hidden ? HIDDEN : saldoAxis(v));
  const yFmtMesi = (v: number) => (hidden ? HIDDEN : mesiAxis(v));
  const EdgeTick = (props: { x?: number; y?: number; index?: number; visibleTicksCount?: number; payload?: { value: number } }) => {
    const { x = 0, y = 0, index = 0, visibleTicksCount = 1, payload } = props;
    const anchor = index === 0 ? "start" : index === visibleTicksCount - 1 ? "end" : "middle";
    return (
      <text x={x} y={y + 12} textAnchor={anchor} fontSize={11} fill="var(--dim)">
        {payload ? xFmt(payload.value) : ""}
      </text>
    );
  };

  const delta = daily.endValue - daily.startValue;
  const up = delta >= 0;
  const trendColor = hidden ? "var(--dim)" : up ? "var(--accent)" : "var(--expense)";
  const hovered = hoverSaldo !== null ? daily.points[hoverSaldo] : undefined;
  const shownValue = hovered ? hovered.saldo : daily.endValue;

  const spanDays = (daily.time[1] - daily.time[0]) / DAY;
  const xFmt = (t: number) =>
    new Intl.DateTimeFormat("it-IT", spanDays <= 100 ? { day: "numeric", month: "short" } : { month: "short", year: "2-digit" }).format(new Date(t));
  const xTicks = [daily.time[0], daily.time[0] + (daily.time[1] - daily.time[0]) / 2, daily.time[1]];

  const totIn = months.reduce((s, m) => s + m.entrate, 0);
  const totOut = months.reduce((s, m) => s + m.uscite, 0);
  const hm = hoverMese !== null ? months[hoverMese] : undefined;

  const money = (v: number) => (hidden ? HIDDEN : eur.format(v));

  return (
    <section aria-label="Grafici" className="card p-4">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-sm font-semibold text-[var(--dim)]">{view === "saldo" ? "Andamento del saldo" : "Entrate e uscite"}</h2>
        <div className="w-44">
          <Segmented
            size="sm"
            label="Tipo di grafico"
            value={view}
            onChange={(v) => { setView(v); setHoverSaldo(null); setHoverMese(null); }}
            options={[
              { value: "saldo", label: <><ChartLine size={13} aria-hidden /> Saldo</> },
              { value: "mesi", label: <><ChartColumn size={13} aria-hidden /> Mesi</> },
            ]}
          />
        </div>
      </div>

      <div className="mt-3 h-[54px]">
        {view === "saldo" ? (
          <>
            <p className="font-display text-[26px] font-semibold leading-none tabular-nums">{money(shownValue)}</p>
            <p className="mt-1.5 flex items-center gap-1 text-xs font-medium" style={{ color: hovered ? "var(--dim)" : trendColor }}>
              {hovered ? (
                new Intl.DateTimeFormat("it-IT", { weekday: "long", day: "numeric", month: "long", year: "numeric" }).format(new Date(hovered.t))
              ) : (
                <>
                  {up ? <ArrowUpRight size={14} aria-hidden /> : <ArrowDownRight size={14} aria-hidden />}
                  {hidden ? HIDDEN : `${up ? "+" : "−"}${eur.format(Math.abs(delta))}`}
                  {!hidden && daily.startValue !== 0 && ` (${up ? "+" : "−"}${Math.abs((delta / Math.abs(daily.startValue)) * 100).toFixed(1).replace(".", ",")}%)`}
                  <span className="text-[var(--dim)]">&nbsp;{rangeLabel[saldoRange]}</span>
                </>
              )}
            </p>
          </>
        ) : (
          <>
            <p className="text-xs font-medium text-[var(--dim)]">{hm ? hm.name.charAt(0).toUpperCase() + hm.name.slice(1) : (rangeLabel[mesiRange] ?? "").replace(/^n/, "N").replace(/^d/, "D")}</p>
            <div className="mt-1.5 flex gap-4">
              <span className="flex items-center gap-1.5 text-[15px] font-semibold tabular-nums">
                <i className="h-2.5 w-2.5 rounded-sm bg-[var(--accent)]" aria-hidden />
                <span className="text-xs font-medium text-[var(--dim)]">Entrate</span>
                {money(hm ? hm.entrate : totIn)}
              </span>
              <span className="flex items-center gap-1.5 text-[15px] font-semibold tabular-nums">
                <i className="h-2.5 w-2.5 rounded-sm bg-[var(--expense)]" aria-hidden />
                <span className="text-xs font-medium text-[var(--dim)]">Uscite</span>
                {money(hm ? hm.uscite : totOut)}
              </span>
            </div>
          </>
        )}
      </div>

      <div className="mt-2 h-[170px] touch-pan-y select-none" onTouchEnd={() => { setHoverSaldo(null); setHoverMese(null); }} role="img" aria-label={view === "saldo" ? "Grafico dell'andamento del saldo" : "Grafico di entrate e uscite per mese"}>
        <ResponsiveContainer width="100%" height="100%">
          {view === "saldo" ? (
            <AreaChart
              data={daily.points}
              margin={{ top: 8, right: 0, bottom: 0, left: 0 }}
              onMouseMove={(s) => setHoverSaldo(typeof s?.activeTooltipIndex === "number" ? s.activeTooltipIndex : null)}
              onMouseLeave={() => setHoverSaldo(null)}
            >
              <defs>
                <linearGradient id="saldoFill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={trendColor} stopOpacity={0.3} />
                  <stop offset="100%" stopColor={trendColor} stopOpacity={0.02} />
                </linearGradient>
              </defs>
              <CartesianGrid vertical={false} stroke="var(--border)" />
              <XAxis dataKey="t" type="number" domain={daily.time} ticks={xTicks} tick={<EdgeTick />} axisLine={false} tickLine={false} interval={0} />
              <YAxis orientation="right" domain={daily.domain} tickCount={3} tickFormatter={yFmtSaldo} tick={tick} axisLine={false} tickLine={false} width={hidden ? 36 : 52} />
              {daily.domain[0] < 0 && daily.domain[1] > 0 && <ReferenceLine y={0} stroke="var(--dim)" strokeDasharray="4 3" />}
              <Tooltip content={() => null} cursor={{ stroke: "var(--dim)", strokeWidth: 1, strokeDasharray: "3 3" }} isAnimationActive={false} />
              <Area
                type="monotone"
                dataKey="saldo"
                stroke={trendColor}
                strokeWidth={2.5}
                fill="url(#saldoFill)"
                dot={false}
                activeDot={{ r: 5, fill: trendColor, stroke: "var(--surface)", strokeWidth: 2 }}
                isAnimationActive={false}
              />
            </AreaChart>
          ) : (
            <BarChart
              data={months}
              margin={{ top: 8, right: 0, bottom: 0, left: 0 }}
              barGap={2}
              onMouseMove={(s) => setHoverMese(typeof s?.activeTooltipIndex === "number" ? s.activeTooltipIndex : null)}
              onMouseLeave={() => setHoverMese(null)}
            >
              <CartesianGrid vertical={false} stroke="var(--border)" />
              <XAxis dataKey="label" tick={tick} axisLine={false} tickLine={false} interval="preserveStartEnd" minTickGap={4} />
              <YAxis orientation="right" tickCount={3} tickFormatter={yFmtMesi} tick={tick} axisLine={false} tickLine={false} width={hidden ? 36 : 52} />
              <Tooltip content={() => null} cursor={{ fill: "var(--surface-alt)", radius: 6 }} isAnimationActive={false} />
              <Bar dataKey="entrate" fill={hidden ? "var(--dim)" : "var(--accent)"} radius={[4, 4, 0, 0]} maxBarSize={16} isAnimationActive={false} />
              <Bar dataKey="uscite" fill={hidden ? "var(--border)" : "var(--expense)"} radius={[4, 4, 0, 0]} maxBarSize={16} isAnimationActive={false} />
            </BarChart>
          )}
        </ResponsiveContainer>
      </div>

      <div className="mt-3">
        {view === "saldo" ? (
          <Chips options={["1M", "3M", "6M", "1A", "Tutto"] as SaldoRange[]} value={saldoRange} onChange={(v) => { setSaldoRange(v); setHoverSaldo(null); }} />
        ) : (
          <Chips options={["6M", "1A", "Tutto"] as MesiRange[]} value={mesiRange} onChange={(v) => { setMesiRange(v); setHoverMese(null); }} />
        )}
      </div>
    </section>
  );
}
