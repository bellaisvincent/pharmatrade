import { notFound } from "next/navigation";
import { pharmacyId } from "@/lib/session";
import { operation } from "@/lib/queries";
import { loadOpFormData } from "@/components/ops/loadFormData";
import OperationForm from "@/components/ops/OperationForm";
import { PageTitle, KindBadge, StatusBadge } from "@/components/ui";
import { eur, pct } from "@/lib/calc";

export default async function OperationPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ ok?: string }> }) {
  const { id } = await params;
  const sp = await searchParams;
  const pid = await pharmacyId();
  const op = await operation(pid, Number(id));
  if (!op) notFound();
  const data = await loadOpFormData(pid);
  const m = op.metrics;
  return (
    <div>
      <PageTitle title={`Fiche opération · ${op.title}`} subtitle={`${op.element_label ?? "Sans emplacement"} · ${op.objective ?? "Sans objectif"}`}>
        <KindBadge kind={op.kind} /><StatusBadge status={op.status} />
        {sp.ok && <span className="chip bg-pharma-100 text-pharma-700">Enregistré</span>}
      </PageTitle>
      <div className="mb-4 grid gap-3 sm:grid-cols-3 lg:grid-cols-6">
        {[
          ["CA prévisionnel", eur(m.caPrev)], ["Marge prévisionnelle", eur(m.margePrev)], ["Taux de marque prév.", pct(m.tauxMarquePrev)],
          ["CA réalisé", eur(m.caReel)], ["Marge réalisée", eur(m.margeReel)], ["Rentabilité nette (– budget)", eur(m.rentabiliteNette)],
        ].map(([k, v]) => (
          <div key={k} className="card p-3"><div className="text-xs text-gray-500">{k}</div><div className="text-lg font-bold tabular-nums">{v}</div></div>
        ))}
      </div>
      <OperationForm
        data={data}
        initial={{
          id: op.id, kind: op.kind, title: op.title, theme: op.theme ?? "", brand_id: op.brand_id, objective_id: op.objective_id, plan_element_id: op.plan_element_id,
          start_date: op.start_date, end_date: op.end_date, discount_pct: op.discount_pct, budget: op.budget, target_revenue_ht: op.target_revenue_ht,
          strategy: op.strategy ?? "equilibree", notes: op.notes ?? "",
          lines: op.lines.map((l) => ({ product_id: l.product_id, promo_price_ttc: l.promo_price_ttc, purchase_price_ht: l.op_purchase_price_ht, qty_ordered: l.qty_ordered, qty_sold: l.qty_sold })),
        }}
      />
    </div>
  );
}
