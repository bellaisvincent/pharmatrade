import "server-only";
import { getDb } from "./db";
import { operationMetrics, opStatus, todayIso, type OpLine } from "./calc";

const ym = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-01`;

export type Universe = { id: number; name: string; color: string };
export async function universes(pid: number) {
  const db = await getDb();
  return db.query<Universe>("select id,name,color from universes where pharmacy_id=$1 order by name", [pid]);
}
export async function families(pid: number) {
  const db = await getDb();
  return db.query<{ id: number; name: string; universe_id: number | null }>("select id,name,universe_id from families where pharmacy_id=$1 order by name", [pid]);
}
export async function brandsLite(pid: number) {
  const db = await getDb();
  return db.query<{ id: number; name: string }>("select id,name from brands where pharmacy_id=$1 order by name", [pid]);
}

// ---------- Produits ----------
export type ProductRow = {
  id: number; ean: string | null; reference: string | null; name: string;
  brand_id: number | null; brand: string | null; family_id: number | null; family: string | null;
  universe_id: number | null; universe: string | null; universe_color: string | null;
  purchase_price_ht: number; sale_price_ttc: number; vat_rate: number; stock: number;
  qty_12m: number; revenue_12m: number; margin_12m: number;
  rayon: string | null; class_auto: boolean; class_conf: number | null; class_why: string | null;
};
export async function products(pid: number) {
  const db = await getDb();
  return db.query<ProductRow>(
    `with s as (
       select product_id, sum(quantity)::int q, sum(revenue_ht)::float r, sum(margin_ht)::float m
       from sales where pharmacy_id=$1 and month > (date_trunc('month', current_date) - interval '12 months')
       group by product_id)
     select p.id,p.ean,p.reference,p.name,p.brand_id,b.name brand,p.family_id,f.name family,p.universe_id,u.name universe,u.color universe_color,
       p.purchase_price_ht::float purchase_price_ht,p.sale_price_ttc::float sale_price_ttc,p.vat_rate::float vat_rate,p.stock,
       p.rayon,p.class_auto,p.class_conf,p.class_why,
       coalesce(s.q,0) qty_12m, coalesce(s.r,0) revenue_12m, coalesce(s.m,0) margin_12m
     from products p left join brands b on b.id=p.brand_id left join families f on f.id=p.family_id
     left join universes u on u.id=p.universe_id left join s on s.product_id=p.id
     where p.pharmacy_id=$1 order by coalesce(s.r,0) desc, p.name`,
    [pid]
  );
}

export async function brandsStats(pid: number) {
  const db = await getDb();
  return db.query<{
    id: number; name: string; laboratory: string | null; priority: boolean; products: number;
    qty: number; revenue: number; margin: number; revenue_prev: number; stock_value: number; ops: number;
  }>(
    `select b.id,b.name,b.laboratory,b.priority,
       (select count(*)::int from products p where p.brand_id=b.id) products,
       coalesce((select sum(s.quantity)::int from sales s join products p on p.id=s.product_id where p.brand_id=b.id and s.month > date_trunc('month',current_date)-interval '12 months'),0) qty,
       coalesce((select sum(s.revenue_ht)::float from sales s join products p on p.id=s.product_id where p.brand_id=b.id and s.month > date_trunc('month',current_date)-interval '12 months'),0) revenue,
       coalesce((select sum(s.margin_ht)::float from sales s join products p on p.id=s.product_id where p.brand_id=b.id and s.month > date_trunc('month',current_date)-interval '12 months'),0) margin,
       coalesce((select sum(s.revenue_ht)::float from sales s join products p on p.id=s.product_id where p.brand_id=b.id and s.month <= date_trunc('month',current_date)-interval '12 months' and s.month > date_trunc('month',current_date)-interval '24 months'),0) revenue_prev,
       coalesce((select sum(p.stock*p.purchase_price_ht)::float from products p where p.brand_id=b.id),0) stock_value,
       (select count(*)::int from operations o where o.brand_id=b.id) ops
     from brands b where b.pharmacy_id=$1 order by revenue desc`,
    [pid]
  );
}

// ---------- Opérations ----------
export type OperationRow = {
  id: number; kind: string; title: string; theme: string | null; brand_id: number | null; brand: string | null;
  objective_id: number | null; objective: string | null; plan_element_id: number | null; element_label: string | null;
  start_date: string; end_date: string; discount_pct: number; budget: number; target_revenue_ht: number;
  strategy: string | null; notes: string | null; brands_list: string | null;
};
const OP_SELECT = `select o.id,o.kind,o.title,o.theme,o.brand_id,b.name brand,o.objective_id,ob.label objective,o.plan_element_id,e.label element_label,
  to_char(o.start_date,'YYYY-MM-DD') start_date,to_char(o.end_date,'YYYY-MM-DD') end_date,o.discount_pct::float discount_pct,o.budget::float budget,
  o.target_revenue_ht::float target_revenue_ht,o.strategy,o.notes,
  (select string_agg(distinct b2.name, ', ') from operation_products op join products p on p.id=op.product_id join brands b2 on b2.id=p.brand_id where op.operation_id=o.id) brands_list
  from operations o left join brands b on b.id=o.brand_id left join objectives ob on ob.id=o.objective_id left join plan_elements e on e.id=o.plan_element_id`;

async function opLines(ids: number[]) {
  if (!ids.length) return new Map<number, (OpLine & { product_id: number; name: string; ean: string | null; brand: string | null })[]>();
  const db = await getDb();
  const rows = await db.query<OpLine & { operation_id: number; product_id: number; name: string; ean: string | null; brand: string | null }>(
    `select op.operation_id, op.product_id, p.name, p.ean, b.name brand, p.sale_price_ttc::float sale_price_ttc, p.vat_rate::float vat_rate,
       p.purchase_price_ht::float purchase_price_ht, op.promo_price_ttc::float promo_price_ttc, op.purchase_price_ht::float op_purchase_price_ht,
       op.qty_ordered, op.qty_sold
     from operation_products op join products p on p.id=op.product_id left join brands b on b.id=p.brand_id
     where op.operation_id = any($1::int[]) order by p.name`,
    [ids]
  );
  const m = new Map<number, typeof rows>();
  for (const r of rows) m.set(r.operation_id, [...(m.get(r.operation_id) ?? []), r]);
  return m;
}

export async function operations(pid: number, opts: { from?: string; to?: string } = {}) {
  const db = await getDb();
  const rows = await db.query<OperationRow>(
    `${OP_SELECT} where o.pharmacy_id=$1 and ($2::date is null or o.end_date >= $2::date) and ($3::date is null or o.start_date <= $3::date) order by o.start_date, o.kind, o.title`,
    [pid, opts.from ?? null, opts.to ?? null]
  );
  const lines = await opLines(rows.map((r) => r.id));
  const today = todayIso();
  return rows.map((r) => ({
    ...r,
    status: opStatus(r.start_date, r.end_date, today),
    lines: lines.get(r.id) ?? [],
    metrics: operationMetrics(lines.get(r.id) ?? [], r.discount_pct, r.budget),
  }));
}
export type OperationFull = Awaited<ReturnType<typeof operations>>[number];

export async function operation(pid: number, id: number) {
  const db = await getDb();
  const [r] = await db.query<OperationRow>(`${OP_SELECT} where o.pharmacy_id=$1 and o.id=$2`, [pid, id]);
  if (!r) return null;
  const lines = (await opLines([id])).get(id) ?? [];
  return { ...r, status: opStatus(r.start_date, r.end_date), lines, metrics: operationMetrics(lines, r.discount_pct, r.budget) };
}

// ---------- Plan 2D ----------
export type PlanElement = {
  id: number; kind: string; label: string; x_cm: number; y_cm: number; width_cm: number; height_cm: number;
  rotation: number; universe_id: number | null; color: string | null; shelves: number; points: number[] | null;
};
export async function floorPlan(pid: number) {
  const db = await getDb();
  const [plan] = await db.query<{ width_cm: number; height_cm: number; background_data_url: string | null; background_opacity: number; outline: number[] | null; bg_lines: number[][] | null }>(
    "select width_cm,height_cm,background_data_url,background_opacity::float background_opacity,outline,bg_lines from floor_plans where pharmacy_id=$1",
    [pid]
  );
  const elements = await db.query<PlanElement>(
    `select id,kind,label,x_cm::float x_cm,y_cm::float y_cm,width_cm::float width_cm,height_cm::float height_cm,rotation::float rotation,universe_id,color,shelves,points
     from plan_elements where pharmacy_id=$1 order by id`,
    [pid]
  );
  for (const e of elements) if (typeof e.points === "string") e.points = JSON.parse(e.points);
  if (plan && typeof plan.outline === "string") plan.outline = JSON.parse(plan.outline);
  if (plan && typeof plan.bg_lines === "string") plan.bg_lines = JSON.parse(plan.bg_lines);
  return { plan: plan ?? { width_cm: 1400, height_cm: 900, background_data_url: null, background_opacity: 0.5, outline: null, bg_lines: null }, elements };
}

// ---------- Objectifs et plan commercial ----------
export type Objective = { id: number; year: number; month: number; label: string; target_revenue_ht: number; target_margin_ht: number; promo_budget: number; universe_id: number | null };
export async function objectives(pid: number, year: number) {
  const db = await getDb();
  return db.query<Objective>(
    "select id,year,month,label,target_revenue_ht::float target_revenue_ht,target_margin_ht::float target_margin_ht,promo_budget::float promo_budget,universe_id from objectives where pharmacy_id=$1 and year=$2 order by month,id",
    [pid, year]
  );
}
export async function allObjectives(pid: number) {
  const db = await getDb();
  return db.query<{ id: number; year: number; month: number; label: string }>("select id,year,month,label from objectives where pharmacy_id=$1 order by year,month", [pid]);
}
export async function commercialPlan(pid: number, year: number) {
  const db = await getDb();
  const [p] = await db.query<{ strategy: string; tg_per_month: number; bacs_per_month: number }>(
    "select strategy,tg_per_month,bacs_per_month from commercial_plans where pharmacy_id=$1 and year=$2",
    [pid, year]
  );
  return p ?? { strategy: "equilibree", tg_per_month: 4, bacs_per_month: 2 };
}

export async function monthlySales(pid: number, from: string, to: string) {
  const db = await getDb();
  return db.query<{ month: string; revenue: number; margin: number; qty: number }>(
    `select to_char(month,'YYYY-MM') as month, sum(revenue_ht)::float revenue, sum(margin_ht)::float margin, sum(quantity)::int qty
     from sales where pharmacy_id=$1 and month between $2::date and $3::date group by month order by month`,
    [pid, from, to]
  );
}

// ---------- Tableau de bord ----------
export async function dashboard(pid: number) {
  const db = await getDb();
  const now = new Date();
  const y = now.getFullYear();
  const curMonth = ym(now);
  const series = await monthlySales(pid, `${y - 1}-01-01`, `${y}-12-01`);
  const byMonth = new Map(series.map((s) => [s.month, s]));
  const objs = await objectives(pid, y);
  const cur = byMonth.get(curMonth.slice(0, 7));
  const curObj = objs.filter((o) => o.month === now.getMonth() + 1);
  const ytd = series.filter((s) => s.month.startsWith(String(y)));
  const ytdPrev = series.filter((s) => s.month.startsWith(String(y - 1)) && s.month.slice(5) <= curMonth.slice(5, 7));
  const sum = (a: { revenue: number; margin: number }[], k: "revenue" | "margin") => a.reduce((t, s) => t + s[k], 0);

  const chart = Array.from({ length: 12 }, (_, i) => {
    const m = String(i + 1).padStart(2, "0");
    const a = byMonth.get(`${y}-${m}`);
    const b = byMonth.get(`${y - 1}-${m}`);
    const o = objs.filter((x) => x.month === i + 1).reduce((t, x) => t + x.target_revenue_ht, 0);
    return { mois: i, ca: a?.revenue ?? null, caPrec: b?.revenue ?? 0, marge: a?.margin ?? null, objectif: o };
  });

  const topBrands = (await brandsStats(pid)).slice(0, 8);
  const univ = await db.query<{ name: string; color: string; revenue: number; margin: number }>(
    `select u.name,u.color,coalesce(sum(s.revenue_ht),0)::float revenue,coalesce(sum(s.margin_ht),0)::float margin
     from universes u left join products p on p.universe_id=u.id left join sales s on s.product_id=p.id and s.month > date_trunc('month',current_date)-interval '12 months'
     where u.pharmacy_id=$1 group by u.id order by revenue desc`,
    [pid]
  );
  const ops = await operations(pid, { from: todayIso() });
  const [counts] = await db.query<{ tg: number; bac: number }>(
    "select count(*) filter (where kind='tg')::int tg, count(*) filter (where kind='bac')::int bac from plan_elements where pharmacy_id=$1",
    [pid]
  );
  const yearOps = await operations(pid, { from: `${y}-01-01`, to: `${y}-12-31` });
  const budgetPlanned = objs.reduce((t, o) => t + o.promo_budget, 0);
  const budgetEngaged = yearOps.reduce((t, o) => t + o.budget, 0);
  const [stock] = await db.query<{ value: number; refs: number }>(
    "select coalesce(sum(stock*purchase_price_ht),0)::float value, count(*)::int refs from products where pharmacy_id=$1",
    [pid]
  );
  const finished = yearOps.filter((o) => o.status === "terminee" && o.lines.length);
  return {
    year: y,
    month: now.getMonth(),
    current: { revenue: cur?.revenue ?? 0, margin: cur?.margin ?? 0, target: curObj.reduce((t, o) => t + o.target_revenue_ht, 0), targetMargin: curObj.reduce((t, o) => t + o.target_margin_ht, 0) },
    ytd: { revenue: sum(ytd, "revenue"), margin: sum(ytd, "margin"), revenuePrev: sum(ytdPrev, "revenue"), marginPrev: sum(ytdPrev, "margin") },
    chart, topBrands, universes: univ,
    running: ops.filter((o) => o.status === "en_cours"),
    upcoming: ops.filter((o) => o.status === "a_venir").slice(0, 8),
    counts, budgetPlanned, budgetEngaged, stock,
    opsPerf: {
      count: finished.length,
      margin: finished.reduce((t, o) => t + o.metrics.margeReel, 0),
      budget: finished.reduce((t, o) => t + o.budget, 0),
      sellThrough: finished.length ? finished.reduce((t, o) => t + o.metrics.tauxEcoulement, 0) / finished.length : 0,
    },
  };
}
