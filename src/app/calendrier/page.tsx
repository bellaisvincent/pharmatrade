import Link from "next/link";
import { ChevronLeft, ChevronRight, Plus } from "lucide-react";
import { pharmacyId } from "@/lib/session";
import { operations, floorPlan } from "@/lib/queries";
import { MONTHS_SHORT, OP_KINDS, todayIso, frDate } from "@/lib/calc";
import { PageTitle } from "@/components/ui";

const dayOfYear = (iso: string, y: number) => (Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10)) - Date.UTC(y, 0, 1)) / 86400000;

export default async function Calendrier({ searchParams }: { searchParams: Promise<{ y?: string }> }) {
  const sp = await searchParams;
  const now = new Date();
  const year = Number(sp.y) || now.getFullYear();
  const pid = await pharmacyId();
  const [ops, { elements }] = await Promise.all([operations(pid, { from: `${year}-01-01`, to: `${year}-12-31` }), floorPlan(pid)]);
  const daysInYear = dayOfYear(`${year + 1}-01-01`, year);
  const rows: { key: string; label: string; ops: typeof ops }[] = [];
  for (const e of elements.filter((e) => e.kind === "tg" || e.kind === "bac").sort((a, b) => (a.kind === b.kind ? a.label.localeCompare(b.label, "fr", { numeric: true }) : a.kind === "tg" ? -1 : 1))) {
    rows.push({ key: String(e.id), label: e.label, ops: ops.filter((o) => o.plan_element_id === e.id) });
  }
  const other = ops.filter((o) => !rows.some((r) => r.ops.includes(o)));
  if (other.length) rows.push({ key: "autres", label: "Autres / animations", ops: other });
  const today = todayIso();
  const todayX = today.startsWith(String(year)) ? (dayOfYear(today, year) / daysInYear) * 100 : null;

  return (
    <div>
      <PageTitle title={`Calendrier marketing ${year}`} subtitle="Vue 12 mois par emplacement : chaque barre est une opération (cliquez pour ouvrir la fiche).">
        <Link className="btn-ghost" href={`/calendrier?y=${year - 1}`}><ChevronLeft className="h-4 w-4" />{year - 1}</Link>
        <Link className="btn-ghost" href={`/calendrier?y=${year + 1}`}>{year + 1}<ChevronRight className="h-4 w-4" /></Link>
        <Link className="btn-primary" href="/operations/nouvelle"><Plus className="h-4 w-4" />Nouvelle opération</Link>
      </PageTitle>
      <div className="card overflow-x-auto p-4">
        <div className="min-w-[1000px]">
          <div className="grid grid-cols-[150px_1fr] border-b border-gray-200 pb-1 text-xs font-semibold text-gray-500">
            <div>Emplacement</div>
            <div className="grid grid-cols-12">{MONTHS_SHORT.map((m, i) => <Link key={m} href={`/plan?m=${year}-${String(i + 1).padStart(2, "0")}`} className="text-center hover:text-pharma-700">{m}</Link>)}</div>
          </div>
          {rows.map((r) => {
            // empilement des opérations qui se chevauchent
            const lanes: (typeof ops)[] = [];
            for (const o of r.ops) {
              const lane = lanes.find((l) => l.every((x) => x.end_date < o.start_date || x.start_date > o.end_date));
              if (lane) lane.push(o); else lanes.push([o]);
            }
            return (
              <div key={r.key} className="grid grid-cols-[150px_1fr] border-b border-gray-100">
                <div className="py-2 text-sm font-semibold text-gray-700">{r.label}</div>
                <div className="relative" style={{ height: Math.max(1, lanes.length) * 34 + 8 }}>
                  <div className="absolute inset-0 grid grid-cols-12">{MONTHS_SHORT.map((m, i) => <div key={m} className={`border-l border-gray-100 ${i % 2 ? "bg-gray-50/60" : ""}`} />)}</div>
                  {todayX !== null && <div className="absolute bottom-0 top-0 w-0.5 bg-red-400" style={{ left: `${todayX}%` }} />}
                  {lanes.flatMap((lane, li) => lane.map((o) => {
                    const s = Math.max(0, dayOfYear(o.start_date, year));
                    const e = Math.min(daysInYear, dayOfYear(o.end_date, year) + 1);
                    const k = OP_KINDS[o.kind] ?? OP_KINDS.tg;
                    return (
                      <Link key={o.id} href={`/operations/${o.id}`} title={`${o.title} · ${frDate(o.start_date)} → ${frDate(o.end_date)}${o.brands_list ? " · " + o.brands_list : ""}`}
                        className="absolute flex h-7 items-center overflow-hidden rounded-md px-2 text-xs font-semibold shadow-sm ring-1 ring-black/5 hover:brightness-110"
                        style={{ left: `${(s / daysInYear) * 100}%`, width: `max(${((e - s) / daysInYear) * 100}%, 8px)`, top: 4 + li * 34, background: k.bg, color: k.color, opacity: o.status === "terminee" ? 0.6 : 1 }}>
                        <span className="truncate">{o.title}{o.discount_pct ? ` -${o.discount_pct}%` : ""}</span>
                      </Link>
                    );
                  }))}
                </div>
              </div>
            );
          })}
          <div className="mt-3 flex flex-wrap gap-4 text-xs text-gray-600">
            {Object.entries(OP_KINDS).map(([k, v]) => <span key={k} className="flex items-center gap-1.5"><span className="h-3 w-5 rounded" style={{ background: v.bg }} />{v.label}</span>)}
            <span className="flex items-center gap-1.5"><span className="h-3 w-0.5 bg-red-400" />Aujourd&apos;hui</span>
          </div>
        </div>
      </div>
    </div>
  );
}
