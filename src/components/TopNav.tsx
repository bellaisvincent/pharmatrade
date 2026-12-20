"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useTransition } from "react";
import { LayoutDashboard, Map, ClipboardList, CalendarDays, Boxes, BarChart3, Target, ChevronDown, Plus, LogOut } from "lucide-react";
import { setPharmacy } from "@/lib/actions";
import clsx from "clsx";

const TABS = [
  { href: "/", label: "Tableau de bord", icon: LayoutDashboard },
  { href: "/plan", label: "Plan POS", icon: Map },
  { href: "/plan-commercial", label: "Plan commercial", icon: Target },
  { href: "/operations", label: "Opérations", icon: ClipboardList },
  { href: "/calendrier", label: "Calendrier", icon: CalendarDays },
  { href: "/gammes", label: "Gammes", icon: Boxes },
  { href: "/performances", label: "Performances", icon: BarChart3 },
];

export default function TopNav({ pharmacies, currentId, canLogout }: { pharmacies: { id: number; name: string }[]; currentId: number; canLogout?: boolean }) {
  const path = usePathname();
  const router = useRouter();
  const [pending, start] = useTransition();
  const active = (href: string) => (href === "/" ? path === "/" : path === href || path.startsWith(href + "/"));
  return (
    <header className="sticky top-0 z-40 bg-gradient-to-r from-pharma-800 via-pharma-700 to-pharma-800 text-white shadow">
      <div className="mx-auto flex h-16 max-w-[1600px] items-stretch gap-4 px-4">
        <Link href="/" className="flex items-center gap-2 pr-2">
          <Plus className="h-9 w-9 rounded-md bg-pharma-400 p-1 text-white" strokeWidth={4} />
          <span className="text-2xl font-bold tracking-tight">Pharma Trade</span>
          <span className="hidden text-lg font-light text-pharma-100 xl:inline">– Trade Planner</span>
        </Link>
        <nav className="flex flex-1 items-end gap-1 overflow-x-auto">
          {TABS.map((t) => (
            <Link
              key={t.href}
              href={t.href}
              className={clsx(
                "flex min-w-[92px] flex-col items-center gap-0.5 rounded-t-lg px-3 pb-2 pt-2 text-[13px] font-medium transition",
                active(t.href) ? "bg-[#f2f4f3] text-pharma-800" : "text-white/90 hover:bg-white/10"
              )}
            >
              <t.icon className="h-5 w-5" />
              {t.label}
            </Link>
          ))}
        </nav>
        <div className="flex items-center">
          <label className="relative">
            <select
              className="cursor-pointer appearance-none rounded-lg border border-white/50 bg-transparent py-2 pl-3 pr-9 text-sm font-medium text-white outline-none hover:bg-white/10"
              value={currentId}
              disabled={pending}
              onChange={(e) => start(async () => { await setPharmacy(Number(e.target.value)); router.refresh(); })}
            >
              {pharmacies.map((p) => (
                <option key={p.id} value={p.id} className="text-gray-900">{p.name}</option>
              ))}
            </select>
            <ChevronDown className="pointer-events-none absolute right-2.5 top-2.5 h-4 w-4" />
          </label>
          {canLogout && <a href="/deconnexion" title="Se déconnecter" className="ml-2 rounded-lg p-2 hover:bg-white/10"><LogOut className="h-5 w-5" /></a>}
        </div>
      </div>
    </header>
  );
}
