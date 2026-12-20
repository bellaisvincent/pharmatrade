"use client";
import { useMemo, useState, useTransition } from "react";
import { Search, Plus, Pencil, Trash2, X, ArrowUpDown, Sparkles } from "lucide-react";
import { saveProduct, deleteProduct, classifyAll, setClassification } from "@/lib/actions";
import { productMetrics, eur, pct, num } from "@/lib/calc";
import type { ProductRow, Universe } from "@/lib/queries";

type SortKey = "name" | "brand" | "revenue_12m" | "margin_12m" | "tauxMarque" | "stock" | "qty_12m" | "couverture";

export default function Catalogue({ products, brands, families, universes }: { products: ProductRow[]; brands: { id: number; name: string }[]; families: { id: number; name: string; universe_id: number | null }[]; universes: Universe[] }) {
  const [q, setQ] = useState("");
  const [uni, setUni] = useState("");
  const [brand, setBrand] = useState("");
  const [sort, setSort] = useState<{ k: SortKey; dir: 1 | -1 }>({ k: "revenue_12m", dir: -1 });
  const [editing, setEditing] = useState<Partial<ProductRow> | null>(null);
  const [pending, start] = useTransition();
  const [cls, setCls] = useState("");
  const [sel, setSel] = useState<Set<number>>(new Set());
  const [bulk, setBulk] = useState({ family: "", rayon: "" });
  const [msg, setMsg] = useState("");
  const [limit, setLimit] = useState(200);
  const toCheck = (p: ProductRow) => p.class_auto && (p.class_conf ?? 0) < 60;
  const rayons = useMemo(() => [...new Set(["Voies respiratoires", "Dermato", "Bébé / Maman", "Hygiène dentaire", "Santé naturelle", "Vitamines", "Petits prix", "Déodorants", "Capillaire", "Solaire", "Premiers soins", "Mat. médical", "Préservatifs / intime", "Douleur", "Digestion", "Hygiène", ...products.map((p) => p.rayon).filter(Boolean) as string[]])].sort((a, b) => a.localeCompare(b, "fr")), [products]);

  const rows = useMemo(() => {
    const ql = q.toLowerCase();
    return products
      .filter((p) => (!ql || p.name.toLowerCase().includes(ql) || (p.ean ?? "").includes(ql) || (p.brand ?? "").toLowerCase().includes(ql)) && (!uni || String(p.universe_id) === uni) && (!brand || String(p.brand_id) === brand) && (!cls || (cls === "check" ? toCheck(p) : cls === "auto" ? p.class_auto && !toCheck(p) : cls === "manual" ? !p.class_auto && p.class_conf === 100 : p.class_conf == null)))
      .map((p) => ({ ...p, ...productMetrics(p), couverture: p.qty_12m ? p.stock / (p.qty_12m / 12) : p.stock ? 99 : 0 }))
      .sort((a, b) => {
        const va = a[sort.k] ?? "", vb = b[sort.k] ?? "";
        return (typeof va === "string" ? va.localeCompare(String(vb), "fr") : (va as number) - (vb as number)) * sort.dir;
      });
  }, [products, q, uni, brand, sort, cls]);

  const tot = rows.reduce((t, r) => ({ rev: t.rev + r.revenue_12m, mar: t.mar + r.margin_12m, stock: t.stock + r.stock * r.purchase_price_ht }), { rev: 0, mar: 0, stock: 0 });
  const Th = ({ k, children, right }: { k: SortKey; children: React.ReactNode; right?: boolean }) => (
    <th className={right ? "num" : ""}><button className="inline-flex items-center gap-1 uppercase" onClick={() => setSort({ k, dir: sort.k === k ? (-sort.dir as 1 | -1) : -1 })}>{children}<ArrowUpDown className="h-3 w-3" /></button></th>
  );

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <div className="relative w-72"><Search className="absolute left-2.5 top-2 h-4 w-4 text-gray-400" /><input className="input !pl-8" placeholder="Nom, EAN ou marque…" value={q} onChange={(e) => setQ(e.target.value)} /></div>
        <select className="input !w-52" value={uni} onChange={(e) => setUni(e.target.value)}><option value="">Tous les univers</option>{universes.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}</select>
        <select className="input !w-52" value={brand} onChange={(e) => setBrand(e.target.value)}><option value="">Toutes les marques</option>{brands.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}</select>
        <select className="input !w-48" value={cls} onChange={(e) => setCls(e.target.value)} aria-label="Classement">
          <option value="">Tout classement</option>
          <option value="check">À vérifier ({products.filter(toCheck).length})</option>
          <option value="auto">Classés automatiquement</option>
          <option value="manual">Corrigés à la main</option>
          <option value="none">Jamais classés</option>
        </select>
        <button className="btn-ghost" disabled={pending} title="Range chaque produit dans un univers, une famille et un rayon d'après la famille du fichier, la désignation et la marque. Tes corrections sont conservées." onClick={() => start(async () => { const r = await classifyAll(); setMsg(`${r.classified} produits classés automatiquement, ${r.toCheck} à vérifier.`); })}><Sparkles className="h-4 w-4" />Classer automatiquement</button>
        {msg && <span className="text-sm text-pharma-700">{msg}</span>}
        <span className="text-sm text-gray-500">{rows.length} produits · CA 12 m {eur(tot.rev)} · marge {eur(tot.mar)} ({pct(tot.rev ? tot.mar / tot.rev : 0)}) · stock {eur(tot.stock)}</span>
        <button className="btn-primary ml-auto" onClick={() => setEditing({ vat_rate: 20, stock: 0, purchase_price_ht: 0, sale_price_ttc: 0 })}><Plus className="h-4 w-4" />Nouveau produit</button>
      </div>
      {sel.size > 0 && (
        <div className="mb-3 flex flex-wrap items-center gap-2 rounded-xl border border-pharma-200 bg-pharma-50 p-3 text-sm">
          <b>{sel.size} produit{sel.size > 1 ? "s" : ""} sélectionné{sel.size > 1 ? "s" : ""}</b>
          <select className="input !w-56" value={bulk.family} onChange={(e) => setBulk({ ...bulk, family: e.target.value })}><option value="">Famille inchangée</option>{families.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}</select>
          <input className="input !w-56" list="rayons" placeholder="Rayon inchangé" value={bulk.rayon} onChange={(e) => setBulk({ ...bulk, rayon: e.target.value })} />
          <button className="btn-primary" disabled={pending || (!bulk.family && !bulk.rayon.trim())} onClick={() => start(async () => { await setClassification([...sel], bulk.family ? Number(bulk.family) : null, bulk.rayon || null); setMsg(`${sel.size} produit${sel.size > 1 ? "s" : ""} corrigé${sel.size > 1 ? "s" : ""}.`); setSel(new Set()); setBulk({ family: "", rayon: "" }); })}>Appliquer</button>
          <button className="text-gray-500 underline" onClick={() => setSel(new Set())}>Annuler</button>
        </div>
      )}
      <datalist id="rayons">{rayons.map((r) => <option key={r} value={r} />)}</datalist>
      <div className="card overflow-x-auto">
        <table className="table">
          <thead><tr>
            <th><input type="checkbox" aria-label="Tout sélectionner" title="Sélectionner tous les produits filtrés" checked={rows.length > 0 && rows.every((r) => sel.has(r.id))} onChange={(e) => setSel(e.target.checked ? new Set(rows.map((r) => r.id)) : new Set())} /></th>
            <Th k="name">Produit</Th><Th k="brand">Marque</Th><th>Classement</th><th className="num">PA HT</th><th className="num">PV TTC</th><th className="num">Marge unit.</th>
            <Th k="tauxMarque" right>Tx marque</Th><th className="num">Tx marge</th><Th k="stock" right>Stock</Th><Th k="couverture" right>Couv. (mois)</Th><Th k="qty_12m" right>Qté 12 m</Th><Th k="revenue_12m" right>CA HT 12 m</Th><Th k="margin_12m" right>Marge 12 m</Th><th />
          </tr></thead>
          <tbody>
            {rows.slice(0, limit).map((p) => (
              <tr key={p.id} className={sel.has(p.id) ? "bg-pharma-50" : ""}>
                <td><input type="checkbox" aria-label={`Sélectionner ${p.name}`} checked={sel.has(p.id)} onChange={(e) => { const n = new Set(sel); if (e.target.checked) n.add(p.id); else n.delete(p.id); setSel(n); }} /></td>
                <td><div className="font-medium">{p.name}</div><div className="text-xs text-gray-500">{p.ean ?? "—"}</div></td>
                <td>{p.brand ?? "—"}</td>
                <td className="text-xs">
                  <div className="flex items-center gap-1 text-gray-500">{p.universe_color && <span className="h-2 w-2 rounded-sm" style={{ background: p.universe_color }} />}{p.universe ?? "—"}</div>
                  <div>{p.family ?? "—"}{p.rayon && <span className="text-gray-500"> · rayon {p.rayon}</span>}</div>
                  {p.class_conf != null && (
                    <span title={p.class_why ?? ""} className={`mt-0.5 inline-block rounded px-1.5 py-px text-[11px] font-medium ${toCheck(p) ? "bg-amber-100 text-amber-800" : p.class_auto ? "bg-sky-50 text-sky-700" : "bg-gray-100 text-gray-600"}`}>
                      {toCheck(p) ? `À vérifier${p.class_conf ? ` · ${p.class_conf} %` : ""}` : p.class_auto ? `Auto · ${p.class_conf} %` : "Corrigé"}
                    </span>
                  )}
                </td>
                <td className="num">{eur(p.purchase_price_ht, 2)}</td><td className="num">{eur(p.sale_price_ttc, 2)}</td><td className="num">{eur(p.margeUnitaire, 2)}</td>
                <td className="num font-semibold">{pct(p.tauxMarque)}</td><td className="num">{pct(p.tauxMarge)}</td>
                <td className="num">{num(p.stock)}</td>
                <td className={`num ${p.couverture > 4 ? "text-amber-600" : ""}`}>{p.couverture >= 99 ? "∞" : num(p.couverture, 1)}</td>
                <td className="num">{num(p.qty_12m)}</td><td className="num">{eur(p.revenue_12m)}</td><td className="num">{eur(p.margin_12m)}</td>
                <td className="whitespace-nowrap">
                  <button className="mr-2 text-gray-400 hover:text-pharma-700" onClick={() => setEditing(p)}><Pencil className="h-4 w-4" /></button>
                  <button className="text-gray-400 hover:text-red-600" onClick={() => confirm(`Supprimer « ${p.name} » ?`) && start(() => deleteProduct(p.id))}><Trash2 className="h-4 w-4" /></button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {rows.length > limit && (
          <div className="border-t border-gray-100 p-3 text-center text-sm text-gray-500">
            {limit} produits affichés sur {rows.length}.{" "}
            <button className="font-semibold text-pharma-700 underline" onClick={() => setLimit(limit + 500)}>Afficher 500 de plus</button>
          </div>
        )}
      </div>

      {editing && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/30 p-4" onClick={() => setEditing(null)}>
          <form className="card w-full max-w-xl p-5" onClick={(e) => e.stopPropagation()} action={(fd) => start(async () => { await saveProduct(fd); setEditing(null); })}>
            <div className="mb-3 flex items-center justify-between"><div className="card-title">{editing.id ? "Modifier le produit" : "Nouveau produit"}</div><button type="button" onClick={() => setEditing(null)}><X className="h-5 w-5" /></button></div>
            {editing.id && <input type="hidden" name="id" value={editing.id} />}
            <div className="grid grid-cols-2 gap-3">
              <div className="col-span-2"><span className="label">Désignation</span><input className="input" name="name" defaultValue={editing.name} required /></div>
              <div><span className="label">EAN / CIP13</span><input className="input" name="ean" defaultValue={editing.ean ?? ""} /></div>
              <div><span className="label">Référence</span><input className="input" name="reference" defaultValue={editing.reference ?? ""} /></div>
              <div><span className="label">Marque</span><select className="input" name="brand_id" defaultValue={editing.brand_id ?? ""}><option value="">—</option>{brands.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}</select></div>
              <div><span className="label">Famille</span><select className="input" name="family_id" defaultValue={editing.family_id ?? ""}><option value="">—</option>{families.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}</select></div>
              <div className="col-span-2"><span className="label">Rayon</span><input className="input" name="rayon" list="rayons" defaultValue={editing.rayon ?? ""} placeholder="ex. Voies respiratoires" /></div>
              <div><span className="label">Prix d&apos;achat HT</span><input className="input" name="purchase_price_ht" type="number" step="0.001" defaultValue={editing.purchase_price_ht} /></div>
              <div><span className="label">Prix de vente TTC</span><input className="input" name="sale_price_ttc" type="number" step="0.01" defaultValue={editing.sale_price_ttc} /></div>
              <div><span className="label">TVA (%)</span><select className="input" name="vat_rate" defaultValue={String(editing.vat_rate ?? 20)}>{["2.1", "5.5", "10", "20"].map((v) => <option key={v} value={v}>{v.replace(".", ",")} %</option>)}</select></div>
              <div><span className="label">Stock</span><input className="input" name="stock" type="number" defaultValue={editing.stock} /></div>
            </div>
            <button className="btn-primary mt-4 w-full" disabled={pending}>{pending ? "Enregistrement…" : "Enregistrer"}</button>
          </form>
        </div>
      )}
    </div>
  );
}
