import Link from "next/link";
import { Plus } from "lucide-react";
import { pharmacyId } from "@/lib/session";
import { operations } from "@/lib/queries";
import { eur, pct, frDate, OP_KINDS } from "@/lib/calc";
import { PageTitle, KindBadge, StatusBadge, Progress } from "@/components/ui";

export default async function OperationsPage({ searchParams }: { searchParams: Promise<{ statut?: string; type?: string }> }) {
  const sp = await searchParams;
  let ops = await operations(await pharmacyId());
  if (sp.statut) ops = ops.filter((o) => o.status === sp.statut);
  if (sp.type) ops = ops.filter((o) => o.kind === sp.type);
  ops.sort((a, b) => (a.status === b.status ? a.start_date.localeCompare(b.start_date) : ["en_cours", "a_venir", "terminee"].indexOf(a.status) - ["en_cours", "a_venir", "terminee"].indexOf(b.status)));
  const f = (k: string, v?: string) => { const q = new URLSearchParams({ ...(sp.statut ? { statut: sp.statut } : {}), ...(sp.type ? { type: sp.type } : {}) }); if (v) q.set(k, v); else q.delete(k); return `/operations?${q}`; };
  return (
    <div>
      <PageTitle title="Opérations commerciales" subtitle="Chaque opération est reliée à un objectif, un emplacement du plan et des dates.">
        <Link href="/operations/nouvelle" className="btn-primary"><Plus className="h-4 w-4" />Nouvelle opération</Link>
      </PageTitle>
      <div className="mb-3 flex flex-wrap gap-2 text-sm">
        {[["", "Toutes"], ["en_cours", "En cours"], ["a_venir", "À venir"], ["terminee", "Terminées"]].map(([v, l]) => (
          <Link key={v} href={f("statut", v)} className={`chip !px-3 !py-1 ${(sp.statut ?? "") === v ? "bg-pharma-600 text-white" : "bg-white text-gray-700 ring-1 ring-gray-200"}`}>{l}</Link>
        ))}
        <span className="mx-2 w-px bg-gray-300" />
        {[["", "Tous types"], ...Object.entries(OP_KINDS).map(([k, v]) => [k, v.label])].map(([v, l]) => (
          <Link key={v} href={f("type", v)} className={`chip !px-3 !py-1 ${(sp.type ?? "") === v ? "bg-pharma-600 text-white" : "bg-white text-gray-700 ring-1 ring-gray-200"}`}>{l}</Link>
        ))}
      </div>
      <div className="card overflow-x-auto">
        <table className="table">
          <thead><tr><th>Type</th><th>Opération</th><th>Dates</th><th>Emplacement</th><th>Objectif</th><th className="num">Remise</th><th className="num">CA prév.</th><th className="num">Marge prév.</th><th className="num">Marge réelle</th><th>Écoulement</th><th>Statut</th></tr></thead>
          <tbody>
            {ops.map((o) => (
              <tr key={o.id}>
                <td><KindBadge kind={o.kind} /></td>
                <td><Link href={`/operations/${o.id}`} className="font-semibold text-gray-900 hover:text-pharma-700">{o.title}</Link><div className="text-xs text-gray-500">{o.brands_list ?? o.brand ?? "—"}</div></td>
                <td className="whitespace-nowrap text-xs">{frDate(o.start_date)}<br />{frDate(o.end_date)}</td>
                <td>{o.element_label ?? <span className="text-red-600">À placer</span>}</td>
                <td className="text-xs">{o.objective ?? <span className="text-red-600">Aucun</span>}</td>
                <td className="num">{o.discount_pct ? `-${o.discount_pct} %` : "—"}</td>
                <td className="num">{eur(o.metrics.caPrev)}</td>
                <td className="num">{eur(o.metrics.margePrev)}</td>
                <td className="num">{o.status === "a_venir" ? "—" : eur(o.metrics.margeReel)}</td>
                <td className="w-28">{o.metrics.qtyOrdered ? <><Progress value={o.metrics.tauxEcoulement} /><div className="text-xs text-gray-500">{pct(o.metrics.tauxEcoulement, 0)}</div></> : "—"}</td>
                <td><StatusBadge status={o.status} /></td>
              </tr>
            ))}
          </tbody>
        </table>
        {ops.length === 0 && <p className="p-4 text-sm text-gray-500">Aucune opération.</p>}
      </div>
    </div>
  );
}
