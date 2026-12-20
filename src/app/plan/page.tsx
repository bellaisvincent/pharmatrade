import { pharmacyId, currentPharmacy } from "@/lib/session";
import { floorPlan, universes, operations, objectives } from "@/lib/queries";
import { getDb } from "@/lib/db";
import PlanWorkspace from "@/components/plan/PlanWorkspace";

export default async function PlanPage({ searchParams }: { searchParams: Promise<{ m?: string }> }) {
  const sp = await searchParams;
  const now = new Date();
  const m = sp.m && /^\d{4}-\d{2}$/.test(sp.m) ? sp.m : `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
  const [y, mo] = m.split("-").map(Number);
  const pid = await pharmacyId();
  const { current } = await currentPharmacy();
  const from = `${m}-01`;
  const to = new Date(Date.UTC(y, mo, 0)).toISOString().slice(0, 10);
  const [{ plan, elements }, unis, ops, objs, yearOps] = await Promise.all([
    floorPlan(pid),
    universes(pid),
    operations(pid, { from, to }),
    objectives(pid, y),
    operations(pid, { from: `${y}-01-01`, to: `${y}-12-31` }),
  ]);
  const db = await getDb();
  const uniSales = await db.query<{ universe_id: number; revenue: number; margin: number }>(
    `select p.universe_id, sum(s.revenue_ht)::float revenue, sum(s.margin_ht)::float margin from sales s join products p on p.id=s.product_id
     where s.pharmacy_id=$1 and s.month > date_trunc('month', current_date) - interval '12 months' and p.universe_id is not null group by p.universe_id`,
    [pid]
  );
  const perMonth = Array.from({ length: 12 }, (_, i) => yearOps.filter((o) => Number(o.start_date.slice(5, 7)) <= i + 1 && Number(o.end_date.slice(5, 7)) >= i + 1 && o.start_date.slice(0, 4) <= String(y) && o.kind === "tg").length);
  const monthObj = objs.filter((o) => o.month === mo);

  return (
    <PlanWorkspace
      month={m}
      salesArea={current.sales_area_m2}
      plan={plan}
      elements={elements}
      universes={unis}
      ops={[...ops].sort((a, b) => (a.element_label ?? "zz").localeCompare(b.element_label ?? "zz", "fr", { numeric: true })).map((o) => ({
        id: o.id, kind: o.kind, title: o.title, brands: o.brands_list ?? o.brand ?? "", discount_pct: o.discount_pct, plan_element_id: o.plan_element_id,
        status: o.status, caPrev: o.metrics.caPrev, margePrev: o.metrics.margePrev, budget: o.budget, start: o.start_date, end: o.end_date,
      }))}
      objective={{ revenue: monthObj.reduce((t, o) => t + o.target_revenue_ht, 0), budget: monthObj.reduce((t, o) => t + o.promo_budget, 0), label: monthObj[0]?.label ?? null }}
      uniSales={uniSales}
      tgPerMonth={perMonth}
    />
  );
}
