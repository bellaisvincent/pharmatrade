"use client";
import { useMemo, useState, useTransition } from "react";
import { Save, Trash2, Plus, Search, Target, MapPin, CalendarDays } from "lucide-react";
import Link from "next/link";
import { saveOperation, deleteOperation } from "@/lib/actions";
import { OP_KINDS, STRATEGIES, MONTHS, eur, num, pct, ht, operationMetrics } from "@/lib/calc";
import type { OpFormData } from "./loadFormData";

type Line = { product_id: number; promo_price_ttc: number | null; purchase_price_ht: number | null; qty_ordered: number; qty_sold: number };
type Initial = {
  id: number | null; kind: string; title: string; theme: string; brand_id: number | null; objective_id: number | null; plan_element_id: number | null;
  start_date: string; end_date: string; discount_pct: number; budget: number; target_revenue_ht: number; strategy: string; notes: string; lines: Line[];
};

export default function OperationForm({ data, initial }: { data: OpFormData; initial: Initial }) {
  const [f, setF] = useState(initial);
  const [lines, setLines] = useState<Line[]>(initial.lines);
  const [q, setQ] = useState("");
  const [pending, start] = useTransition();
  const [err, setErr] = useState<string | null>(null);
  const set = <K extends keyof Initial>(k: K, v: Initial[K]) => setF((x) => ({ ...x, [k]: v }));
  const prodMap = useMemo(() => new Map(data.products.map((p) => [p.id, p])), [data.products]);

  const enriched = lines.map((l) => {
    const p = prodMap.get(l.product_id)!;
    return { ...l, p, sale_price_ttc: p.pv, vat_rate: p.vat, op_purchase_price_ht: l.purchase_price_ht, purchase_price_ht_cat: p.pa };
  });
  const metrics = operationMetrics(
    enriched.map((l) => ({ sale_price_ttc: l.p.pv, vat_rate: l.p.vat, purchase_price_ht: l.p.pa, promo_price_ttc: l.promo_price_ttc, op_purchase_price_ht: l.purchase_price_ht, qty_ordered: l.qty_ordered, qty_sold: l.qty_sold })),
    f.discount_pct, f.budget
  );
  const results = q.length >= 2
    ? data.products.filter((p) => !lines.some((l) => l.product_id === p.id) && (p.name.toLowerCase().includes(q.toLowerCase()) || (p.brand ?? "").toLowerCase().includes(q.toLowerCase()) || (p.ean ?? "").includes(q))).slice(0, 8)
    : [];
  const brandSuggest = f.brand_id ? data.products.filter((p) => p.brand_id === f.brand_id && !lines.some((l) => l.product_id === p.id)) : [];
  const addLine = (id: number) => { const p = prodMap.get(id)!; setLines((ls) => [...ls, { product_id: id, promo_price_ttc: null, purchase_price_ht: null, qty_ordered: Math.max(6, Math.round(p.stock / 2) || 6), qty_sold: 0 }]); setQ(""); };
  const upd = (i: number, patch: Partial<Line>) => setLines((ls) => ls.map((l, j) => (i === j ? { ...l, ...patch } : l)));

  const submit = () => {
    setErr(null);
    if (!f.title.trim()) return setErr("Donnez un titre à l'opération.");
    if (f.end_date < f.start_date) return setErr("La date de fin doit être après la date de début.");
    const fd = new FormData();
    Object.entries(f).forEach(([k, v]) => { if (k !== "lines") fd.set(k, v === null ? "" : String(v)); });
    fd.set("lines", JSON.stringify(lines));
    start(async () => { try { await saveOperation(fd); } catch (e) { if (!String(e).includes("NEXT_REDIRECT")) setErr(String((e as Error).message)); else throw e; } });
  };

  const missing = [!f.objective_id && "objectif", !f.plan_element_id && f.kind !== "animation" && "emplacement"].filter(Boolean);
  const promoEls = data.elements.filter((e) => (f.kind === "tg" ? e.kind === "tg" : f.kind === "bac" || f.kind === "destockage" ? e.kind === "bac" : true));
  const otherEls = data.elements.filter((e) => !promoEls.includes(e));

  return (
    <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_340px]">
      <div className="space-y-4">
        <div className="card grid gap-3 p-4 md:grid-cols-4">
          <div className="md:col-span-2"><span className="label">Titre *</span><input className="input" value={f.title} onChange={(e) => set("title", e.target.value)} placeholder="Ex. Immunité & Hiver" /></div>
          <div><span className="label">Type</span>
            <select className="input" value={f.kind} onChange={(e) => set("kind", e.target.value)}>{Object.entries(OP_KINDS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}</select></div>
          <div><span className="label">Thème</span><input className="input" value={f.theme} onChange={(e) => set("theme", e.target.value)} /></div>
          <div><span className="label">Marque principale</span>
            <select className="input" value={f.brand_id ?? ""} onChange={(e) => set("brand_id", e.target.value ? Number(e.target.value) : null)}>
              <option value="">Multi-marques</option>{data.brands.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}</select></div>
          <div><span className="label">Remise (%)</span><input className="input" type="number" value={f.discount_pct} onChange={(e) => set("discount_pct", Number(e.target.value) || 0)} /></div>
          <div><span className="label">Budget promo (€)</span><input className="input" type="number" value={f.budget} onChange={(e) => set("budget", Number(e.target.value) || 0)} /></div>
          <div><span className="label">Stratégie</span>
            <select className="input" value={f.strategy} onChange={(e) => set("strategy", e.target.value)}>{Object.entries(STRATEGIES).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}</select></div>
        </div>

        <div className="card grid gap-3 p-4 md:grid-cols-3">
          <div><span className="label flex items-center gap-1"><Target className="h-3.5 w-3.5" />Objectif commercial *</span>
            <select className="input" value={f.objective_id ?? ""} onChange={(e) => set("objective_id", e.target.value ? Number(e.target.value) : null)}>
              <option value="">— Choisir —</option>
              {data.objectives.map((o) => <option key={o.id} value={o.id}>{MONTHS[o.month - 1]} {o.year} · {o.label}</option>)}</select></div>
          <div><span className="label flex items-center gap-1"><MapPin className="h-3.5 w-3.5" />Emplacement sur le plan *</span>
            <select className="input" value={f.plan_element_id ?? ""} onChange={(e) => set("plan_element_id", e.target.value ? Number(e.target.value) : null)}>
              <option value="">— Choisir —</option>
              <optgroup label="Recommandés">{promoEls.map((e) => <option key={e.id} value={e.id}>{e.label}</option>)}</optgroup>
              <optgroup label="Autres">{otherEls.map((e) => <option key={e.id} value={e.id}>{e.label}</option>)}</optgroup>
            </select></div>
          <div><span className="label flex items-center gap-1"><CalendarDays className="h-3.5 w-3.5" />Dates *</span>
            <div className="flex gap-1">
              <input className="input" type="date" value={f.start_date} onChange={(e) => set("start_date", e.target.value)} />
              <input className="input" type="date" value={f.end_date} onChange={(e) => set("end_date", e.target.value)} />
            </div></div>
          {missing.length > 0 && <p className="text-xs text-amber-700 md:col-span-3">À compléter : {missing.join(" et ")}. Une opération doit être reliée à un objectif, un emplacement et des dates.</p>}
        </div>

        <div className="card p-4">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div className="card-title">Produits de l&apos;opération</div>
            <div className="relative w-80">
              <Search className="absolute left-2.5 top-2 h-4 w-4 text-gray-400" />
              <input className="input !pl-8" placeholder="Ajouter : nom, marque ou EAN…" value={q} onChange={(e) => setQ(e.target.value)} />
              {results.length > 0 && (
                <div className="absolute z-10 mt-1 w-full rounded-lg border border-gray-200 bg-white shadow-lg">
                  {results.map((p) => <button key={p.id} className="block w-full px-3 py-1.5 text-left text-sm hover:bg-pharma-50" onClick={() => addLine(p.id)}>{p.name}<span className="ml-1 text-xs text-gray-500">{p.brand}</span></button>)}
                </div>
              )}
            </div>
          </div>
          {brandSuggest.length > 0 && (
            <div className="mb-3 flex flex-wrap gap-1 text-xs">
              <span className="text-gray-500">Suggestions de la marque :</span>
              {brandSuggest.slice(0, 8).map((p) => <button key={p.id} onClick={() => addLine(p.id)} className="chip bg-pharma-50 text-pharma-700 hover:bg-pharma-100"><Plus className="h-3 w-3" />{p.name}</button>)}
            </div>
          )}
          <div className="overflow-x-auto">
            <table className="table">
              <thead><tr><th>Produit</th><th className="num">PA HT</th><th className="num">PV TTC</th><th className="num">Prix promo TTC</th><th className="num">Marge unit. HT</th><th className="num">Qté cmd.</th><th className="num">Qté vendue</th><th className="num">Marge prév.</th><th /></tr></thead>
              <tbody>
                {enriched.map((l, i) => {
                  const promo = l.promo_price_ttc ?? l.p.pv * (1 - f.discount_pct / 100);
                  const pa = l.purchase_price_ht ?? l.p.pa;
                  const mu = ht(promo, l.p.vat) - pa;
                  return (
                    <tr key={l.product_id}>
                      <td><div className="font-medium">{l.p.name}</div><div className="text-xs text-gray-500">{l.p.brand} · {l.p.ean} · stock {l.p.stock}</div></td>
                      <td className="num"><input className="input !w-20 text-right" type="number" step="0.01" placeholder={num(l.p.pa, 2)} value={l.purchase_price_ht ?? ""} onChange={(e) => upd(i, { purchase_price_ht: e.target.value === "" ? null : Number(e.target.value) })} /></td>
                      <td className="num">{eur(l.p.pv, 2)}</td>
                      <td className="num"><input className="input !w-20 text-right" type="number" step="0.01" placeholder={num(promo, 2)} value={l.promo_price_ttc ?? ""} onChange={(e) => upd(i, { promo_price_ttc: e.target.value === "" ? null : Number(e.target.value) })} /></td>
                      <td className={`num ${mu < 0 ? "text-red-600" : ""}`}>{eur(mu, 2)}</td>
                      <td className="num"><input className="input !w-16 text-right" type="number" value={l.qty_ordered} onChange={(e) => upd(i, { qty_ordered: Number(e.target.value) || 0 })} /></td>
                      <td className="num"><input className="input !w-16 text-right" type="number" value={l.qty_sold} onChange={(e) => upd(i, { qty_sold: Number(e.target.value) || 0 })} /></td>
                      <td className="num font-semibold">{eur(mu * l.qty_ordered)}</td>
                      <td><button className="text-gray-400 hover:text-red-600" onClick={() => setLines((ls) => ls.filter((_, j) => j !== i))}><Trash2 className="h-4 w-4" /></button></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            {lines.length === 0 && <p className="py-3 text-sm text-gray-500">Aucun produit. Recherchez un produit ci-dessus.</p>}
          </div>
          <p className="mt-2 text-xs text-gray-500">Prix promo vide = PV TTC moins la remise de l&apos;opération. PA HT vide = prix d&apos;achat du catalogue (saisissez un PA négocié si conditions spéciales).</p>
        </div>

        <div className="card p-4"><span className="label">Notes</span><textarea className="input min-h-20" value={f.notes} onChange={(e) => set("notes", e.target.value)} /></div>
      </div>

      <aside className="space-y-4">
        <div className="card sticky top-20 p-4">
          <div className="card-title mb-2">Calcul automatique</div>
          <dl className="space-y-1.5 text-sm">
            <R k="Quantités commandées" v={num(metrics.qtyOrdered)} />
            <R k="Montant d'achat HT" v={eur(metrics.achat)} />
            <R k="CA prévisionnel HT" v={eur(metrics.caPrev)} />
            <R k="Marge prévisionnelle HT" v={eur(metrics.margePrev)} b />
            <R k="Taux de marque prév." v={pct(metrics.tauxMarquePrev)} />
            <hr className="my-2" />
            <R k="Quantités vendues" v={`${num(metrics.qtySold)} (${pct(metrics.tauxEcoulement, 0)})`} />
            <R k="CA réalisé HT" v={eur(metrics.caReel)} />
            <R k="Marge réalisée HT" v={eur(metrics.margeReel)} b />
            <R k="Budget promo" v={eur(f.budget)} />
            <R k="Rentabilité nette" v={eur(metrics.rentabiliteNette)} b />
            <R k="ROI du budget" v={metrics.roi === null ? "—" : pct(metrics.roi, 0)} />
          </dl>
          {err && <p className="mt-3 rounded bg-red-50 p-2 text-sm text-red-700">{err}</p>}
          <button className="btn-primary mt-4 w-full" onClick={submit} disabled={pending}><Save className="h-4 w-4" />{pending ? "Enregistrement…" : "Enregistrer l'opération"}</button>
          {f.id && <button className="btn-danger mt-2 w-full" disabled={pending} onClick={() => { if (confirm("Supprimer cette opération ?")) start(() => deleteOperation(f.id!)); }}><Trash2 className="h-4 w-4" />Supprimer</button>}
          {f.plan_element_id && <Link href={`/plan?m=${f.start_date.slice(0, 7)}`} className="btn-ghost mt-2 w-full"><MapPin className="h-4 w-4" />Voir sur le plan</Link>}
        </div>
      </aside>
    </div>
  );
}

function R({ k, v, b }: { k: string; v: string; b?: boolean }) {
  return <div className="flex justify-between gap-2"><dt className="text-gray-600">{k}</dt><dd className={b ? "font-bold text-pharma-700" : "font-medium"}>{v}</dd></div>;
}
