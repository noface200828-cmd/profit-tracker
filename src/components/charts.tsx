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

const tooltipStyle = {
  contentStyle: { background: "#18181b", border: "1px solid #3f3f46", borderRadius: 12, fontSize: 12 },
  labelStyle: { color: "#a1a1aa" },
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
          <CartesianGrid stroke="#27272a" vertical={false} />
          <XAxis dataKey="day" tickFormatter={shortDay} tick={{ fill: "#71717a", fontSize: 11 }} minTickGap={16} />
          <YAxis tickFormatter={(v) => eurShort(v)} tick={{ fill: "#71717a", fontSize: 11 }} width={56} />
          <Tooltip {...tooltipStyle} formatter={(v) => eur(Number(v))} labelFormatter={(l) => shortDay(String(l))} />
          <Bar dataKey="Ingresos" fill="#3f3f46" radius={[4, 4, 0, 0]} />
          <Bar dataKey="Costes" fill="#f43f5e" fillOpacity={0.55} radius={[4, 4, 0, 0]} />
          <Line dataKey="Beneficio" stroke={view === "con" ? "#34d399" : "#38bdf8"} strokeWidth={2.5} dot={false} />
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
          <CartesianGrid stroke="#27272a" vertical={false} />
          <XAxis dataKey="label" tick={{ fill: "#a1a1aa", fontSize: 10 }} interval={0} angle={-35} textAnchor="end" height={50} />
          <YAxis tickFormatter={(v) => eurShort(v)} tick={{ fill: "#71717a", fontSize: 11 }} width={56} />
          <Tooltip
            {...tooltipStyle}
            formatter={(_v, _n, item) => [eur((item?.payload as { raw: number }).raw), ""]}
            cursor={{ fill: "#27272a55" }}
          />
          <Bar dataKey="base" stackId="w" fill="transparent" isAnimationActive={false} />
          <Bar dataKey="value" stackId="w" radius={[4, 4, 4, 4]}>
            {rows.map((r, i) => (
              <Cell
                key={i}
                fill={r.kind === "start" ? "#71717a" : r.kind === "end" ? (r.raw >= 0 ? "#34d399" : "#f43f5e") : "#f43f5e"}
                fillOpacity={r.kind === "minus" ? 0.7 : 1}
              />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
