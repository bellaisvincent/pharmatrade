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
  let rows = await db.query<{ k: string; v: string }>("select k, v::text v from docs where pharmacy_id=$1", [pid]);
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
    rows = await db.query<{ k: string; v: string }>("select k, v::text v from docs where pharmacy_id=$1", [pid]);
  }
  return rows;
}

export async function saveDoc(pid: number, k: DocKey, json: string) {
  const db = await getDb();
  await db.query(
    "insert into docs(pharmacy_id,k,v,updated_at) values ($1,$2,$3::text::jsonb,now()) on conflict (pharmacy_id,k) do update set v=excluded.v, updated_at=now()",
    [pid, k, json]
  );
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

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
// JSON sûr à placer dans une balise <script>
const safeJson = (s: string) => s.replace(/</g, "\\u003c").replace(/\u2028/g, "\\u2028").replace(/\u2029/g, "\\u2029");

export async function renderModule(name: ModuleName) {
  const { current, list } = await currentPharmacy();
  const role = await currentRole();
  const pid = current.id;
  const rows = await loadDocs(pid);
  const docsJson = "{" + rows.filter((r) => isDocKey(r.k)).map((r) => `${JSON.stringify(r.k)}:${r.v}`).join(",") + "}";
  const extra: Record<string, unknown> = { pharmacy: current.name, floor: await floor(pid), role, save: savableKeys(role, DOC_KEYS) };
  if (name !== "index" && name !== "labos" && name !== "planogramme") extra.catUrl = "/api/catalogue";
  if (name === "index") {
    const opsRow = rows.find((r) => r.k === "ops");
    Object.assign(extra, await dashboardData(pid, opsRow ? JSON.parse(opsRow.v) : []));
  }
  const data = `Object.assign(${JSON.stringify(extra)},{docs:${docsJson}})`;
  const select =
    list.length > 1
      ? `<select aria-label="Pharmacie" onchange="location.href='/api/pharmacie?id='+this.value+'&suite='+encodeURIComponent(location.pathname+location.hash)">${list
          .map((p) => `<option value="${p.id}"${p.id === pid ? " selected" : ""}>${esc(p.name)}</option>`)
          .join("")}</select>`
      : esc(current.name);
  const ph = `${select}${canOpen(role, "/gammes") ? '<a href="/gammes">Catalogue et import</a>' : ""}${process.env.APP_PASSWORD ? `<a href="/deconnexion" title="Se déconnecter (${ROLE_LABEL[role]})">Déconnexion</a>` : ""}`;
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
