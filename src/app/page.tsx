import Link from "next/link";
import { TrendingUp, Euro, Percent, ShoppingBasket, ShoppingCart, Wallet, Target, Package } from "lucide-react";
import { pharmacyId } from "@/lib/session";
import { dashboard } from "@/lib/queries";
import { MONTHS, eur, pct, num, frDate } from "@/lib/calc";
import { Kpi, PageTitle, KindBadge, Progress, StatusBadge } from "@/components/ui";
import { RevenueChart, HBarChart } from "@/components/charts/Charts";

export default async function Dashboard() {
  const d = await dashboard(await pharmacyId());
  const evo = d.ytd.revenuePrev ? d.ytd.revenue / d.ytd.revenuePrev - 1 : 0;
  const tdm = d.ytd.revenue ? d.ytd.margin / d.ytd.revenue : 0;
  const tdmPrev = d.ytd.revenuePrev ? d.ytd.marginPrev / d.ytd.revenuePrev : 0;
  const progress = d.current.target ? d.current.revenue / d.current.target : 0;
  return (
    <div>
      <PageTitle title="Tableau de bord" subtitle={`Pilotage commercial · ${MONTHS[d.month]} ${d.year} · montants HT, ventes parapharmacie et OTC importées`}>
        <Link href="/plan-commercial" className="btn-primary"><Target className="h-4 w-4" />Construire le plan du mois</Link>
      </PageTitle>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Kpi icon={<Euro className="h-4 w-4" />} label={`CA HT ${MONTHS[d.month].toLowerCase()} (en cours)`} value={eur(d.current.revenue)}
          sub={<><div className="mb-1">{pct(progress, 0)} de l&apos;objectif ({eur(d.current.target)})</div><Progress value={progress} /></>} />
        <Kpi icon={<TrendingUp className="h-4 w-4" />} label={`CA HT cumulé ${d.year}`} value={eur(d.ytd.revenue)} tone={evo >= 0 ? "up" : "down"} sub={`${evo >= 0 ? "+" : ""}${pct(evo)} vs ${d.year - 1} même période`} />
        <Kpi icon={<Wallet className="h-4 w-4" />} label={`Marge HT cumulée ${d.year}`} value={eur(d.ytd.margin)} tone={d.ytd.margin >= d.ytd.marginPrev ? "up" : "down"} sub={`${eur(d.ytd.margin - d.ytd.marginPrev)} vs ${d.year - 1}`} />
        <Kpi icon={<Percent className="h-4 w-4" />} label="Taux de marque" value={pct(tdm)} tone={tdm >= tdmPrev ? "up" : "down"} sub={`${tdm >= tdmPrev ? "+" : ""}${num((tdm - tdmPrev) * 100, 1)} pt vs ${d.year - 1}`} />
      </div>

      <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Kpi icon={<ShoppingBasket className="h-4 w-4" />} label="TG en place" value={`${d.counts.tg}`} sub={`${d.running.filter((o) => o.kind === "tg").length} opération(s) TG en cours`} />
        <Kpi icon={<ShoppingCart className="h-4 w-4" />} label="Bacs promotionnels" value={`${d.counts.bac}`} sub={`${d.running.filter((o) => o.kind === "bac" || o.kind === "destockage").length} bac(s) actif(s)`} />
        <Kpi icon={<Target className="h-4 w-4" />} label={`Budget promo ${d.year}`} value={eur(d.budgetEngaged)}
          sub={<><div className="mb-1">engagé sur {eur(d.budgetPlanned)} prévus</div><Progress value={d.budgetPlanned ? d.budgetEngaged / d.budgetPlanned : 0} tone="purple" /></>} />
        <Kpi icon={<Package className="h-4 w-4" />} label="Stock (valeur d'achat)" value={eur(d.stock.value)} sub={`${d.stock.refs} références`} />
      </div>

      <div className="mt-4 grid gap-4 xl:grid-cols-3">
        <div className="card p-4 xl:col-span-2">
          <div className="card-title mb-2">Chiffre d&apos;affaires mensuel {d.year} vs {d.year - 1} et objectifs</div>
          <RevenueChart data={d.chart} />
        </div>
        <div className="card p-4">
          <div className="card-title mb-2">Rentabilité des opérations terminées ({d.year})</div>
          <dl className="space-y-2 text-sm">
            <div className="flex justify-between"><dt className="text-gray-600">Opérations analysées</dt><dd className="font-semibold">{d.opsPerf.count}</dd></div>
            <div className="flex justify-between"><dt className="text-gray-600">Marge réalisée</dt><dd className="font-semibold text-pharma-700">{eur(d.opsPerf.margin)}</dd></div>
            <div className="flex justify-between"><dt className="text-gray-600">Budget promo consommé</dt><dd className="font-semibold">{eur(d.opsPerf.budget)}</dd></div>
            <div className="flex justify-between"><dt className="text-gray-600">Marge nette après budget</dt><dd className="font-semibold text-pharma-700">{eur(d.opsPerf.margin - d.opsPerf.budget)}</dd></div>
            <div><div className="mb-1 flex justify-between"><dt className="text-gray-600">Taux d&apos;écoulement moyen</dt><dd className="font-semibold">{pct(d.opsPerf.sellThrough, 0)}</dd></div><Progress value={d.opsPerf.sellThrough} /></div>
          </dl>
          <div className="card-title mb-2 mt-5">Marge par univers (12 mois)</div>
          <HBarChart data={d.universes.slice(0, 7)} valueKey="margin" nameKey="name" height={220} />
        </div>
      </div>

      <div className="mt-4 grid gap-4 xl:grid-cols-3">
        <OpsCard title="Opérations en cours" ops={d.running} empty="Aucune opération en cours." />
        <OpsCard title="Opérations à venir" ops={d.upcoming} empty="Aucune opération programmée." />
        <div className="card p-4">
          <div className="card-title mb-2">Performance des marques (12 mois)</div>
          <table className="table">
            <thead><tr><th>Marque</th><th className="num">CA HT</th><th className="num">Marge</th><th className="num">Évol.</th></tr></thead>
            <tbody>
              {d.topBrands.map((b) => {
                const e = b.revenue_prev ? b.revenue / b.revenue_prev - 1 : 0;
                return (
                  <tr key={b.id}>
                    <td className="font-medium">{b.name}</td>
                    <td className="num">{eur(b.revenue)}</td>
                    <td className="num">{pct(b.revenue ? b.margin / b.revenue : 0, 0)}</td>
                    <td className={`num ${e >= 0 ? "text-pharma-600" : "text-red-600"}`}>{e >= 0 ? "+" : ""}{pct(e, 0)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          <Link href="/gammes?tab=marques" className="mt-2 inline-block text-sm text-pharma-700 underline">Toutes les marques</Link>
        </div>
      </div>
    </div>
  );
}

type Op = Awaited<ReturnType<typeof dashboard>>["running"][number];
function OpsCard({ title, ops, empty }: { title: string; ops: Op[]; empty: string }) {
  return (
    <div className="card p-4">
      <div className="card-title mb-2">{title}</div>
      {ops.length === 0 && <p className="text-sm text-gray-500">{empty}</p>}
      <ul className="divide-y divide-gray-100">
        {ops.map((o) => (
          <li key={o.id}>
            <Link href={`/operations/${o.id}`} className="flex items-center gap-2 py-2 hover:bg-gray-50">
              <KindBadge kind={o.kind} label={o.element_label ?? undefined} />
              <div className="min-w-0 flex-1">
                <div className="truncate text-sm font-semibold">{o.title}</div>
                <div className="truncate text-xs text-gray-500">{frDate(o.start_date)} → {frDate(o.end_date)} · {o.brands_list ?? o.brand ?? ""}</div>
              </div>
              <div className="text-right text-xs">
                <div className="font-semibold text-gray-800">{eur(o.metrics.margePrev)}</div>
                <StatusBadge status={o.status} />
              </div>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
