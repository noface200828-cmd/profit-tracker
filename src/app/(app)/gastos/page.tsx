import { getDb, schema } from "@/db";
import { daysInMonth, daysInYear } from "@/lib/calc";
import { Card, PageHeader } from "@/components/ui";
import { eur } from "@/lib/format";
import { todayMadrid } from "@/lib/range";
import { getStores } from "@/lib/server/data";
import { ExpenseForm } from "./expense-form";
import { ExpenseList } from "./expense-list";

export default async function ExpensesPage() {
  const db = await getDb();
  const [rows, stores] = await Promise.all([db.select().from(schema.expenses).orderBy(schema.expenses.name), getStores()]);
  const today = todayMadrid();
  const items = rows.map((e) => {
    const eurAmount = e.amount * (e.fxRateToEur || 1);
    const active = String(e.startDate) <= today && (!e.endDate || String(e.endDate) >= today);
    const perDay = !active ? 0 : e.period === "monthly" ? eurAmount / daysInMonth(today) : e.period === "yearly" ? eurAmount / daysInYear(today) : 0;
    return {
      id: e.id, name: e.name, category: e.category, amount: e.amount, currency: e.currency, fxRateToEur: e.fxRateToEur,
      period: e.period, startDate: String(e.startDate), endDate: e.endDate ? String(e.endDate) : null, storeId: e.storeId,
      missingAmount: e.missingAmount, perDay,
    };
  });
  const perDay = items.reduce((a, e) => a + e.perDay, 0);
  const storeOpts = stores.map((s) => ({ id: s.id, name: s.name }));
  const monthly = perDay * 30.44;
  const pending = items.filter((e) => e.missingAmount).length;
  const active = items.filter((e) => e.perDay > 0).length;
  return (
    <div className="mx-auto max-w-4xl space-y-4">
      <PageHeader title="Gastos fijos y herramientas" subtitle="Lo que pagas cada mes o cada año. Se reparte por día en los informes; los gastos compartidos se dividen a partes iguales entre las tiendas." />
      <div className="card grid grid-cols-3">
        <div className="border-r border-zinc-900 p-3 sm:p-4">
          <div className="text-xs text-zinc-400">Total al mes</div>
          <div className="num mt-1 text-lg font-semibold sm:text-2xl text-white">{eur(monthly)}</div>
        </div>
        <div className="border-r border-zinc-900 p-3 sm:p-4">
          <div className="text-xs text-zinc-400">Al día</div>
          <div className="num mt-1 text-lg font-semibold sm:text-2xl text-zinc-300">{eur(perDay)}</div>
        </div>
        <div className="p-3 sm:p-4">
          <div className="text-xs text-zinc-400">Gastos activos</div>
          <div className="num mt-1 text-lg font-semibold sm:text-2xl text-zinc-300">{active}</div>
          {pending > 0 && <div className="text-xs text-zinc-500">{pending} sin importe todavía</div>}
        </div>
      </div>
      <Card title={`Gastos (${items.length})`}>
        <ExpenseList items={items} stores={storeOpts} />
      </Card>
      <Card title="Añadir gasto">
        <ExpenseForm stores={storeOpts} />
      </Card>
    </div>
  );
}
