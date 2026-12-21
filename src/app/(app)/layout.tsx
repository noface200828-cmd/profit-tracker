import Link from "next/link";
import { Suspense } from "react";
import { LogOut } from "lucide-react";
import { BottomNav, SideNav } from "@/components/nav";
import { SyncStatus } from "@/components/sync-status";
import { logout } from "@/app/login/actions";
import { getStores } from "@/lib/server/data";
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
          <div className="text-base font-semibold tracking-tight">Profit Tracker</div>
          <div className="text-xs text-zinc-500">{stores.map((s) => s.name).join(" · ")}</div>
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
      <main className="min-w-0 flex-1 px-3 pb-24 pt-3 sm:px-6 lg:pb-10 lg:pt-6">
        <div className="mb-3 flex items-center justify-between gap-3 lg:hidden">
          <Link href="/" className="text-base font-semibold tracking-tight">Profit Tracker</Link>
          {sync("py-1")}
        </div>
        {children}
      </main>
      <Suspense>
        <BottomNav />
      </Suspense>
    </div>
  );
}
