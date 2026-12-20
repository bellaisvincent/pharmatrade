import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { pharmacyId } from "@/lib/session";
import { commercialPlan, objectives, operations, monthlySales } from "@/lib/queries";
import { saveCommercialPlan, saveObjective } from "@/lib/actions";
import { MONTHS, STRATEGIES, eur, pct } from "@/lib/calc";
import { PageTitle, Progress } from "@/components/ui";
import ProposalPanel from "@/components/ops/ProposalPanel";

export default async function PlanCommercial({ searchParams }: { searchParams: Promise<{ y?: string; m?: string }> }) {
  const sp = await searchParams;
  const now = new Date();
  const defYear = now.getMonth() === 11 && now.getDate() > 10 ? now.getFullYear() + 1 : now.getFullYear();
  const year = Number(sp.y) || defYear;
  const pid = await pharmacyId();
  const [plan, objs, ops, sales, salesPrev] = await Promise.all([
    commercialPlan(pid, year), objectives(pid, year), operations(pid, { from: `${year}-01-01`, to: `${year}-12-31` }),
    monthlySales(pid, `${year}-01-01`, `${year}-12-01`), monthlySales(pid, `${year - 1}-01-01`, `${year - 1}-12-01`),
  ]);
  const nextMonth = year === now.getFullYear() ? Math.min(12, now.getMonth() + 2) : 1;
  const month = Number(sp.m) || nextMonth;
  const totals = {
    target: objs.reduce((t, o) => t + o.target_revenue_ht, 0), margin: objs.reduce((t, o) => t + o.target_margin_ht, 0),
    budget: objs.reduce((t, o) => t + o.promo_budget, 0), engaged: ops.reduce((t, o) => t + o.budget, 0),
  };
  return (
    <div>
      <PageTitle title={`Plan commercial ${year}`} subtitle="Objectifs, stratégie, budget et programmation des TG et bacs mois par mois.">
        <Link className="btn-ghost" href={`/plan-commercial?y=${year - 1}`}><ChevronLeft className="h-4 w-4" />{year - 1}</Link>
        <Link className="btn-ghost" href={`/plan-commercial?y=${year + 1}`}>{year + 1}<ChevronRight className="h-4 w-4" /></Link>
      </PageTitle>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_420px]">
        <div className="space-y-4">
          <form action={saveCommercialPlan} className="card p-4">
            <input type="hidden" name="year" value={year} />
            <div className="card-title mb-3">Stratégie annuelle</div>
            <div className="grid gap-2 md:grid-cols-3">
              {Object.entries(STRATEGIES).map(([k, s]) => (
                <label key={k} className="cursor-pointer rounded-lg border border-gray-200 p-3 has-[:checked]:border-pharma-600 has-[:checked]:bg-pharma-50">
                  <div className="flex items-center gap-2 font-semibold"><input type="radio" name="strategy" value={k} defaultChecked={plan.strategy === k} className="accent-pharma-600" />{s.label}</div>
                  <p className="mt-1 text-xs text-gray-600">{s.desc} Remise type : {s.discount} %.</p>
                </label>
              ))}
            </div>
            <div className="mt-3 flex flex-wrap items-end gap-3">
              <div><span className="label">TG par mois (4 à 6)</span><input className="input !w-24" type="number" min={1} max={6} name="tg_per_month" defaultValue={plan.tg_per_month} /></div>
              <div><span className="label">Bacs par mois</span><input className="input !w-24" type="number" min={0} max={4} name="bacs_per_month" defaultValue={plan.bacs_per_month} /></div>
              <button className="btn-primary">Enregistrer la stratégie</button>
              <div className="ml-auto grid grid-cols-3 gap-4 text-right text-sm">
                <div><div className="text-xs text-gray-500">Objectif CA HT</div><div className="font-bold">{eur(totals.target)}</div></div>
                <div><div className="text-xs text-gray-500">Objectif marge HT</div><div className="font-bold">{eur(totals.margin)}</div></div>
                <div><div className="text-xs text-gray-500">Budget promo engagé</div><div className="font-bold">{eur(totals.engaged)} / {eur(totals.budget)}</div></div>
              </div>
            </div>
          </form>

          <div className="card overflow-x-auto">
            <table className="table">
              <thead><tr><th>Mois</th><th>Objectif</th><th className="num">CA cible HT</th><th className="num">Marge cible</th><th className="num">Budget</th><th /><th className="num">Réalisé / N-1</th><th>TG</th><th>Bacs</th><th className="num">Budget engagé</th><th /></tr></thead>
              <tbody>
                {MONTHS.map((label, i) => {
                  const o = objs.find((x) => x.month === i + 1);
                  const mOps = ops.filter((x) => Number(x.start_date.slice(5, 7)) <= i + 1 && Number(x.end_date.slice(5, 7)) >= i + 1);
                  const tg = mOps.filter((x) => x.kind === "tg").length;
                  const bacs = mOps.filter((x) => x.kind === "bac" || x.kind === "destockage").length;
                  const engaged = mOps.reduce((t, x) => t + x.budget, 0);
                  const real = sales.find((s) => s.month === `${year}-${String(i + 1).padStart(2, "0")}`);
                  const prev = salesPrev.find((s) => s.month === `${year - 1}-${String(i + 1).padStart(2, "0")}`);
                  const formId = `obj-${i}`;
                  return (
                    <tr key={label} className={month === i + 1 ? "bg-pharma-50/60" : ""}>
                      <td className="font-semibold">{label}</td>
                      <td>
                        <form id={formId} action={saveObjective}>
                          {o && <input type="hidden" name="id" value={o.id} />}
                          <input type="hidden" name="year" value={year} /><input type="hidden" name="month" value={i + 1} />
                        </form>
                        <input form={formId} className="input !py-1 text-xs" name="label" defaultValue={o?.label ?? ""} placeholder="Objectif du mois" />
                      </td>
                      <td><input form={formId} className="input !w-24 !py-1 text-right text-xs" name="target_revenue_ht" defaultValue={o?.target_revenue_ht ?? 0} /></td>
                      <td><input form={formId} className="input !w-24 !py-1 text-right text-xs" name="target_margin_ht" defaultValue={o?.target_margin_ht ?? 0} /></td>
                      <td><input form={formId} className="input !w-20 !py-1 text-right text-xs" name="promo_budget" defaultValue={o?.promo_budget ?? 0} /></td>
                      <td><button form={formId} className="btn-ghost !px-2 !py-1 text-xs">OK</button></td>
                      <td className="num text-xs">
                        {real ? <><b>{eur(real.revenue)}</b><div className="text-gray-500">{o?.target_revenue_ht ? pct(real.revenue / o.target_revenue_ht, 0) + " de l'objectif" : ""}</div></> : prev ? <span className="text-gray-500">N-1 : {eur(prev.revenue)}</span> : "—"}
                      </td>
                      <td><span className={`chip whitespace-nowrap ${tg >= plan.tg_per_month ? "bg-pharma-100 text-pharma-700" : tg > 0 ? "bg-amber-100 text-amber-700" : "bg-gray-100 text-gray-500"}`}>{tg} / {plan.tg_per_month}</span></td>
                      <td><span className={`chip whitespace-nowrap ${bacs >= plan.bacs_per_month ? "bg-pharma-100 text-pharma-700" : "bg-gray-100 text-gray-500"}`}>{bacs} / {plan.bacs_per_month}</span></td>
                      <td className="w-32 text-xs">{eur(engaged)}<Progress value={o?.promo_budget ? engaged / o.promo_budget : 0} tone={o?.promo_budget && engaged > o.promo_budget ? "amber" : "purple"} /></td>
                      <td><Link className="text-xs text-pharma-700 underline" href={`/plan-commercial?y=${year}&m=${i + 1}`}>Programmer</Link></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        <ProposalPanel key={`${year}-${month}-${plan.strategy}`} year={year} month={month} strategy={plan.strategy} tg={plan.tg_per_month} bacs={plan.bacs_per_month}
          existing={ops.filter((x) => Number(x.start_date.slice(5, 7)) <= month && Number(x.end_date.slice(5, 7)) >= month).map((x) => ({ id: x.id, kind: x.kind, title: x.title, element: x.element_label }))} />
      </div>
    </div>
  );
}
