import "server-only";
import { getDb } from "@/lib/db";
import { norm, type FieldKey } from "./parse";

// Associations de colonnes corrigées à la main, retenues par pharmacie et par « forme » de fichier (mêmes en-têtes) :
// le même export Winpharma est ensuite reconnu tel quel, à l'écran comme dans l'import automatique.
type Mapping = Partial<Record<FieldKey, number>>;
const KEY = "imap";
const sig = (headers: string[]) => headers.map((h) => norm(String(h ?? ""))).join("|");

export async function rememberedMapping(pid: number, headers: string[]): Promise<Mapping | null> {
  const db = await getDb();
  const [r] = await db.query<{ v: string }>("select v::text v from docs where pharmacy_id=$1 and k=$2", [pid, KEY]);
  if (!r) return null;
  try {
    const all = JSON.parse(r.v) as Record<string, Mapping>;
    return all[sig(headers)] ?? null;
  } catch {
    return null;
  }
}

export async function rememberMapping(pid: number, headers: string[], mapping: Mapping) {
  const db = await getDb();
  const [r] = await db.query<{ v: string }>("select v::text v from docs where pharmacy_id=$1 and k=$2", [pid, KEY]);
  let all: Record<string, Mapping> = {};
  try {
    all = r ? JSON.parse(r.v) : {};
  } catch {}
  const clean: Mapping = {};
  for (const [k, v] of Object.entries(mapping)) if (typeof v === "number" && v >= 0 && v < headers.length) clean[k as FieldKey] = v;
  all[sig(headers)] = clean;
  // on garde les 30 dernières formes de fichier
  const keys = Object.keys(all);
  for (const k of keys.slice(0, Math.max(0, keys.length - 30))) delete all[k];
  await db.query(
    "insert into docs(pharmacy_id,k,v,updated_at) values ($1,$2,$3::text::jsonb,now()) on conflict (pharmacy_id,k) do update set v=excluded.v, updated_at=now()",
    [pid, KEY, JSON.stringify(all)]
  );
}
