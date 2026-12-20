import "server-only";
import { getDb } from "@/lib/db";
import { frNumber, toMonth, cleanCode, type FieldKey } from "./parse";
import { classifyRows } from "./apply";

export type ImportStats = { read: number; created: number; updated: number; sales: number; skipped: number; brands: number; families: number; classified: number; toCheck: number; badCodes: number; months: string[] };

// Import d'un tableau (produits et ventes) pour une pharmacie : utilisé par l'écran d'import et par l'import automatique
// months : colonnes de ventes mensuelles (export en tableau croisé), utilisées si aucune colonne « quantité vendue » n'est associée
export async function runImport(
  pid: number,
  data: string[][],
  mapping: Partial<Record<FieldKey, number>>,
  filename: string,
  defaultMonth: string,
  months: { i: number; month: string }[] = []
): Promise<ImportStats> {
  const db = await getDb();
  const get = (r: string[], k: FieldKey) => (mapping[k] !== undefined && mapping[k]! >= 0 ? r[mapping[k]!] : undefined);

  const stats: ImportStats = { read: data.length, created: 0, updated: 0, sales: 0, skipped: 0, brands: 0, families: 0, classified: 0, toCheck: 0, badCodes: 0, months: [] };
  // ventes cumulées par produit et par mois (un fichier détaillé par jour ou par facture donne plusieurs lignes pour un même mois)
  const agg = new Map<string, { id: number; month: string; q: number; ca: number; mg: number }>();
  const useMonthCols = mapping.qty_sold === undefined && months.length > 0;
  const touched = new Map<number, { name: string; brand: string | null; file_family: string | null; has_family: boolean }>();
  await db.transaction(async (tx) => {
    const cache = { brand: new Map<string, number>(), family: new Map<string, number>(), universe: new Map<string, number>() };
    const lookup = async (table: "brands" | "families" | "universes", name: string, extra?: { universe_id?: number | null }) => {
      const key = name.toLowerCase();
      const c = cache[table === "brands" ? "brand" : table === "families" ? "family" : "universe"];
      if (c.has(key)) return c.get(key)!;
      const [found] = await tx.query<{ id: number }>(`select id from ${table} where pharmacy_id=$1 and lower(name)=lower($2)`, [pid, name]);
      let id = found?.id;
      if (!id) {
        const [r] = table === "families"
          ? await tx.query<{ id: number }>("insert into families(pharmacy_id,name,universe_id) values ($1,$2,$3) returning id", [pid, name, extra?.universe_id ?? null])
          : await tx.query<{ id: number }>(`insert into ${table}(pharmacy_id,name) values ($1,$2) returning id`, [pid, name]);
        id = r.id;
        if (table === "brands") stats.brands++;
        if (table === "families") stats.families++;
      }
      c.set(key, id);
      return id;
    };

    for (const r of data) {
      const rawEan = get(r, "ean");
      let ean = cleanCode(rawEan);
      if (rawEan && !ean && /e\+/i.test(rawEan)) stats.badCodes++;
      let ref = cleanCode(get(r, "reference"));
      // un code à 7 chiffres est un CIP7 : on le garde comme référence
      if (ean && /^\d{7}$/.test(ean)) { if (!ref) ref = ean; ean = null; }
      const name = get(r, "name") || null;
      if (!ean && !name && !ref) { stats.skipped++; continue; }
      const brandName = get(r, "brand");
      const famName = get(r, "family");
      const uniName = get(r, "universe");
      const universe_id = uniName ? await lookup("universes", uniName) : null;
      const brand_id = brandName ? await lookup("brands", brandName) : null;
      const family_id = famName ? await lookup("families", famName, { universe_id }) : null;
      const famUni = family_id && !universe_id ? (await tx.query<{ u: number | null }>("select universe_id u from families where id=$1", [family_id]))[0]?.u : null;
      const pa = frNumber(get(r, "purchase_price_ht"));
      const pv = frNumber(get(r, "sale_price_ttc"));
      const tva = frNumber(get(r, "vat_rate"));
      const stock = frNumber(get(r, "stock"));

      const cols = "id, purchase_price_ht::float pa, sale_price_ttc::float pv, vat_rate::float vat";
      type Ex = { id: number; pa: number; pv: number; vat: number };
      let existing: Ex | undefined;
      if (ean) [existing] = await tx.query<Ex>(`select ${cols} from products where pharmacy_id=$1 and ean=$2`, [pid, ean]);
      if (!existing && ref) [existing] = await tx.query<Ex>(`select ${cols} from products where pharmacy_id=$1 and (reference=$2 or ean=$2) limit 1`, [pid, ref]);
      if (!existing && name && !ean) [existing] = await tx.query<Ex>(`select ${cols} from products where pharmacy_id=$1 and lower(name)=lower($2) limit 1`, [pid, name]);
      let productId: number;
      if (existing) {
        await tx.query(
          `update products set name=coalesce($3,name), reference=coalesce($4,reference), brand_id=coalesce($5,brand_id), family_id=coalesce($6,family_id),
             universe_id=coalesce($7,universe_id), purchase_price_ht=coalesce($8,purchase_price_ht), sale_price_ttc=coalesce($9,sale_price_ttc),
             vat_rate=coalesce($10,vat_rate), stock=coalesce($11,stock), updated_at=now() where id=$1 and pharmacy_id=$2`,
          [existing.id, pid, name, ref, brand_id, family_id, universe_id ?? famUni, pa, pv, tva, stock === null ? null : Math.round(stock)]
        );
        productId = existing.id;
        stats.updated++;
      } else {
        const [c] = await tx.query<{ id: number }>(
          `insert into products(pharmacy_id,ean,reference,name,brand_id,family_id,universe_id,purchase_price_ht,sale_price_ttc,vat_rate,stock)
           values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) returning id`,
          [pid, ean, ref, name ?? ean ?? ref, brand_id, family_id, universe_id ?? famUni, pa ?? 0, pv ?? 0, tva ?? 20, stock === null ? 0 : Math.round(stock)]
        );
        productId = c.id;
        stats.created++;
      }

      touched.set(productId, { name: name ?? ean ?? ref ?? "", brand: brandName || null, file_family: famName || null, has_family: !!family_id });
      const P = { pa: pa ?? existing?.pa ?? 0, pv: pv ?? existing?.pv ?? 0, vat: tva ?? existing?.vat ?? 20 };
      const add = (month: string, qty: number, rev: number | null, mg: number | null) => {
        const revenue = rev ?? qty * (P.pv / (1 + P.vat / 100));
        const margin = mg ?? revenue - qty * P.pa;
        const k = `${productId}|${month}`;
        const a = agg.get(k) ?? { id: productId, month, q: 0, ca: 0, mg: 0 };
        a.q += qty; a.ca += revenue; a.mg += margin;
        agg.set(k, a);
      };
      if (useMonthCols) {
        for (const c of months) {
          const q = frNumber(r[c.i]);
          if (q !== null && q !== 0) add(c.month, q, null, null);
        }
      } else {
        const qty = frNumber(get(r, "qty_sold"));
        if (qty !== null) add(toMonth(get(r, "month"), defaultMonth), qty, frNumber(get(r, "revenue_ht")), frNumber(get(r, "margin_ht")));
      }
    }
    for (const a of agg.values()) {
      await tx.query(
        `insert into sales(pharmacy_id,product_id,month,quantity,revenue_ht,margin_ht) values ($1,$2,$3,$4,$5,$6)
         on conflict (product_id,month) do update set quantity=$4,revenue_ht=$5,margin_ht=$6`,
        [pid, a.id, a.month, Math.round(a.q), a.ca.toFixed(2), a.mg.toFixed(2)]
      );
      stats.sales++;
    }
    stats.months = [...new Set([...agg.values()].map((a) => a.month.slice(0, 7)))].sort();
    // Classement automatique (univers, famille, rayon) des produits importés, sauf corrections manuelles
    const ids = [...touched.keys()];
    const cur = ids.length
      ? await tx.query<{ id: number; family_id: number | null; universe_id: number | null; manual: boolean }>(
          "select id, family_id, universe_id, (class_auto=false and coalesce(class_conf,0)=100) manual from products where pharmacy_id=$1 and id = any($2::int[])",
          [pid, ids]
        )
      : [];
    const cs = await classifyRows(
      tx,
      pid,
      cur.filter((c) => !c.manual).map((c) => {
        const t = touched.get(c.id)!;
        return { id: c.id, name: t.name, brand: t.brand, file_family: t.file_family, family_id: c.family_id, universe_id: c.universe_id, keep_family: t.has_family };
      })
    );
    stats.classified = cs.classified;
    stats.toCheck = cs.toCheck;
    await tx.query(
      "insert into imports_log(pharmacy_id,filename,kind,rows_read,products_created,products_updated,sales_rows) values ($1,$2,$3,$4,$5,$6,$7)",
      [pid, filename, stats.sales ? "produits+ventes" : "produits", stats.read, stats.created, stats.updated, stats.sales]
    );
  });
  return stats;
}
