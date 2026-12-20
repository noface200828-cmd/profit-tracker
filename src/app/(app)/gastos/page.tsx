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
  return (
    <div className="mx-auto max-w-4xl space-y-4">
      <PageHeader title="Gastos fijos y herramientas" subtitle="Se prorratean por día en los informes. Los compartidos se reparten a partes iguales entre tiendas." />
      <div className="grid grid-cols-2 gap-3">
        <div className="card p-4">
          <div className="text-xs text-zinc-400">Gastos fijos activos</div>
          <div className="num text-xl font-semibold">{eur(perDay)}/día</div>
        </div>
        <div className="card p-4">
          <div className="text-xs text-zinc-400">Equivale a</div>
          <div className="num text-xl font-semibold">{eur(perDay * 30.44)}/mes</div>
        </div>
      </div>
      <Card title="Gastos">
        <ExpenseList items={items} stores={storeOpts} />
      </Card>
      <Card title="Añadir gasto">
        <ExpenseForm stores={storeOpts} />
      </Card>
    </div>
  );
}
