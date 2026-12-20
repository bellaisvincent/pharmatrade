import type { NextRequest } from "next/server";
import { getDb } from "@/lib/db";
import { pharmacyId } from "@/lib/session";

// Fiche produit pour le mode rayon : recherche par code (EAN, CIP, référence, DataMatrix GS1) ou par nom
export async function GET(req: NextRequest) {
  const raw = (req.nextUrl.searchParams.get("q") || "").trim();
  if (!raw) return Response.json({ items: [] });
  const pid = await pharmacyId();
  const db = await getDb();
  // DataMatrix des boîtes : (01) + GTIN-14 → le CIP13 est le GTIN sans le 0 de tête
  const gs1 = raw.replace(/[^\d]/g, "").match(/^01(\d{14})/);
  const digits = gs1 ? gs1[1].replace(/^0/, "") : raw.replace(/\s/g, "");
  const codes = [...new Set([digits, digits.replace(/^0+/, ""), digits.length === 12 ? "0" + digits : digits])];
  type P = { id: number; ean: string | null; reference: string | null; name: string; brand: string | null; family: string | null; universe: string | null; rayon: string | null; pa: number; pv: number; vat: number; stock: number };
  const SEL = `select p.id,p.ean,p.reference,p.name,b.name brand,f.name family,u.name universe,p.rayon,p.purchase_price_ht::float pa,p.sale_price_ttc::float pv,p.vat_rate::float vat,p.stock
    from products p left join brands b on b.id=p.brand_id left join families f on f.id=p.family_id left join universes u on u.id=p.universe_id where p.pharmacy_id=$1`;
  let items = /^\d{6,14}$/.test(digits) ? await db.query<P>(`${SEL} and (p.ean = any($2::text[]) or p.reference = any($2::text[])) limit 5`, [pid, codes]) : [];
  if (!items.length) {
    const words = raw.toLowerCase().split(/\s+/).filter((w) => w.length > 1).slice(0, 5);
    if (!words.length) return Response.json({ items: [] });
    items = await db.query<P>(`${SEL} and ${words.map((_, i) => `lower(p.name || ' ' || coalesce(b.name,'')) like $${i + 2}`).join(" and ")} order by p.name limit 15`, [pid, ...words.map((w) => `%${w}%`)]);
  }
  if (items.length !== 1) return Response.json({ items });
  const p = items[0];
  const sales = await db.query<{ y: number; m: number; q: number; ca: number; mg: number }>(
    `select extract(year from month)::int y, extract(month from month)::int m, quantity q, revenue_ht::float ca, margin_ht::float mg
     from sales where product_id=$1 and month > (date_trunc('month', current_date) - interval '12 months') order by month`,
    [p.id]
  );
  const now = new Date();
  const months = Array.from({ length: 12 }, (_, i) => {
    const d = new Date(now.getFullYear(), now.getMonth() - 11 + i, 1);
    const r = sales.find((x) => x.y === d.getFullYear() && x.m === d.getMonth() + 1);
    return { y: d.getFullYear(), m: d.getMonth(), q: r?.q ?? 0, ca: r?.ca ?? 0, mg: r?.mg ?? 0 };
  });
  // opérations du plan promo qui contiennent cette référence (en cours ou à venir)
  const [doc] = await db.query<{ v: string }>("select v::text v from docs where pharmacy_id=$1 and k='ops'", [pid]);
  const [pl] = await db.query<{ v: string }>("select v::text v from docs where pharmacy_id=$1 and k='plan'", [pid]);
  const SL: Record<string, string> = { v1: "Vitrine", c1: "Comptoir", p1: "Présentoir", o1: "Offre en lot", s1: "Communication" };
  for (const e of pl ? (JSON.parse(pl.v) as { id: string; l: string }[]) : []) SL[e.id] = e.l;
  const t0 = now.getFullYear() * 12 + now.getMonth();
  type Op = { y: number; m: number; s: string | null; t: string; ds?: number; de?: number; refs?: { c?: string; np?: number; op?: number }[] };
  const ops = (doc ? (JSON.parse(doc.v) as Op[]) : [])
    .filter((o) => o.y * 12 + o.m >= t0 && (o.refs ?? []).some((r) => r.c && (r.c === p.ean || r.c === p.reference)))
    .slice(0, 5)
    .map((o) => {
      const r = o.refs!.find((x) => x.c === p.ean || x.c === p.reference)!;
      return { y: o.y, m: o.m, s: o.s ? SL[o.s] ?? o.s : "À placer", t: o.t, ds: o.ds, de: o.de, np: r.np, op: r.op };
    });
  return Response.json({ items, product: p, months, ops });
}
