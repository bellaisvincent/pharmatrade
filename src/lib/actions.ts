"use server";
import { cookies } from "next/headers";
import { classifyCatalogue } from "@/lib/import/apply";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getDb } from "./db";
import { pharmacyId } from "./session";
import { buildProposal } from "./proposal";
import type { PlanElement } from "./queries";

const n = (v: FormDataEntryValue | null, d = 0) => {
  if (v === null || v === "") return d;
  const x = Number(String(v).replace(",", "."));
  return Number.isFinite(x) ? x : d;
};
const s = (v: FormDataEntryValue | null) => (v === null ? null : String(v).trim() || null);
const idOrNull = (v: FormDataEntryValue | null) => (v && String(v) !== "" ? Number(v) : null);

export async function setPharmacy(id: number) {
  (await cookies()).set("pt_pharmacy", String(id), { path: "/", maxAge: 60 * 60 * 24 * 365 });
  revalidatePath("/", "layout");
}

// ---------- Plan 2D ----------
export async function savePlan(input: {
  width_cm: number; height_cm: number; background_data_url: string | null; background_opacity: number;
  outline: number[] | null; bg_lines: number[][] | null;
  elements: (Omit<PlanElement, "id"> & { id: number | null })[];
}) {
  const pid = await pharmacyId();
  const db = await getDb();
  await db.transaction(async (tx) => {
    await tx.query(
      `insert into floor_plans(pharmacy_id,width_cm,height_cm,background_data_url,background_opacity,outline,bg_lines,updated_at) values ($1,$2,$3,$4,$5,$6::text::jsonb,$7::text::jsonb,now())
       on conflict (pharmacy_id) do update set width_cm=$2,height_cm=$3,background_data_url=$4,background_opacity=$5,outline=$6::text::jsonb,bg_lines=$7::text::jsonb,updated_at=now()`,
      [pid, Math.round(input.width_cm), Math.round(input.height_cm), input.background_data_url, input.background_opacity,
       input.outline && input.outline.length >= 6 ? JSON.stringify(input.outline) : null, input.bg_lines?.length ? JSON.stringify(input.bg_lines) : null]
    );
    const keep = input.elements.filter((e) => e.id).map((e) => e.id);
    await tx.query("delete from plan_elements where pharmacy_id=$1 and not (id = any($2::int[]))", [pid, keep]);
    for (const e of input.elements) {
      const vals = [e.kind, e.label, e.x_cm, e.y_cm, e.width_cm, e.height_cm, e.rotation, e.universe_id, e.color, e.shelves ?? 3, e.points ? JSON.stringify(e.points) : null];
      if (e.id) {
        await tx.query(
          `update plan_elements set kind=$3,label=$4,x_cm=$5,y_cm=$6,width_cm=$7,height_cm=$8,rotation=$9,universe_id=$10,color=$11,shelves=$12,points=$13::text::jsonb where id=$1 and pharmacy_id=$2`,
          [e.id, pid, ...vals]
        );
      } else {
        await tx.query(
          `insert into plan_elements(pharmacy_id,kind,label,x_cm,y_cm,width_cm,height_cm,rotation,universe_id,color,shelves,points) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12::text::jsonb)`,
          [pid, ...vals]
        );
      }
    }
  });
  revalidatePath("/", "layout");
  return { ok: true };
}

// ---------- Opérations ----------
export async function saveOperation(fd: FormData) {
  const pid = await pharmacyId();
  const db = await getDb();
  const id = idOrNull(fd.get("id"));
  const start = String(fd.get("start_date"));
  const end = String(fd.get("end_date"));
  if (!start || !end || end < start) throw new Error("Dates invalides : la fin doit être après le début.");
  const vals = [
    String(fd.get("kind") || "tg"), String(fd.get("title") || "Sans titre"), s(fd.get("theme")),
    idOrNull(fd.get("brand_id")), idOrNull(fd.get("objective_id")), idOrNull(fd.get("plan_element_id")),
    start, end, n(fd.get("discount_pct")), n(fd.get("budget")), n(fd.get("target_revenue_ht")), s(fd.get("strategy")), s(fd.get("notes")),
  ];
  let opId = id;
  if (id) {
    await db.query(
      `update operations set kind=$3,title=$4,theme=$5,brand_id=$6,objective_id=$7,plan_element_id=$8,start_date=$9,end_date=$10,discount_pct=$11,budget=$12,target_revenue_ht=$13,strategy=$14,notes=$15 where id=$1 and pharmacy_id=$2`,
      [id, pid, ...vals]
    );
  } else {
    const [r] = await db.query<{ id: number }>(
      `insert into operations(pharmacy_id,kind,title,theme,brand_id,objective_id,plan_element_id,start_date,end_date,discount_pct,budget,target_revenue_ht,strategy,notes)
       values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14) returning id`,
      [pid, ...vals]
    );
    opId = r.id;
  }
  // lignes produits (JSON)
  const linesRaw = fd.get("lines");
  if (linesRaw) {
    const lines = JSON.parse(String(linesRaw)) as { product_id: number; promo_price_ttc: number | null; purchase_price_ht: number | null; qty_ordered: number; qty_sold: number }[];
    await db.query("delete from operation_products where operation_id=$1", [opId]);
    for (const l of lines) {
      await db.query(
        "insert into operation_products(operation_id,product_id,promo_price_ttc,purchase_price_ht,qty_ordered,qty_sold) values ($1,$2,$3,$4,$5,$6) on conflict do nothing",
        [opId, l.product_id, l.promo_price_ttc, l.purchase_price_ht, Math.round(l.qty_ordered || 0), Math.round(l.qty_sold || 0)]
      );
    }
  }
  revalidatePath("/", "layout");
  redirect(`/operations/${opId}?ok=1`);
}

export async function deleteOperation(id: number) {
  const pid = await pharmacyId();
  const db = await getDb();
  await db.query("delete from operations where id=$1 and pharmacy_id=$2", [id, pid]);
  revalidatePath("/", "layout");
  redirect("/operations");
}

export async function moveOperation(id: number, plan_element_id: number | null) {
  const pid = await pharmacyId();
  const db = await getDb();
  await db.query("update operations set plan_element_id=$3 where id=$1 and pharmacy_id=$2", [id, pid, plan_element_id]);
  revalidatePath("/", "layout");
}

export async function shiftOperation(id: number, start: string, end: string) {
  const pid = await pharmacyId();
  const db = await getDb();
  await db.query("update operations set start_date=$3,end_date=$4 where id=$1 and pharmacy_id=$2", [id, pid, start, end]);
  revalidatePath("/", "layout");
}

// ---------- Produits ----------
export async function saveProduct(fd: FormData) {
  const pid = await pharmacyId();
  const db = await getDb();
  const id = idOrNull(fd.get("id"));
  const vals = [
    s(fd.get("ean")), s(fd.get("reference")), String(fd.get("name") || "Produit"), idOrNull(fd.get("brand_id")), idOrNull(fd.get("family_id")),
    n(fd.get("purchase_price_ht")), n(fd.get("sale_price_ttc")), n(fd.get("vat_rate"), 20), Math.round(n(fd.get("stock"))), s(fd.get("rayon")),
  ];
  const fam = vals[4] ? (await db.query<{ universe_id: number }>("select universe_id from families where id=$1", [vals[4]]))[0] : null;
  if (id) {
    await db.query(
      `update products set ean=$3,reference=$4,name=$5,brand_id=$6,family_id=$7,purchase_price_ht=$8,sale_price_ttc=$9,vat_rate=$10,stock=$11,rayon=$12,universe_id=coalesce($13,universe_id),
         class_auto=false,class_conf=100,class_why='corrigé à la main',updated_at=now() where id=$1 and pharmacy_id=$2`,
      [id, pid, ...vals, fam?.universe_id ?? null]
    );
  } else {
    await db.query(
      `insert into products(pharmacy_id,ean,reference,name,brand_id,family_id,purchase_price_ht,sale_price_ttc,vat_rate,stock,rayon,universe_id,class_auto,class_conf,class_why)
       values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,false,100,'saisi à la main')`,
      [pid, ...vals, fam?.universe_id ?? null]
    );
  }
  revalidatePath("/", "layout");
}

// Classement automatique de tout le catalogue (hors corrections manuelles)
export async function classifyAll() {
  const pid = await pharmacyId();
  const db = await getDb();
  const st = await db.transaction((tx) => classifyCatalogue(tx, pid));
  revalidatePath("/gammes");
  return st;
}

// Correction par lot : famille (et son univers) et/ou rayon pour plusieurs produits
export async function setClassification(ids: number[], familyId: number | null, rayon: string | null) {
  const pid = await pharmacyId();
  const db = await getDb();
  const ok = ids.filter((x) => Number.isInteger(x));
  if (!ok.length) return;
  const fam = familyId ? (await db.query<{ universe_id: number | null }>("select universe_id from families where id=$1 and pharmacy_id=$2", [familyId, pid]))[0] : null;
  await db.query(
    `update products set family_id=coalesce($3,family_id), universe_id=coalesce($4,universe_id), rayon=coalesce($5,rayon),
       class_auto=false, class_conf=100, class_why='corrigé à la main', updated_at=now() where pharmacy_id=$1 and id = any($2::int[])`,
    [pid, ok, fam ? familyId : null, fam?.universe_id ?? null, rayon && rayon.trim() ? rayon.trim() : null]
  );
  revalidatePath("/gammes");
}

export async function deleteProduct(id: number) {
  const pid = await pharmacyId();
  const db = await getDb();
  await db.query("delete from products where id=$1 and pharmacy_id=$2", [id, pid]);
  revalidatePath("/", "layout");
}

export async function saveBrand(fd: FormData) {
  const pid = await pharmacyId();
  const db = await getDb();
  const id = idOrNull(fd.get("id"));
  const name = String(fd.get("name") || "").trim();
  if (!name) return;
  if (id) await db.query("update brands set name=$3,laboratory=$4,priority=$5 where id=$1 and pharmacy_id=$2", [id, pid, name, s(fd.get("laboratory")), fd.get("priority") === "on"]);
  else await db.query("insert into brands(pharmacy_id,name,laboratory,priority) values ($1,$2,$3,$4) on conflict do nothing", [pid, name, s(fd.get("laboratory")), fd.get("priority") === "on"]);
  revalidatePath("/", "layout");
}

// ---------- Plan commercial ----------
export async function saveCommercialPlan(fd: FormData) {
  const pid = await pharmacyId();
  const db = await getDb();
  const year = n(fd.get("year"));
  const tg = Math.min(6, Math.max(1, Math.round(n(fd.get("tg_per_month"), 4))));
  await db.query(
    `insert into commercial_plans(pharmacy_id,year,strategy,tg_per_month,bacs_per_month) values ($1,$2,$3,$4,$5)
     on conflict (pharmacy_id,year) do update set strategy=$3,tg_per_month=$4,bacs_per_month=$5`,
    [pid, year, String(fd.get("strategy") || "equilibree"), tg, Math.round(n(fd.get("bacs_per_month"), 2))]
  );
  revalidatePath("/plan-commercial");
}

export async function saveObjective(fd: FormData) {
  const pid = await pharmacyId();
  const db = await getDb();
  const id = idOrNull(fd.get("id"));
  const vals = [String(fd.get("label") || "Objectif"), n(fd.get("target_revenue_ht")), n(fd.get("target_margin_ht")), n(fd.get("promo_budget"))];
  if (id) await db.query("update objectives set label=$3,target_revenue_ht=$4,target_margin_ht=$5,promo_budget=$6 where id=$1 and pharmacy_id=$2", [id, pid, ...vals]);
  else await db.query("insert into objectives(pharmacy_id,year,month,label,target_revenue_ht,target_margin_ht,promo_budget) values ($1,$2,$3,$4,$5,$6,$7)", [pid, n(fd.get("year")), n(fd.get("month")), ...vals]);
  revalidatePath("/", "layout");
}

export async function proposeMonth(year: number, month: number, strategy: string, tg: number, bacs: number) {
  const pid = await pharmacyId();
  return buildProposal(pid, year, month, strategy, tg, bacs);
}

export async function applyProposal(year: number, month: number, strategy: string, picked: number[], tg: number, bacs: number) {
  const pid = await pharmacyId();
  const db = await getDb();
  const prop = await buildProposal(pid, year, month, strategy, tg, bacs);
  const [obj] = await db.query<{ id: number }>("select id from objectives where pharmacy_id=$1 and year=$2 and month=$3 order by id limit 1", [pid, year, month]);
  let created = 0;
  await db.transaction(async (tx) => {
    for (const [i, it] of prop.items.entries()) {
      if (!picked.includes(i)) continue;
      const [r] = await tx.query<{ id: number }>(
        `insert into operations(pharmacy_id,kind,title,theme,brand_id,objective_id,plan_element_id,start_date,end_date,discount_pct,budget,target_revenue_ht,strategy,notes)
         values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14) returning id`,
        [pid, it.kind, it.title, it.universe, it.brand_id, obj?.id ?? null, it.plan_element_id, prop.start, prop.end, it.discount_pct, Math.round(it.estRevenue * 0.05), Math.round(it.estRevenue), strategy, `Proposition automatique. ${it.reason}`]
      );
      for (const p of it.products) {
        await tx.query("insert into operation_products(operation_id,product_id,qty_ordered,qty_sold) values ($1,$2,$3,0) on conflict do nothing", [r.id, p.id, p.qty]);
      }
      created++;
    }
  });
  revalidatePath("/", "layout");
  return { created };
}
