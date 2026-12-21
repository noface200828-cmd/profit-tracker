import Link from "next/link";
import { Suspense } from "react";
import { LogOut } from "lucide-react";
import { BottomNav, SideNav } from "@/components/nav";
import { Refresher } from "@/components/refresher";
import { logout } from "@/app/login/actions";

export const dynamic = "force-dynamic";

import { getStores } from "@/lib/server/data";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-dvh">
      <aside className="sticky top-0 hidden h-dvh w-56 shrink-0 flex-col border-r border-zinc-900 bg-black p-4 lg:flex">
        <Link href="/" className="mb-6 block px-3">
          <div className="text-base font-semibold tracking-tight">Profit Tracker</div>
          <div className="text-xs text-zinc-500">{(await getStores()).map((s) => s.name).join(" · ")}</div>
        </Link>
        <Suspense>
          <SideNav />
        </Suspense>
        <form action={logout} className="mt-auto">
          <button className="flex w-full items-center gap-3 rounded-xl px-3 py-2 text-sm text-zinc-500 hover:text-zinc-200">
            <LogOut className="h-4 w-4" /> Salir
          </button>
        </form>
      </aside>
      <main className="page-pad min-w-0 flex-1">
        <div className="mb-1 flex min-h-11 items-center justify-between lg:hidden">
          <Link href="/" className="flex min-h-11 items-center text-base font-semibold tracking-tight">Profit Tracker</Link>
          <Refresher />
        </div>
        {children}
      </main>
      <Suspense>
        <BottomNav />
      </Suspense>
    </div>
  );
}
