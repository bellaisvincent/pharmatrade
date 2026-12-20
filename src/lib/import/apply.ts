import "server-only";
import type { Db } from "@/lib/db";
import { classify, UNIVERSE_COLORS } from "./classify";

type Row = { id: number; name: string; brand: string | null; file_family: string | null; family_id: number | null; universe_id: number | null; keep_family: boolean };

// Classe automatiquement les produits donnés. Les corrections manuelles (class_auto=false, class_conf=100) ne sont jamais écrasées.
export async function classifyRows(db: Db, pid: number, rows: Row[]) {
  const uni = new Map<string, number>();
  const fam = new Map<string, number>();
  const uniId = async (name: string) => {
    if (uni.has(name)) return uni.get(name)!;
    const [f] = await db.query<{ id: number }>("select id from universes where pharmacy_id=$1 and lower(name)=lower($2)", [pid, name]);
    const id = f?.id ?? (await db.query<{ id: number }>("insert into universes(pharmacy_id,name,color) values ($1,$2,$3) returning id", [pid, name, UNIVERSE_COLORS[name] ?? "#6b7280"]))[0].id;
    uni.set(name, id);
    return id;
  };
  const famId = async (name: string, u: number) => {
    if (fam.has(name)) return fam.get(name)!;
    const [f] = await db.query<{ id: number }>("select id from families where pharmacy_id=$1 and lower(name)=lower($2)", [pid, name]);
    const id = f?.id ?? (await db.query<{ id: number }>("insert into families(pharmacy_id,name,universe_id) values ($1,$2,$3) returning id", [pid, name, u]))[0].id;
    fam.set(name, id);
    return id;
  };
  const stats = { classified: 0, toCheck: 0 };
  for (const r of rows) {
    const c = classify({ name: r.name, brand: r.brand, family: r.file_family });
    if (!c && r.keep_family && r.family_id) {
      await db.query("update products set class_auto=true, class_conf=90, class_why='famille du fichier' where id=$1 and pharmacy_id=$2", [r.id, pid]);
      stats.classified++;
      continue;
    }
    if (!c) {
      await db.query("update products set class_auto=true, class_conf=0, class_why='non reconnu' where id=$1 and pharmacy_id=$2", [r.id, pid]);
      stats.toCheck++;
      continue;
    }
    const u = await uniId(c.universe);
    const f = r.keep_family && r.family_id ? r.family_id : await famId(c.family, u);
    const keepUni = r.keep_family && r.universe_id;
    await db.query(
      "update products set rayon=$3, family_id=$4, universe_id=$5, class_auto=true, class_conf=$6, class_why=$7 where id=$1 and pharmacy_id=$2",
      [r.id, pid, c.rayon, f, keepUni ? r.universe_id : u, r.keep_family && r.family_id ? Math.max(c.conf, 90) : c.conf, r.keep_family && r.family_id ? "famille du fichier" : c.why]
    );
    stats.classified++;
    if (c.conf < 60 && !(r.keep_family && r.family_id)) stats.toCheck++;
  }
  return stats;
}

// Tous les produits pas encore classés ou classés automatiquement (pour reclasser le catalogue existant)
export async function classifyCatalogue(db: Db, pid: number) {
  const rows = await db.query<Row>(
    `select p.id, p.name, b.name brand, case when p.class_auto and coalesce(p.class_why,'') <> 'famille du fichier' then null else f.name end file_family, p.family_id, p.universe_id,
       (p.family_id is not null and (not p.class_auto or p.class_why = 'famille du fichier')) keep_family
     from products p left join brands b on b.id=p.brand_id left join families f on f.id=p.family_id
     where p.pharmacy_id=$1 and not (p.class_auto=false and coalesce(p.class_conf,0)=100)`,
    [pid]
  );
  return classifyRows(db, pid, rows);
}
