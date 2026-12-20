"use client";

import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ComposedChart,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { DailyPoint, WaterfallStep } from "@/lib/calc";
import { eur, eurShort } from "@/lib/format";

/** Paleta blanco/negro: ingresos gris claro, costes gris oscuro, beneficio blanco; rojo solo para negativos. */
const C = {
  grid: "#1c1c1f",
  axis: "#71717a",
  revenue: "#a1a1aa",
  costs: "#3f3f46",
  step: "#52525b",
  profit: "#ffffff",
  negative: "#f87171",
};

const tooltipStyle = {
  contentStyle: { background: "#000", border: "1px solid #3f3f46", borderRadius: 12, fontSize: 12, color: "#fff" },
  labelStyle: { color: "#a1a1aa" },
  itemStyle: { color: "#fff" },
};

const shortDay = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}`;

export function DailyChart({ data, view }: { data: DailyPoint[]; view: "con" | "sin" }) {
  const rows = data.map((d) => ({
    day: d.day,
    Ingresos: d.revenue,
    Costes: view === "con" ? d.costs + d.vat : d.costs,
    Beneficio: view === "con" ? d.profitAfterVat : d.profitBeforeVat,
  }));
  return (
    <div className="h-64 sm:h-72">
      <ResponsiveContainer width="100%" height="100%">
        <ComposedChart data={rows} margin={{ left: -10, right: 8, top: 8 }}>
          <CartesianGrid stroke={C.grid} vertical={false} />
          <XAxis dataKey="day" tickFormatter={shortDay} tick={{ fill: C.axis, fontSize: 11 }} stroke={C.grid} minTickGap={16} />
          <YAxis tickFormatter={(v) => eurShort(v)} tick={{ fill: C.axis, fontSize: 11 }} stroke={C.grid} width={56} />
          <Tooltip {...tooltipStyle} formatter={(v) => eur(Number(v))} labelFormatter={(l) => shortDay(String(l))} cursor={{ fill: "#ffffff0d" }} />
          <Bar dataKey="Ingresos" fill={C.revenue} radius={[3, 3, 0, 0]} />
          <Bar dataKey="Costes" fill={C.costs} radius={[3, 3, 0, 0]} />
          <Line dataKey="Beneficio" stroke={C.profit} strokeWidth={2.5} dot={false} />
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  );
}

function waterfallRows(steps: WaterfallStep[]) {
  let running = 0;
  return steps.map((s) => {
    if (s.kind === "start") {
      running = s.value;
      return { label: s.label, base: 0, value: s.value, kind: s.kind, raw: s.value };
    }
    if (s.kind === "end") return { label: s.label, base: Math.min(0, s.value), value: Math.abs(s.value), kind: s.kind, raw: s.value };
    const top = running;
    running += s.value;
    return { label: s.label, base: Math.min(top, running), value: Math.abs(s.value), kind: s.kind, raw: s.value };
  });
}

/** Cascada: barras flotantes con una base invisible. */
export function WaterfallChart({ steps }: { steps: WaterfallStep[] }) {
  const rows = waterfallRows(steps);
  return (
    <div className="h-72">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={rows} margin={{ left: -10, right: 8, top: 8, bottom: 30 }}>
          <CartesianGrid stroke={C.grid} vertical={false} />
          <XAxis dataKey="label" tick={{ fill: "#a1a1aa", fontSize: 10 }} stroke={C.grid} interval={0} angle={-35} textAnchor="end" height={50} />
          <YAxis tickFormatter={(v) => eurShort(v)} tick={{ fill: C.axis, fontSize: 11 }} stroke={C.grid} width={56} />
          <Tooltip
            {...tooltipStyle}
            formatter={(_v, _n, item) => [eur((item?.payload as { raw: number }).raw), ""]}
            cursor={{ fill: "#ffffff0d" }}
          />
          <Bar dataKey="base" stackId="w" fill="transparent" isAnimationActive={false} />
          <Bar dataKey="value" stackId="w" radius={[4, 4, 4, 4]}>
            {rows.map((r, i) => (
              <Cell
                key={i}
                fill={r.kind === "start" ? C.revenue : r.kind === "end" ? (r.raw >= 0 ? C.profit : C.negative) : C.step}
              />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
