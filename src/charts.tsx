import { useMemo, useState } from "react";
import { Area, Bar, BarChart, CartesianGrid, ComposedChart, Line, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { ArrowDownRight, ArrowUpRight, ChartColumn, ChartLine } from "lucide-react";
import { todayLocal, type Ledger } from "./ledger";
import { futureOneOff, initialFor, liveTx, signed, upcoming, type Scope } from "./finance";
import { HIDDEN, Segmented } from "./ui";

const eur = new Intl.NumberFormat("it-IT", { style: "currency", currency: "EUR" });
const eur0 = new Intl.NumberFormat("it-IT", { style: "currency", currency: "EUR", maximumFractionDigits: 0 });
const eurCompact = new Intl.NumberFormat("it-IT", { style: "currency", currency: "EUR", maximumFractionDigits: 1, notation: "compact" });
const makeAxisFmt = (maxAbs: number) => (v: number) => (maxAbs >= 10000 ? eurCompact.format(v) : eur0.format(v));

type SaldoRange = "1M" | "3M" | "6M" | "1A";
type MesiRange = "6M" | "1A";
const RANGE_MONTHS: Record<SaldoRange, number> = { "1M": 1, "3M": 3, "6M": 6, "1A": 12 };

const DAY = 86_400_000;
const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const parse = (s: string) => new Date(`${s}T00:00:00`);
const addMonths = (d: Date, n: number) => {
  const x = new Date(d);
  x.setMonth(x.getMonth() + n);
  return x;
};

type DayPoint = { t: number; d: string; saldo?: number; prev?: number };

function buildDaily(l: Ledger, scope: Scope, range: SaldoRange, forecast: boolean) {
  const todayIso = todayLocal();
  const today = parse(todayIso);
  const months = RANGE_MONTHS[range];
  const start = addMonths(today, -months);
  const startIso = iso(start);
  const sorted = liveTx(l)
    .filter((t) => t.date <= todayIso)
    .sort((a, b) => a.date.localeCompare(b.date));
  let running = initialFor(l, scope);
  let i = 0;
  while (i < sorted.length && sorted[i]!.date < startIso) running += signed(sorted[i++]!, scope);
  const points: DayPoint[] = [];
  for (let t = start.getTime(); t <= today.getTime() + 1; t += DAY) {
    const d = iso(new Date(t));
    while (i < sorted.length && sorted[i]!.date <= d) running += signed(sorted[i++]!, scope);
    points.push({ t, d, saldo: running / 100 });
  }
  const todayValue = running;
  let horizonEnd = todayIso;
  let forecastEnd = todayValue;
  let scheduled = 0;
  if (forecast) {
    const end = addMonths(today, Math.min(months, 6));
    horizonEnd = iso(end);
    const deltas = new Map<string, number>();
    for (const o of upcoming(l, scope, horizonEnd)) {
      deltas.set(o.date, (deltas.get(o.date) ?? 0) + (o.kind === "entrata" ? o.amountCents : -o.amountCents));
      scheduled++;
    }
    for (const t of futureOneOff(l, scope, horizonEnd)) {
      deltas.set(t.date, (deltas.get(t.date) ?? 0) + signed(t, scope));
      scheduled++;
    }
    const last = points[points.length - 1]!;
    last.prev = last.saldo;
    let run = todayValue;
    for (let t = today.getTime() + DAY; t <= end.getTime() + 1; t += DAY) {
      const d = iso(new Date(t));
      run += deltas.get(d) ?? 0;
      points.push({ t, d, prev: run / 100 });
    }
    forecastEnd = run;
  }
  const vals = points.flatMap((p) => [p.saldo, p.prev].filter((v): v is number => v !== undefined));
  const min = Math.min(...vals);
  const max = Math.max(...vals);
  const span = max - min;
  const pad = span > 0 ? span * 0.14 : Math.max(10, Math.abs(max) * 0.08);
  return {
    points,
    domain: [min - pad, max + pad] as [number, number],
    startValue: points[0]!.saldo ?? 0,
    todayValue: todayValue / 100,
    todayT: today.getTime(),
    time: [points[0]!.t, points[points.length - 1]!.t] as [number, number],
    forecastEnd: forecastEnd / 100,
    horizonEnd,
    scheduled,
  };
}

function buildMonths(l: Ledger, scope: Scope, range: MesiRange) {
  const now = new Date();
  const count = range === "6M" ? 6 : 12;
  const keys: string[] = [];
  for (let i = count - 1; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    keys.push(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`);
  }
  const map = new Map(keys.map((k) => [k, { entrate: 0, uscite: 0 }]));
  for (const tx of liveTx(l)) {
    const b = map.get(tx.date.slice(0, 7));
    if (!b) continue;
    const v = signed(tx, scope) / 100;
    if (v > 0) b.entrate += v;
    else b.uscite += -v;
  }
  return keys.map((k) => ({
    k,
    label: new Intl.DateTimeFormat("it-IT", { month: count <= 6 ? "short" : "narrow" }).format(parse(`${k}-01`)),
    name: new Intl.DateTimeFormat("it-IT", { month: "long", year: "numeric" }).format(parse(`${k}-01`)),
    ...map.get(k)!,
  }));
}

const rangeLabel: Record<string, string> = { "1M": "nell'ultimo mese", "3M": "negli ultimi 3 mesi", "6M": "negli ultimi 6 mesi", "1A": "nell'ultimo anno" };

function Chips<T extends string>({ options, value, onChange }: { options: T[]; value: T; onChange: (v: T) => void }) {
  return (
    <div className="chips flex justify-between gap-1 rounded-full bg-[var(--surface-alt)] p-1" role="group" aria-label="Periodo">
      {options.map((o) => (
        <button
          key={o}
          type="button"
          aria-pressed={o === value}
          onClick={() => onChange(o)}
          className="chip-opt flex-1 rounded-full py-1 text-xs font-semibold transition-colors"
          style={o === value ? { background: "var(--surface)", color: "var(--text)", boxShadow: "0 1px 3px rgb(0 0 0 / 0.1)" } : { color: "var(--dim)" }}
        >
          {o}
        </button>
      ))}
    </div>
  );
}

export function ChartCard({
  ledger,
  scope,
  hidden,
  monthKey,
  forecast = false,
  title = "Andamento del saldo",
}: {
  ledger: Ledger;
  scope: Scope;
  hidden: boolean;
  monthKey: string;
  forecast?: boolean;
  title?: string;
}) {
  const [view, setView] = useState<"saldo" | "mesi">("saldo");
  const [saldoRange, setSaldoRange] = useState<SaldoRange>("1M");
  const [mesiRange, setMesiRange] = useState<MesiRange>("6M");
  const [hoverSaldo, setHoverSaldo] = useState<number | null>(null);
  const [hoverMese, setHoverMese] = useState<number | null>(null);

  const daily = useMemo(() => buildDaily(ledger, scope, saldoRange, forecast), [ledger, scope, saldoRange, forecast, monthKey]);
  const months = useMemo(() => buildMonths(ledger, scope, mesiRange), [ledger, scope, mesiRange, monthKey]);

  const tick = { fontSize: 11, fill: "var(--dim)" };
  const saldoAxis = makeAxisFmt(Math.max(Math.abs(daily.domain[0]), Math.abs(daily.domain[1])));
  const mesiAxis = makeAxisFmt(Math.max(1, ...months.map((m) => Math.max(m.entrate, m.uscite))));
  const yFmtSaldo = (v: number) => (hidden ? HIDDEN : saldoAxis(v));
  const yFmtMesi = (v: number) => (hidden ? HIDDEN : mesiAxis(v));

  const delta = daily.todayValue - daily.startValue;
  const up = delta >= 0;
  const trendColor = hidden ? "var(--dim)" : up ? "var(--accent)" : "var(--expense)";
  const forecastColor = hidden ? "var(--dim)" : daily.forecastEnd < 0 ? "var(--expense)" : "var(--accent)";
  const hovered = hoverSaldo !== null ? daily.points[hoverSaldo] : undefined;
  const hoveredValue = hovered ? (hovered.saldo ?? hovered.prev) : undefined;
  const hoveredFuture = !!hovered && hovered.saldo === undefined;

  const spanDays = (daily.time[1] - daily.time[0]) / DAY;
  const xFmt = (t: number) =>
    new Intl.DateTimeFormat("it-IT", spanDays <= 100 ? { day: "numeric", month: "short" } : { month: "short", year: "2-digit" }).format(new Date(t));
  const xTicks = forecast ? [daily.time[0], daily.todayT, daily.time[1]] : [daily.time[0], daily.time[0] + (daily.time[1] - daily.time[0]) / 2, daily.time[1]];
  const EdgeTick = (props: { x?: number; y?: number; index?: number; visibleTicksCount?: number; payload?: { value: number } }) => {
    const { x = 0, y = 0, index = 0, visibleTicksCount = 1, payload } = props;
    const anchor = index === 0 ? "start" : index === visibleTicksCount - 1 ? "end" : "middle";
    const isToday = forecast && payload?.value === daily.todayT;
    return (
      <text x={x} y={y + 12} textAnchor={anchor} fontSize={11} fill="var(--dim)" fontWeight={isToday ? 600 : 400}>
        {payload ? (isToday ? "Oggi" : xFmt(payload.value)) : ""}
      </text>
    );
  };

  const totIn = months.reduce((s, m) => s + m.entrate, 0);
  const totOut = months.reduce((s, m) => s + m.uscite, 0);
  const hm = hoverMese !== null ? months[hoverMese] : undefined;
  const money = (v: number) => (hidden ? HIDDEN : eur.format(v));
  const horizonLabel = new Intl.DateTimeFormat("it-IT", { day: "numeric", month: "long" }).format(parse(daily.horizonEnd));

  return (
    <section aria-label="Grafici" className="card p-4">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-sm font-semibold text-[var(--dim)]">{view === "saldo" ? title : "Entrate e uscite"}</h2>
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

      <div className="mt-3 h-[44px]">
        {view === "saldo" ? (
          <>
            <p className="flex items-center gap-1 truncate text-[15px] font-semibold tabular-nums" style={{ color: hovered ? (hoveredFuture ? forecastColor : "var(--text)") : trendColor }}>
              {hovered ? (
                money(hoveredValue ?? 0)
              ) : (
                <>
                  {up ? <ArrowUpRight size={16} aria-hidden /> : <ArrowDownRight size={16} aria-hidden />}
                  {hidden ? HIDDEN : `${up ? "+" : "−"}${eur.format(Math.abs(delta))}`}
                  {!hidden && daily.startValue !== 0 && ` (${up ? "+" : "−"}${Math.abs((delta / Math.abs(daily.startValue)) * 100).toFixed(1).replace(".", ",")}%)`}
                </>
              )}
            </p>
            <p className="mt-1 truncate text-xs font-medium text-[var(--dim)]">
              {hovered ? (
                <>
                  {hoveredFuture && <span className="font-semibold" style={{ color: forecastColor }}>Previsto ·&nbsp;</span>}
                  {new Intl.DateTimeFormat("it-IT", { weekday: "long", day: "numeric", month: "long", year: "numeric" }).format(new Date(hovered.t))}
                </>
              ) : (
                (rangeLabel[saldoRange] ?? "").replace(/^n/, "N")
              )}
            </p>
          </>
        ) : (
          <>
            <p className="text-xs font-medium text-[var(--dim)]">{hm ? hm.name.charAt(0).toUpperCase() + hm.name.slice(1) : (rangeLabel[mesiRange] ?? "").replace(/^n/, "N")}</p>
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
            <ComposedChart
              data={daily.points}
              margin={{ top: 8, right: 0, bottom: 0, left: 0 }}
              onMouseMove={(s) => setHoverSaldo(typeof s?.activeTooltipIndex === "number" ? s.activeTooltipIndex : null)}
              onMouseLeave={() => setHoverSaldo(null)}
            >
              <defs>
                <linearGradient id={`saldoFill-${scope}`} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={trendColor} stopOpacity={0.3} />
                  <stop offset="100%" stopColor={trendColor} stopOpacity={0.02} />
                </linearGradient>
              </defs>
              <CartesianGrid vertical={false} stroke="var(--border)" />
              <XAxis dataKey="t" type="number" domain={daily.time} ticks={xTicks} tick={<EdgeTick />} axisLine={false} tickLine={false} interval={0} />
              <YAxis orientation="right" domain={daily.domain} tickCount={3} tickFormatter={yFmtSaldo} tick={tick} axisLine={false} tickLine={false} width={hidden ? 36 : 52} />
              {daily.domain[0] < 0 && daily.domain[1] > 0 && <ReferenceLine y={0} stroke="var(--dim)" strokeDasharray="4 3" />}
              {forecast && <ReferenceLine x={daily.todayT} stroke="var(--border)" />}
              <Tooltip content={() => null} cursor={{ stroke: "var(--dim)", strokeWidth: 1, strokeDasharray: "3 3" }} isAnimationActive={false} />
              <Area
                type="monotone"
                dataKey="saldo"
                stroke={trendColor}
                strokeWidth={2.5}
                fill={`url(#saldoFill-${scope})`}
                dot={false}
                connectNulls={false}
                activeDot={{ r: 5, fill: trendColor, stroke: "var(--surface)", strokeWidth: 2 }}
                isAnimationActive={false}
              />
              {forecast && (
                <Line
                  type="monotone"
                  dataKey="prev"
                  stroke={forecastColor}
                  strokeWidth={2.2}
                  strokeDasharray="5 4"
                  dot={false}
                  connectNulls={false}
                  activeDot={{ r: 5, fill: forecastColor, stroke: "var(--surface)", strokeWidth: 2 }}
                  isAnimationActive={false}
                />
              )}
            </ComposedChart>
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

      <p className={`mt-2 flex h-4 items-center gap-1.5 text-xs text-[var(--dim)] ${view === "saldo" && forecast ? "" : "invisible"}`} aria-hidden={!(view === "saldo" && forecast)}>
        <svg width="18" height="4" aria-hidden><line x1="0" y1="2" x2="18" y2="2" stroke={forecastColor} strokeWidth="2.2" strokeDasharray="5 4" /></svg>
        <span className="truncate">
          {daily.scheduled > 0
            ? <>{/^(1|8|11)\b/.test(horizonLabel) ? "Previsto l'" : "Previsto il "}{horizonLabel}: <b className="tabular-nums" style={{ color: forecastColor }}>{money(daily.forecastEnd)}</b> · {daily.scheduled} {daily.scheduled === 1 ? "programmato" : "programmati"}</>
            : <>Nessun addebito programmato fino al {horizonLabel}</>}
        </span>
      </p>

      <div className="mt-3">
        {view === "saldo" ? (
          <Chips options={["1M", "3M", "6M", "1A"] as SaldoRange[]} value={saldoRange} onChange={(v) => { setSaldoRange(v); setHoverSaldo(null); }} />
        ) : (
          <Chips options={["6M", "1A"] as MesiRange[]} value={mesiRange} onChange={(v) => { setMesiRange(v); setHoverMese(null); }} />
        )}
      </div>
    </section>
  );
}

