import Link from "next/link";
import clsx from "clsx";
import { Star } from "@/components/star";
import { clock, eur, pct } from "@/lib/format";

export interface DayOrder {
  id: string;
  name: string;
  minute: number;
  place: string;
  collected: number;
  profit: number;
  margin: number | null;
  size: number;
  incomplete: boolean;
  refunded: boolean;
}

/** Los pedidos de un día en el móvil: las mismas estrellas del cielo (tamaño = cobrado), en tabla. */
export function DayOrders({ title, total, orders }: { title: string; total: number; orders: DayOrder[] }) {
  const ink = (n: number) => (n < 0 ? "text-red-400" : "text-white");
  const head = "border-b border-zinc-800 py-1.5 text-[0.8125rem] font-normal text-zinc-400";
  const cell = "border-b border-zinc-900 group-last:border-0";
  return (
    <section>
      <div className="mb-1.5 flex items-baseline justify-between gap-3 text-xl font-semibold tracking-[-0.025em]">
        <h2>{title}</h2>
        <span className={clsx("num", ink(total))}>{eur(total)}</span>
      </div>
      <table className="w-full table-fixed border-separate border-spacing-0">
        <thead>
          <tr>
            <th scope="col" className={clsx(head, "w-[47%] text-left")}>Pedido</th>
            <th scope="col" className={clsx(head, "w-[24%] text-right")}>Cobrado</th>
            <th scope="col" className={clsx(head, "w-[29%] text-right")}>Beneficio</th>
          </tr>
        </thead>
        <tbody>
          {orders.map((o) => (
            <tr key={o.id} className="group relative active:bg-zinc-900">
              <th scope="row" className={clsx(cell, "text-left font-normal")}>
                {/* El enlace cubre la fila entera */}
                <Link href={`/pedidos/detalle?id=${encodeURIComponent(o.id)}`} prefetch={false} className="flex min-h-14 items-center gap-2.5 py-2 after:absolute after:inset-0">
                  <span className="flex w-6.5 shrink-0 justify-center">
                    <Star size={o.size} hollow={o.incomplete} className={ink(o.profit)} />
                  </span>
                  <span className="min-w-0">
                    <span className="block truncate text-[0.9375rem] font-medium leading-5 text-white">
                      {o.name} <span className="num font-normal text-zinc-400">{clock(o.minute)}</span>
                    </span>
                    <span className="block truncate text-[0.8125rem] leading-[1.125rem] text-zinc-400">{o.place}</span>
                    {(o.incomplete || o.refunded) && (
                      <span className="block text-[0.8125rem] leading-[1.125rem] text-zinc-200">
                        {[o.incomplete && "Falta el coste", o.refunded && "Con reembolso"].filter(Boolean).join(", ")}
                      </span>
                    )}
                  </span>
                </Link>
              </th>
              <td className={clsx(cell, "num whitespace-nowrap text-right text-sm text-zinc-400")}>{eur(o.collected)}</td>
              <td className={clsx(cell, "num whitespace-nowrap text-right")}>
                <span className={clsx("block text-[1.0625rem] font-semibold leading-5 tracking-[-0.02em]", ink(o.profit))}>{eur(o.profit)}</span>
                <span className="block text-[0.8125rem] leading-[1.125rem] text-zinc-400">{pct(o.margin)}</span>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}
