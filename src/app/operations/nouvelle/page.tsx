import { pharmacyId } from "@/lib/session";
import { loadOpFormData } from "@/components/ops/loadFormData";
import OperationForm from "@/components/ops/OperationForm";
import { PageTitle } from "@/components/ui";

export default async function NewOperation({ searchParams }: { searchParams: Promise<{ element?: string; m?: string; kind?: string }> }) {
  const sp = await searchParams;
  const data = await loadOpFormData(await pharmacyId());
  const m = sp.m && /^\d{4}-\d{2}$/.test(sp.m) ? sp.m : new Date().toISOString().slice(0, 7);
  const [y, mo] = m.split("-").map(Number);
  const end = new Date(Date.UTC(y, mo, 0)).toISOString().slice(0, 10);
  const el = data.elements.find((e) => String(e.id) === sp.element);
  const obj = data.objectives.find((o) => o.year === y && o.month === mo);
  return (
    <div>
      <PageTitle title="Nouvelle opération" subtitle="Objectif + emplacement + dates : les trois liens obligatoires d'une opération." />
      <OperationForm
        data={data}
        initial={{
          id: null, kind: sp.kind ?? (el?.kind === "bac" ? "bac" : "tg"), title: "", theme: "", brand_id: null, objective_id: obj?.id ?? null,
          plan_element_id: el?.id ?? null, start_date: `${m}-01`, end_date: end, discount_pct: 15, budget: 0, target_revenue_ht: 0, strategy: "equilibree", notes: "", lines: [],
        }}
      />
    </div>
  );
}
