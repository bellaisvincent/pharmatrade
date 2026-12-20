import "server-only";
import { getDb } from "./db";
import { currentPharmacy, currentRole } from "./session";
import { canOpen, savableKeys, ROLE_LABEL } from "./roles";
import { MODULE_PAGES } from "@/modules/pages";
import seedDocs from "./db/seed-docs.json";

// Documents JSON enregistrés par les écrans (un par pharmacie et par module).
export const DOC_KEYS = ["plan", "ops", "planos", "affiches", "labos", "orders", "tpl", "seuils"] as const;
export type DocKey = (typeof DOC_KEYS)[number];
export const isDocKey = (k: string): k is DocKey => (DOC_KEYS as readonly string[]).includes(k);

export type ModuleName = "index" | "plan" | "planning" | "planogramme" | "affiche" | "labos";

const SEEDED: DocKey[] = ["plan", "ops", "labos"];

async function loadDocs(pid: number) {
  const db = await getDb();
  let rows = await db.query<{ k: string; v: string; u: string }>("select k, v::text v, updated_at::text u from docs where pharmacy_id=$1", [pid]);
  // Première ouverture : plan, opérations et accords de départ (modifiables ensuite)
  const missing = SEEDED.filter((k) => !rows.some((r) => r.k === k));
  if (missing.length) {
    for (const k of missing) {
      await db.query("insert into docs(pharmacy_id,k,v) values ($1,$2,$3::text::jsonb) on conflict do nothing", [
        pid,
        k,
        JSON.stringify((seedDocs as Record<string, unknown>)[k]),
      ]);
    }
    rows = await db.query<{ k: string; v: string; u: string }>("select k, v::text v, updated_at::text u from docs where pharmacy_id=$1", [pid]);
  }
  return rows;
}

// Enregistre un document. base = version connue par l'écran (updated_at) : si le document a été modifié
// entre-temps sur un autre poste, on refuse (conflit) au lieu d'écraser ses modifications.
export async function saveDoc(pid: number, k: DocKey, json: string, base?: string | null): Promise<{ ver: string } | { conflict: true }> {
  const db = await getDb();
  if (base) {
    const [u] = await db.query<{ u: string }>(
      "update docs set v=$3::text::jsonb, updated_at=clock_timestamp() where pharmacy_id=$1 and k=$2 and updated_at::text=$4 returning updated_at::text u",
      [pid, k, json, base]
    );
    if (u) return { ver: u.u };
    const [ex] = await db.query<{ u: string; same: boolean }>(
      "select updated_at::text u, (v = $3::text::jsonb) same from docs where pharmacy_id=$1 and k=$2",
      [pid, k, json]
    );
    // même contenu (deux postes qui enregistrent la même chose) : pas de conflit
    if (ex?.same) return { ver: ex.u };
    if (ex) return { conflict: true };
  }
  const [r] = await db.query<{ u: string }>(
    "insert into docs(pharmacy_id,k,v,updated_at) values ($1,$2,$3::text::jsonb,clock_timestamp()) on conflict (pharmacy_id,k) do update set v=excluded.v, updated_at=excluded.updated_at returning updated_at::text u",
    [pid, k, json]
  );
  return { ver: r.u };
}

export async function catalogue(pid: number) {
  const db = await getDb();
  return db.query<{ c: string; n: string; p: number; b: string | null }>(
    `select coalesce(p.ean, p.reference, '') c, p.name n, p.sale_price_ttc::float p, b.name b
     from products p left join brands b on b.id=p.brand_id where p.pharmacy_id=$1 order by p.name limit 20000`,
    [pid]
  );
}

async function floor(pid: number) {
  const db = await getDb();
  const [f] = await db.query<{ w: number; h: number; outline: unknown }>(
    "select width_cm::float w, height_cm::float h, outline from floor_plans where pharmacy_id=$1",
    [pid]
  );
  if (!f || !f.outline) return null;
  const outline = typeof f.outline === "string" ? JSON.parse(f.outline) : f.outline;
  return Array.isArray(outline) && outline.length >= 6 ? { w: f.w, h: f.h, outline } : null;
}

const MS = ["janv.", "févr.", "mars", "avr.", "mai", "juin", "juil.", "août", "sept.", "oct.", "nov.", "déc."];

// Indicateurs du tableau de bord, calculés à partir des ventes importées
async function dashboardData(pid: number, ops: unknown) {
  const db = await getDb();
  const now = new Date();
  const rows = await db.query<{ y: number; m: number; ca: number; mg: number }>(
    `select extract(year from month)::int y, extract(month from month)::int m, sum(revenue_ht)::float ca, sum(margin_ht)::float mg
     from sales where pharmacy_id=$1 and month >= (date_trunc('month', current_date) - interval '12 months') group by 1,2`,
    [pid]
  );
  const at = (back: number) => {
    const d = new Date(now.getFullYear(), now.getMonth() - back, 1);
    const r = rows.find((x) => x.y === d.getFullYear() && x.m === d.getMonth() + 1);
    return { d, ca: Math.round(r?.ca ?? 0), mg: Math.round(r?.mg ?? 0) };
  };
  const last = Array.from({ length: 12 }, (_, i) => at(11 - i));
  const prev = at(12);
  const kpi = {
    labels: last.map((x) => `${MS[x.d.getMonth()]} ${String(x.d.getFullYear()).slice(2)}`),
    ca: last.map((x) => x.ca),
    mg: last.map((x) => x.mg),
    prev: { ca: prev.ca, mg: prev.mg },
    vs: `${MS[prev.d.getMonth()]} ${prev.d.getFullYear()}`,
  };
  const univ = (
    await db.query<{ n: string; v: number }>(
      `select coalesce(u.name,'Non classé') n, sum(s.revenue_ht)::float v from sales s join products p on p.id=s.product_id
       left join universes u on u.id=p.universe_id
       where s.pharmacy_id=$1 and s.month > (date_trunc('month', current_date) - interval '12 months') group by 1 order by 2 desc limit 8`,
      [pid]
    )
  ).map((r) => [r.n, Math.round(r.v)]);
  // CA réalisé du mois par opération, d'après les codes de ses références
  const real: Record<string, number> = {};
  const list = Array.isArray(ops) ? (ops as { y: number; m: number; s: string | null; refs?: { c?: string }[] }[]) : [];
  for (const o of list) {
    if (o.y !== now.getFullYear() || o.m !== now.getMonth() || !o.s) continue;
    const codes = (o.refs ?? []).map((r) => String(r.c ?? "").trim()).filter(Boolean);
    if (!codes.length) continue;
    const [r] = await db.query<{ v: number | null }>(
      `select sum(s.revenue_ht)::float v from sales s join products p on p.id=s.product_id
       where s.pharmacy_id=$1 and s.month=date_trunc('month', current_date)::date and (p.ean = any($2::text[]) or p.reference = any($2::text[]))`,
      [pid, codes]
    );
    if (r?.v != null) real[`${o.y}-${o.m}-${o.s}`] = Math.round(r.v);
  }
  return { kpi, univ, real };
}

type OpDoc = { y: number; m: number; s: string | null; refs?: { c?: string }[] };
// Résultats des opérations (mois en cours et 13 mois passés), d'après les ventes importées :
// par opération, ventes du mois de l'opération, référence de vente (moyenne des 3 mois précédents) et stock actuel, par code.
async function opsPerf(pid: number, ops: unknown) {
  const db = await getDb();
  const now = new Date();
  const cur = now.getFullYear() * 12 + now.getMonth();
  const list = (Array.isArray(ops) ? (ops as OpDoc[]) : []).filter((o) => {
    const i = o.y * 12 + o.m;
    return o.s && i <= cur && i >= cur - 13 && (o.refs ?? []).some((r) => String(r.c ?? "").trim());
  });
  const codesOf = (L: OpDoc[]) => [...new Set(L.flatMap((o) => (o.refs ?? []).map((r) => String(r.c ?? "").trim()).filter(Boolean)))];
  const codes = codesOf(list);
  // stock et prix d'achat des références de toutes les opérations proches (bon de commande)
  const near = (Array.isArray(ops) ? (ops as OpDoc[]) : []).filter((o) => Math.abs(o.y * 12 + o.m - cur) <= 13);
  const allCodes = codesOf(near);
  const [li] = await db.query<{ d: string | null }>("select max(created_at)::text d from imports_log where pharmacy_id=$1 and coalesce(sales_rows,0)>0", [pid]);
  const out: { last: string | null; ops: Record<string, unknown>; stock: Record<string, [number, number]> } = {
    last: li?.d ? li.d.slice(0, 10) : null,
    ops: {},
    stock: {},
  };
  if (!allCodes.length) return out;
  const prods = await db.query<{ id: number; ean: string | null; reference: string | null; stock: number; pa: number }>(
    "select id, ean, reference, stock, purchase_price_ht::float pa from products where pharmacy_id=$1 and (ean = any($2::text[]) or reference = any($2::text[]))",
    [pid, allCodes]
  );
  for (const p of prods) {
    if (p.ean) out.stock[p.ean] = [p.stock, p.pa];
    if (p.reference) out.stock[p.reference] = [p.stock, p.pa];
  }
  if (!codes.length) return out;
  const byCode = new Map<string, (typeof prods)[number]>();
  for (const p of prods) {
    if (p.reference) byCode.set(p.reference, p);
    if (p.ean) byCode.set(p.ean, p);
  }
  const ids = prods.map((p) => p.id);
  const sales = ids.length
    ? await db.query<{ pid: number; i: number; q: number; ca: number; mg: number }>(
        `select product_id pid, (extract(year from month)*12 + extract(month from month) - 1)::int i, quantity::int q, revenue_ht::float ca, margin_ht::float mg
         from sales where pharmacy_id=$1 and product_id = any($2::int[]) and month >= (date_trunc('month', current_date) - interval '17 months')`,
        [pid, ids]
      )
    : [];
  const S = new Map<string, { q: number; ca: number; mg: number }>();
  for (const r of sales) S.set(`${r.pid}:${r.i}`, r);
  for (const o of list) {
    const i = o.y * 12 + o.m;
    let ca = 0, mg = 0, q = 0, base = 0, n = 0;
    const refs: Record<string, [number, number, number, number]> = {};
    for (const r of o.refs ?? []) {
      const c = String(r.c ?? "").trim();
      const p = c ? byCode.get(c) : undefined;
      if (!p) continue;
      const v = S.get(`${p.id}:${i}`);
      const b = [1, 2, 3].reduce((t, k) => t + (S.get(`${p.id}:${i - k}`)?.q ?? 0), 0) / 3;
      ca += v?.ca ?? 0; mg += v?.mg ?? 0; q += v?.q ?? 0; base += b; n++;
      // [vendu sur le mois, stock actuel, vente mensuelle habituelle, prix d'achat HT]
      refs[c] = [v?.q ?? 0, p.stock, Math.round(b * 10) / 10, p.pa];
    }
    if (n) out.ops[`${o.y}-${o.m}-${o.s}`] = { ca: Math.round(ca), mg: Math.round(mg), q, base: Math.round(base * 10) / 10, refs };
  }
  return out;
}

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
// JSON sûr à placer dans une balise <script>
const safeJson = (s: string) => s.replace(/</g, "\\u003c").replace(/\u2028/g, "\\u2028").replace(/\u2029/g, "\\u2029");

export async function renderModule(name: ModuleName) {
  const { current, list } = await currentPharmacy();
  const role = await currentRole();
  const pid = current.id;
  const rows = await loadDocs(pid);
  const docsJson = "{" + rows.filter((r) => isDocKey(r.k)).map((r) => `${JSON.stringify(r.k)}:${r.v}`).join(",") + "}";
  const ver = Object.fromEntries(rows.filter((r) => isDocKey(r.k)).map((r) => [r.k, r.u]));
  const extra: Record<string, unknown> = { pharmacy: current.name, floor: await floor(pid), role, save: savableKeys(role, DOC_KEYS), ver };
  if (name !== "index" && name !== "labos" && name !== "planogramme") extra.catUrl = "/api/catalogue";
  if (name === "index" || name === "planning" || name === "plan") {
    const opsRow = rows.find((r) => r.k === "ops");
    const ops = opsRow ? JSON.parse(opsRow.v) : [];
    if (name === "index") Object.assign(extra, await dashboardData(pid, ops));
    extra.perf = await opsPerf(pid, ops);
  }
  const data = `Object.assign(${JSON.stringify(extra)},{docs:${docsJson}})`;
  const select =
    list.length > 1
      ? `<select aria-label="Pharmacie" onchange="location.href='/api/pharmacie?id='+this.value+'&suite='+encodeURIComponent(location.pathname+location.hash)">${list
          .map((p) => `<option value="${p.id}"${p.id === pid ? " selected" : ""}>${esc(p.name)}</option>`)
          .join("")}</select>`
      : esc(current.name);
  const ph = `${select}${canOpen(role, "/gammes") ? '<a href="/gammes" title="Catalogue et import Winpharma">Catalogue</a>' : ""}${process.env.APP_PASSWORD ? `<a href="/deconnexion" title="Se déconnecter (${ROLE_LABEL[role]})">Déconnexion</a>` : ""}`;
  let html = MODULE_PAGES[name].split("__PT_JSON__").join(safeJson(data)).split("__PT_PH__").join(ph);
  // liens des écrans non autorisés pour ce profil
  for (const href of ["/", "/labos"]) {
    if (canOpen(role, href) && !(role === "preparateur" && href === "/")) continue;
    html = html.replace(new RegExp(`<a href="${href.replace("/", "\\/")}"( class="on")?>(?:(?!</a>).)*</a>`, "g"), "");
  }
  if (role === "preparateur")
    html = html.replace(
      /<body([^>]*)>/,
      `<body$1><div style="background:#fef3c7;color:#92400e;font:600 13px system-ui,sans-serif;padding:7px 16px;text-align:center">Profil préparateur : consultation. Tes modifications ne sont pas enregistrées, sauf les affiches.</div>`
    );
  return new Response(html, { headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" } });
}
