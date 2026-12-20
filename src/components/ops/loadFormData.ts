import "server-only";
import { getDb } from "@/lib/db";
import { brandsLite, allObjectives } from "@/lib/queries";

export async function loadOpFormData(pid: number) {
  const db = await getDb();
  const [brands, objectives, elements, products] = await Promise.all([
    brandsLite(pid),
    allObjectives(pid),
    db.query<{ id: number; label: string; kind: string }>("select id,label,kind from plan_elements where pharmacy_id=$1 and kind in ('tg','bac','gondole','comptoir','espace','zone','vitrine','entree','lineaire_mural') order by kind<>'tg', kind<>'bac', label", [pid]),
    db.query<{ id: number; name: string; ean: string | null; brand: string | null; brand_id: number | null; pa: number; pv: number; vat: number; stock: number }>(
      "select p.id,p.name,p.ean,b.name brand,p.brand_id,p.purchase_price_ht::float pa,p.sale_price_ttc::float pv,p.vat_rate::float vat,p.stock from products p left join brands b on b.id=p.brand_id where p.pharmacy_id=$1 order by b.name,p.name",
      [pid]
    ),
  ]);
  return { brands, objectives, elements, products };
}
export type OpFormData = Awaited<ReturnType<typeof loadOpFormData>>;
