import "server-only";
import { cookies, headers } from "next/headers";
import { asRole, ROLE_HEADER } from "./roles";
import { getDb } from "./db";

// Hypothèse MVP : pas encore d'authentification. Un utilisateur de démonstration
// est rattaché aux pharmacies ; la pharmacie active est mémorisée dans un cookie.
// Le modèle (app_users / memberships) est prêt pour Supabase Auth.
export async function currentPharmacy() {
  const db = await getDb();
  const list = await db.query<{ id: number; name: string; sales_area_m2: number }>(
    "select p.id, p.name, p.sales_area_m2::float as sales_area_m2 from pharmacies p join memberships m on m.pharmacy_id=p.id where m.user_id=(select min(id) from app_users) order by p.id"
  );
  const c = (await cookies()).get("pt_pharmacy")?.value;
  const current = list.find((p) => String(p.id) === c) ?? list[0];
  return { current, list };
}

export async function pharmacyId() {
  return (await currentPharmacy()).current.id;
}

// Profil de la personne connectée (posé par src/proxy.ts)
export async function currentRole() {
  return asRole((await headers()).get(ROLE_HEADER));
}
