"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { BarChart3, Package, Receipt, Settings, ShoppingBag, Wallet } from "lucide-react";
import clsx from "clsx";

export const NAV = [
  { href: "/", label: "Resumen", icon: BarChart3 },
  { href: "/pedidos", label: "Pedidos", icon: ShoppingBag },
  { href: "/productos", label: "Productos", icon: Package },
  { href: "/costes", label: "Costes", icon: Receipt },
  { href: "/gastos", label: "Gastos", icon: Wallet },
  { href: "/ajustes", label: "Ajustes", icon: Settings },
];

/** Mantiene los filtros (tienda, rango, IVA) al cambiar de sección. */
function useKeep() {
  const sp = useSearchParams();
  const keep = new URLSearchParams();
  for (const k of ["tienda", "rango", "desde", "hasta", "iva"]) {
    const v = sp.get(k);
    if (v) keep.set(k, v);
  }
  const s = keep.toString();
  return (href: string) => (s && href !== "/ajustes" && href !== "/gastos" && href !== "/costes" ? `${href}?${s}` : href);
}

export function SideNav() {
  const path = usePathname();
  const withKeep = useKeep();
  return (
    <nav className="space-y-1">
      {NAV.map(({ href, label, icon: Icon }) => {
        const active = href === "/" ? path === "/" : path.startsWith(href);
        return (
          <Link
            key={href}
            href={withKeep(href)}
            className={clsx(
              "flex items-center gap-3 rounded-xl px-3 py-2 text-sm transition",
              active ? "bg-zinc-800 text-white" : "text-zinc-400 hover:bg-zinc-900 hover:text-zinc-200",
            )}
          >
            <Icon className="h-4 w-4" />
            {label}
          </Link>
        );
      })}
    </nav>
  );
}

export function BottomNav() {
  const path = usePathname();
  const withKeep = useKeep();
  return (
    <nav className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-6 border-t border-zinc-800 bg-zinc-950/95 pb-[env(safe-area-inset-bottom)] backdrop-blur lg:hidden">
      {NAV.map(({ href, label, icon: Icon }) => {
        const active = href === "/" ? path === "/" : path.startsWith(href);
        return (
          <Link
            key={href}
            href={withKeep(href)}
            className={clsx("flex flex-col items-center gap-1 py-2 text-[10px]", active ? "text-emerald-400" : "text-zinc-500")}
          >
            <Icon className="h-5 w-5" />
            {label}
          </Link>
        );
      })}
    </nav>
  );
}
