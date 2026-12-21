import Link from "next/link";
import { Suspense } from "react";
import { LogOut, Settings } from "lucide-react";
import { BottomNav, SideNav } from "@/components/nav";
import { Celebration } from "@/components/celebration";
import { Moon } from "@/components/moon";
import { SyncStatus } from "@/components/sync-status";
import { logout } from "@/app/login/actions";
import { getStores } from "@/lib/server/data";
import { getGoals } from "@/lib/server/goals";
import { refreshStatus, STALE_MS } from "@/lib/server/refresh";

const renderTime = () => Date.now();

export const dynamic = "force-dynamic";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const [stores, status] = await Promise.all([getStores(), refreshStatus()]);
  const sync = (className: string) =>
    status.connected && <SyncStatus lastAt={status.lastAt} staleMs={STALE_MS} renderedAt={renderTime()} className={className} />;
  return (
    <div className="flex min-h-dvh">
      <aside className="sticky top-0 hidden h-dvh w-56 shrink-0 flex-col border-r border-zinc-900 bg-black p-4 lg:flex">
        <Link href="/" className="mb-6 block px-3">
          <div className="flex items-center gap-2 text-base font-semibold tracking-tight"><Moon value={0.25} size={18} /> Profit Tracker</div>
          <div className="mt-1 text-xs text-zinc-500">{stores.map((s) => s.name).join(", ")}</div>
        </Link>
        <Suspense>
          <SideNav />
        </Suspense>
        <div className="mt-auto">{sync("w-full px-3 py-2")}</div>
        <form action={logout}>
          <button className="flex w-full items-center gap-3 rounded-xl px-3 py-2 text-sm text-zinc-500 hover:text-zinc-200">
            <LogOut className="h-4 w-4" /> Salir
          </button>
        </form>
      </aside>
      <main className="page-pad min-w-0 flex-1">
        <div className="mb-1 flex min-h-11 items-center justify-between gap-2 lg:hidden">
          <Link href="/" className="flex min-h-11 items-center gap-2 whitespace-nowrap text-base font-semibold tracking-tight"><Moon value={0.25} size={18} /> Profit Tracker</Link>
          <div className="-mr-2.5 flex items-center">
            {sync("min-h-11 px-1")}
            <Link href="/ajustes" aria-label="Ajustes" className="flex h-11 w-11 items-center justify-center text-zinc-400 hover:text-white"><Settings className="h-5 w-5" /></Link>
          </div>
        </div>
        {children}
      </main>
      <Suspense>
        <BottomNav />
      </Suspense>
      <Suspense>
        <News />
      </Suspense>
    </div>
  );
}

async function News() {
  const goals = await getGoals();
  return goals && goals.fresh.length > 0 ? <Celebration fresh={goals.fresh} first={goals.state.seen == null} /> : null;
}
