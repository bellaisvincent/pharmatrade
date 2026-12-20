import "server-only";
import { getDb } from "./db";
import { STRATEGIES, ht } from "./calc";

// Moteur de proposition du plan commercial (règles explicites, basées sur les ventes réelles).
// Référence : ventes du même mois (et du mois suivant) sur la dernière année disponible,
// ce qui capte la saisonnalité. Score selon la stratégie choisie.

export type ProposalItem = {
  kind: "tg" | "bac" | "destockage";
  title: string;
  brand_id: number | null;
  brand: string | null;
  universe: string | null;
  discount_pct: number;
  plan_element_id: number | null;
  element_label: string | null;
  reason: string;
  products: { id: number; name: string; qty: number }[];
  estRevenue: number;
  estMargin: number;
};

export async function buildProposal(pid: number, year: number, month: number, strategy: string, tgCount: number, bacCount: number) {
  const db = await getDb();
  const disc = STRATEGIES[strategy]?.discount ?? 15;
  const mm = String(month).padStart(2, "0");
  const start = `${year}-${mm}-01`;
  const end = new Date(Date.UTC(year, month, 0)).toISOString().slice(0, 10);

  // dernière année de ventes disponible pour ce mois
  const [ref] = await db.query<{ y: number | null }>(
    "select max(extract(year from month))::int y from sales where pharmacy_id=$1 and extract(month from month)=$2 and month < $3::date",
    [pid, month, start]
  );
  const refYear = ref?.y ?? year - 1;
  const nextM = (month % 12) + 1;
  const refNextYear = month === 12 ? refYear + 1 : refYear;

  const rows = await db.query<{
    product_id: number; name: string; brand_id: number | null; brand: string | null; universe: string | null;
    qty: number; revenue: number; margin: number; pa: number; pv: number; vat: number; stock: number;
  }>(
    `select p.id product_id, p.name, p.brand_id, b.name brand, u.name universe,
       sum(s.quantity)::int qty, sum(s.revenue_ht)::float revenue, sum(s.margin_ht)::float margin,
       p.purchase_price_ht::float pa, p.sale_price_ttc::float pv, p.vat_rate::float vat, p.stock
     from sales s join products p on p.id=s.product_id left join brands b on b.id=p.brand_id left join universes u on u.id=p.universe_id
     where s.pharmacy_id=$1 and (s.month = make_date($2,$3,1) or s.month = make_date($4,$5,1))
       and p.name not ilike '%coffret%'
     group by p.id, b.name, u.name`,
    [pid, refYear, month, refNextYear, nextM]
  );

  // marques déjà engagées ce mois-ci et emplacements occupés
  const busy = await db.query<{ brand_id: number | null; plan_element_id: number | null }>(
    "select brand_id, plan_element_id from operations where pharmacy_id=$1 and start_date <= $3::date and end_date >= $2::date",
    [pid, start, end]
  );
  const busyBrands = new Set(busy.map((b) => b.brand_id));
  const busyEls = new Set(busy.map((b) => b.plan_element_id));
  const els = await db.query<{ id: number; kind: string; label: string }>(
    "select id, kind, label from plan_elements where pharmacy_id=$1 and kind in ('tg','bac') order by label",
    [pid]
  );
  const freeTg = els.filter((e) => e.kind === "tg" && !busyEls.has(e.id));
  const freeBac = els.filter((e) => e.kind === "bac" && !busyEls.has(e.id));

  // agrégat marque x univers
  type G = { brand_id: number; brand: string; universe: string; qty: number; revenue: number; margin: number; items: typeof rows };
  const groups = new Map<string, G>();
  for (const r of rows) {
    if (!r.brand_id || busyBrands.has(r.brand_id)) continue;
    const k = `${r.brand_id}|${r.universe}`;
    const g = groups.get(k) ?? { brand_id: r.brand_id, brand: r.brand!, universe: r.universe ?? "Divers", qty: 0, revenue: 0, margin: 0, items: [] };
    g.qty += r.qty; g.revenue += r.revenue; g.margin += r.margin; g.items.push(r);
    groups.set(k, g);
  }
  const list = [...groups.values()].filter((g) => g.items.length >= 2 || g.revenue > 300);
  const max = (f: (g: G) => number) => Math.max(1, ...list.map(f));
  const mQ = max((g) => g.qty), mR = max((g) => g.revenue), mM = max((g) => g.margin), mT = max((g) => (g.revenue ? g.margin / g.revenue : 0));
  const score = (g: G) => {
    const q = g.qty / mQ, r = g.revenue / mR, m = g.margin / mM, t = (g.revenue ? g.margin / g.revenue : 0) / mT;
    if (strategy === "rentabilite") return 0.5 * m + 0.4 * t + 0.1 * r;
    if (strategy === "volume") return 0.55 * q + 0.35 * r + 0.1 * m;
    return 0.45 * m + 0.35 * r + 0.2 * q;
  };
  list.sort((a, b) => score(b) - score(a));

  const items: ProposalItem[] = [];
  const usedUniverses = new Set<string>();
  for (const g of list) {
    if (items.length >= tgCount) break;
    if (usedUniverses.has(g.universe)) continue; // diversité des univers sur les TG
    usedUniverses.add(g.universe);
    const prods = [...g.items].sort((a, b) => (strategy === "volume" ? b.qty - a.qty : b.margin - a.margin)).slice(0, 5);
    const el = freeTg.shift();
    const est = estimate(prods, disc);
    items.push({
      kind: "tg", title: `${g.universe} – ${g.brand}`, brand_id: g.brand_id, brand: g.brand, universe: g.universe, discount_pct: disc,
      plan_element_id: el?.id ?? null, element_label: el?.label ?? null,
      reason: `Réf. ${String(month).padStart(2, "0")}/${refYear} : ${Math.round(g.revenue)} € HT de CA, ${Math.round(g.margin)} € de marge (${Math.round((g.margin / Math.max(1, g.revenue)) * 100)} % de taux de marque), ${g.qty} unités.`,
      products: est.products, estRevenue: est.revenue, estMargin: est.margin,
    });
  }

  // Bacs : 1) déstockage des surstocks à faible rotation, 2) petits prix à forte rotation
  const all = await db.query<{ id: number; name: string; brand: string | null; stock: number; q12: number; pa: number; pv: number; vat: number }>(
    `select p.id,p.name,b.name brand,p.stock,coalesce((select sum(quantity) from sales s where s.product_id=p.id and s.month > make_date($2,$3,1) - interval '12 months'),0)::int q12,
       p.purchase_price_ht::float pa,p.sale_price_ttc::float pv,p.vat_rate::float vat
     from products p left join brands b on b.id=p.brand_id where p.pharmacy_id=$1`,
    [pid, year, month]
  );
  const overstock = all
    .map((p) => ({ ...p, cover: p.q12 > 0 ? p.stock / (p.q12 / 12) : p.stock > 0 ? 99 : 0 }))
    .filter((p) => p.cover > 4 && p.stock > 3)
    .sort((a, b) => b.stock * b.pa - a.stock * a.pa)
    .slice(0, 6);
  const small = all.filter((p) => p.pv <= 8 && p.q12 > 0).sort((a, b) => b.q12 - a.q12).slice(0, 6);
  const bacPlans: [ProposalItem["kind"], string, typeof all, number, string][] = [
    ["destockage", "Déstockage – surstocks", overstock, 30, "Produits couvrant plus de 4 mois de ventes : libérer de la trésorerie."],
    ["bac", "Petits prix – achats d'impulsion", small, 0, "Produits à moins de 8 € TTC à forte rotation : panier moyen et trafic."],
  ];
  for (const [kind, title, prods, d, reason] of bacPlans.slice(0, bacCount)) {
    if (!prods.length) continue;
    const el = freeBac.shift();
    const est = estimate(prods.map((p) => ({ product_id: p.id, name: p.name, qty: Math.max(3, Math.round(kind === "destockage" ? p.stock : p.q12 / 12)), pa: p.pa, pv: p.pv, vat: p.vat })), d, true);
    items.push({ kind, title, brand_id: null, brand: null, universe: null, discount_pct: d, plan_element_id: el?.id ?? null, element_label: el?.label ?? null, reason, products: est.products, estRevenue: est.revenue, estMargin: est.margin });
  }
  return { refYear, discount: disc, items, freeTg: freeTg.length, start, end };
}

function estimate(prods: { product_id: number; name: string; qty: number; pa: number; pv: number; vat: number }[], disc: number, absoluteQty = false) {
  // quantité prévue = ventes de référence sur 2 mois / 2, majorée de l'effet TG (+40 %)
  let revenue = 0, margin = 0;
  const products = prods.map((p) => {
    const qty = absoluteQty ? p.qty : Math.max(6, Math.round((p.qty / 2) * 1.4));
    const pvht = ht(p.pv * (1 - disc / 100), p.vat);
    revenue += qty * pvht;
    margin += qty * (pvht - p.pa);
    return { id: p.product_id, name: p.name, qty };
  });
  return { products, revenue, margin };
}
