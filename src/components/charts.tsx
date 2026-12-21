"use client";

import {
  Bar,
  CartesianGrid,
  ComposedChart,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { DailyPoint } from "@/lib/calc";
import { eur, eurShort } from "@/lib/format";

/** Paleta blanco/negro: ingresos gris claro, costes gris oscuro, beneficio blanco. */
const C = {
  grid: "#1c1c1f",
  axis: "#71717a",
  revenue: "#a1a1aa",
  costs: "#3f3f46",
  profit: "#ffffff",
};

const tooltipStyle = {
  contentStyle: { background: "#000", border: "1px solid #3f3f46", borderRadius: 12, fontSize: 12, color: "#fff" },
  labelStyle: { color: "#a1a1aa" },
  itemStyle: { color: "#fff" },
};

const shortDay = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}`;

export function DailyChart({ data, view }: { data: (DailyPoint & { to?: string })[]; view: "con" | "sin" }) {
  const rows = data.map((d) => ({
    day: d.day,
    span: d.to && d.to !== d.day ? `${shortDay(d.day)} – ${shortDay(d.to)}` : shortDay(d.day),
    Pedidos: d.orders,
    Ingresos: d.revenue,
    Costes: view === "con" ? d.costs + d.vat : d.costs,
    Beneficio: view === "con" ? d.profitAfterVat : d.profitBeforeVat,
  }));
  return (
    <div className="h-64 sm:h-72">
      <ResponsiveContainer width="100%" height="100%">
        <ComposedChart data={rows} margin={{ left: -4, right: 8, top: 8 }} barGap={1} barCategoryGap="18%">
          <CartesianGrid stroke={C.grid} vertical={false} />
          <XAxis dataKey="day" tickFormatter={shortDay} tick={{ fill: C.axis, fontSize: 11 }} stroke={C.grid} minTickGap={16} />
          <YAxis tickFormatter={(v) => eurShort(v)} tick={{ fill: C.axis, fontSize: 11 }} stroke={C.grid} width={56} />
          <Tooltip {...tooltipStyle} formatter={(v) => eur(Number(v))} labelFormatter={(l, items) => {
              const row = items?.[0]?.payload as { span: string; Pedidos: number } | undefined;
              return row ? `${row.span} · ${row.Pedidos} pedido${row.Pedidos === 1 ? "" : "s"}` : shortDay(String(l));
            }} cursor={{ fill: "#ffffff0d" }} />
          <Bar dataKey="Ingresos" maxBarSize={36} fill={C.revenue} radius={[3, 3, 0, 0]} />
          <Bar dataKey="Costes" maxBarSize={36} fill={C.costs} radius={[3, 3, 0, 0]} />
          <Line dataKey="Beneficio" stroke={C.profit} strokeWidth={2.5} dot={rows.length <= 14 ? { r: 3, fill: C.profit, strokeWidth: 0 } : false} />
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  );
}
