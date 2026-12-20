import Link from "next/link";
import clsx from "clsx";
import { pharmacyId } from "@/lib/session";
import { getDb } from "@/lib/db";
import { operations, floorPlan } from "@/lib/queries";
import { eur, pct, num } from "@/lib/calc";
import { PageTitle, KindBadge, Placeholder, Progress } from "@/components/ui";

export default async function Performances({ searchParams }: { searchParams: Promise<{ axe?: string; periode?: string }> }) {
  const sp = await searchParams;
  const axe = sp.axe ?? "univers";
  const periode = sp.periode ?? "12m";
  const pid = await pharmacyId();
  const db = await getDb();
  const range = periode === "3m" ? 3 : periode === "6m" ? 6 : 12;
  const col = axe === "marque" ? "b.name" : axe === "famille" ? "f.name" : axe === "produit" ? "p.name" : "u.name";
  const rows = await db.query<{ k: string | null; qty: number; revenue: number; margin: number; revenue_prev: number; stock: number }>(
    `select ${col} k, coalesce(sum(s.quantity) filter (where s.month > date_trunc('month',current_date) - make_interval(months => $2)),0)::int qty,
       coalesce(sum(s.revenue_ht) filter (where s.month > date_trunc('month',current_date) - make_interval(months => $2)),0)::float revenue,
       coalesce(sum(s.margin_ht) filter (where s.month > date_trunc('month',current_date) - make_interval(months => $2)),0)::float margin,
       coalesce(sum(s.revenue_ht) filter (where s.month <= date_trunc('month',current_date) - interval '12 months' and s.month > date_trunc('month',current_date) - interval '12 months' - make_interval(months => $2)),0)::float revenue_prev,
       0::int stock
     from sales s join products p on p.id=s.product_id left join brands b on b.id=p.brand_id left join families f on f.id=p.family_id left join universes u on u.id=p.universe_id
     where s.pharmacy_id=$1 group by 1 order by revenue desc limit 60`,
    [pid, range]
  );
  const total = rows.reduce((t, r) => t + r.revenue, 0);
  const ops = (await operations(pid)).filter((o) => o.status !== "a_venir" && o.lines.length);
  const { elements } = await floorPlan(pid);
  const linByUni = new Map<number, number>();
  for (const e of elements) if (e.universe_id && ["gondole", "lineaire_mural", "tg"].includes(e.kind)) linByUni.set(e.universe_id, (linByUni.get(e.universe_id) ?? 0) + (Math.max(e.width_cm, e.height_cm) / 100) * (e.shelves || 1) * (e.kind === "gondole" ? 2 : 1));
  const uniIds = axe === "univers" ? await db.query<{ id: number; name: string }>("select id,name from universes where pharmacy_id=$1", [pid]) : [];
  const link = (k: string, v: string) => { const q = new URLSearchParams({ axe, periode }); q.set(k, v); return `/performances?${q}`; };

  return (
    <div>
      <PageTitle title="Performances" subtitle="Analyse des ventes et rentabilité des opérations : réel vs prévisionnel." />
      <div className="mb-3 flex flex-wrap gap-2 text-sm">
        {[["univers", "Par univers"], ["marque", "Par marque"], ["famille", "Par famille"], ["produit", "Par produit"]].map(([v, l]) => <Link key={v} href={link("axe", v)} className={clsx("chip !px-3 !py-1", axe === v ? "bg-pharma-600 text-white" : "bg-white ring-1 ring-gray-200")}>{l}</Link>)}
        <span className="mx-2 w-px bg-gray-300" />
        {[["3m", "3 mois"], ["6m", "6 mois"], ["12m", "12 mois"]].map(([v, l]) => <Link key={v} href={link("periode", v)} className={clsx("chip !px-3 !py-1", periode === v ? "bg-pharma-600 text-white" : "bg-white ring-1 ring-gray-200")}>{l}</Link>)}
      </div>
      <div className="grid gap-4 xl:grid-cols-2">
        <div className="card overflow-x-auto">
          <div className="card-title p-4 pb-2">Analyse des ventes ({range} derniers mois vs même période N-1)</div>
          <table className="table">
            <thead><tr><th>{axe}</th><th className="num">Qté</th><th className="num">CA HT</th><th className="num">Part</th><th className="num">Marge</th><th className="num">Tx marque</th><th className="num">Évol.</th>{axe === "univers" && <th className="num">CA / m lin.</th>}</tr></thead>
            <tbody>
              {rows.map((r) => {
                const e = r.revenue_prev ? r.revenue / r.revenue_prev - 1 : null;
                const uid = uniIds.find((u) => u.name === r.k)?.id;
                const lin = uid ? linByUni.get(uid) : undefined;
                return (
                  <tr key={r.k ?? "—"}>
                    <td className="font-medium">{r.k ?? "Non classé"}</td><td className="num">{num(r.qty)}</td><td className="num">{eur(r.revenue)}</td>
                    <td className="num">{pct(total ? r.revenue / total : 0)}</td><td className="num">{eur(r.margin)}</td><td className="num">{pct(r.revenue ? r.margin / r.revenue : 0)}</td>
                    <td className={clsx("num", e !== null && (e >= 0 ? "text-pharma-600" : "text-red-600"))}>{e === null ? "—" : `${e >= 0 ? "+" : ""}${pct(e)}`}</td>
                    {axe === "univers" && <td className="num">{lin ? eur(r.revenue / lin) : "—"}</td>}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <div className="card overflow-x-auto">
          <div className="card-title p-4 pb-2">Rentabilité des TG et opérations</div>
          <table className="table">
            <thead><tr><th>Opération</th><th className="num">Marge prév.</th><th className="num">Marge réelle</th><th className="num">Atteinte</th><th>Écoulement</th><th className="num">Nette (– budget)</th></tr></thead>
            <tbody>
              {ops.map((o) => {
                const a = o.metrics.margePrev ? o.metrics.margeReel / o.metrics.margePrev : 0;
                return (
                  <tr key={o.id}>
                    <td><div className="flex items-center gap-2"><KindBadge kind={o.kind} label={o.element_label ?? undefined} /><Link href={`/operations/${o.id}`} className="font-medium hover:underline">{o.title}</Link></div><div className="text-xs text-gray-500">{o.start_date.slice(0, 7)}</div></td>
                    <td className="num">{eur(o.metrics.margePrev)}</td><td className="num">{eur(o.metrics.margeReel)}</td>
                    <td className={clsx("num font-semibold", a >= 0.9 ? "text-pharma-600" : a >= 0.6 ? "text-amber-600" : "text-red-600")}>{pct(a, 0)}</td>
                    <td className="w-28"><Progress value={o.metrics.tauxEcoulement} /><div className="text-xs text-gray-500">{pct(o.metrics.tauxEcoulement, 0)}</div></td>
                    <td className={clsx("num", o.metrics.rentabiliteNette < 0 && "text-red-600")}>{eur(o.metrics.rentabiliteNette)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <Placeholder title="Merchandising et planogrammes" items={["Dimensions des linéaires et facings par référence", "Optimisation des implantations selon ventes, marges et rotations", "Recommandations de réorganisation"]} />
        <Placeholder title="Assistant intelligent" items={["Marques à implanter et produits adaptés aux TG", "Promotions pertinentes et opérations du mois suivant", "Opportunités de CA et de marge, à partir des données importées"]} />
      </div>
    </div>
  );
}
