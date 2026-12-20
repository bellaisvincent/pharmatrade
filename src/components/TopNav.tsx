"use client";
import { usePathname, useRouter } from "next/navigation";
import { useTransition } from "react";
import { LayoutDashboard, Map, CalendarDays, Boxes, Rows3, FileImage, FlaskConical, ChevronDown, LogOut } from "lucide-react";
import { setPharmacy } from "@/lib/actions";
import clsx from "clsx";

// Les écrans principaux sont des pages autonomes servies par le serveur : liens classiques (rechargement complet)
const TABS = [
  { href: "/", label: "Tableau de bord", icon: LayoutDashboard },
  { href: "/plan", label: "Plan POS", icon: Map },
  { href: "/plan-promo", label: "Plan promo", icon: CalendarDays },
  { href: "/planogramme", label: "Planogramme", icon: Rows3 },
  { href: "/affiches", label: "Affiche promo", icon: FileImage },
  { href: "/labos", label: "Accords labos", icon: FlaskConical },
  { href: "/gammes", label: "Catalogue", icon: Boxes },
];

export default function TopNav({ pharmacies, currentId, canLogout, hide = [] }: { pharmacies: { id: number; name: string }[]; currentId: number; canLogout?: boolean; hide?: string[] }) {
  const path = usePathname();
  const router = useRouter();
  const [pending, start] = useTransition();
  const active = (href: string) => (href === "/" ? path === "/" : path === href || path.startsWith(href + "/"));
  return (
    <header className="sticky top-0 z-40 bg-gradient-to-r from-pharma-800 via-pharma-700 to-pharma-800 text-white shadow">
      <div className="mx-auto flex h-16 max-w-[1600px] items-stretch gap-4 px-4">
        <a href="/" className="flex items-center pr-2" title="Tableau de bord">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/logo.png" alt="PharmaTrade" width={188} height={44} className="h-10 w-auto rounded-lg bg-white px-2 py-0.5" />
        </a>
        <nav className="flex flex-1 items-end gap-1 overflow-x-auto">
          {TABS.filter((t) => !hide.includes(t.href)).map((t) => (
            <a
              key={t.href}
              href={t.href}
              className={clsx(
                "flex min-w-[92px] flex-col items-center gap-0.5 rounded-t-lg px-3 pb-2 pt-2 text-[13px] font-medium transition",
                active(t.href) ? "bg-[#f2f4f3] text-pharma-800" : "text-white/90 hover:bg-white/10"
              )}
            >
              <t.icon className="h-5 w-5" />
              {t.label}
            </a>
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
