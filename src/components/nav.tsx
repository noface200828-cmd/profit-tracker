"use client";

import Link, { useLinkStatus } from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { BarChart3, FileText, Moon, Package, Receipt, Settings, Wallet } from "lucide-react";
import clsx from "clsx";

export const NAV = [
  { href: "/", label: "Resumen", icon: BarChart3 },
  { href: "/objetivos", label: "Objetivos", icon: Moon },
  { href: "/productos", label: "Productos", icon: Package },
  { href: "/informe", label: "Informe", icon: FileText },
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
  return (href: string) => (s ? `${href}?${s}` : href);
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
            aria-current={active ? "page" : undefined}
            className={clsx(
              "flex items-center gap-3 rounded-xl px-3 py-2 text-sm transition",
              active ? "bg-white font-semibold text-black" : "text-zinc-400 hover:text-white",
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

/** Señal inmediata al tocar: las pantallas se calculan en el servidor y pueden tardar un momento. */
function TabIcon({ icon: Icon }: { icon: (typeof NAV)[number]["icon"] }) {
  const { pending } = useLinkStatus();
  return <Icon className={clsx("h-6 w-6", pending && "animate-pulse text-white")} aria-hidden />;
}

export function BottomNav() {
  const path = usePathname();
  const withKeep = useKeep();
  return (
    <nav
      aria-label="Secciones"
      className="fixed inset-x-0 bottom-0 z-30 grid h-[var(--nav-h)] grid-cols-6 border-t border-zinc-900 bg-black/95 pb-[env(safe-area-inset-bottom)] pl-[env(safe-area-inset-left)] pr-[env(safe-area-inset-right)] backdrop-blur lg:hidden"
    >
      {/* En el móvil, Ajustes va arriba a la derecha. */}
      {NAV.filter((n) => n.href !== "/ajustes").map(({ href, label, icon }) => {
        const active = href === "/" ? path === "/" : path.startsWith(href);
        return (
          <Link
            key={href}
            href={withKeep(href)}
            aria-current={active ? "page" : undefined}
            className={clsx("flex flex-col items-center justify-center gap-0.5 text-[11px] max-[359px]:text-[10px] active:bg-zinc-900", active ? "font-semibold text-white" : "text-zinc-400")}
          >
            <TabIcon icon={icon} />
            {label}
          </Link>
        );
      })}
    </nav>
  );
}
