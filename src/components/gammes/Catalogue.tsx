"use client";
import { useMemo, useState, useTransition } from "react";
import { Search, Plus, Pencil, Trash2, X, ArrowUpDown } from "lucide-react";
import { saveProduct, deleteProduct } from "@/lib/actions";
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

  const rows = useMemo(() => {
    const ql = q.toLowerCase();
    return products
      .filter((p) => (!ql || p.name.toLowerCase().includes(ql) || (p.ean ?? "").includes(ql) || (p.brand ?? "").toLowerCase().includes(ql)) && (!uni || String(p.universe_id) === uni) && (!brand || String(p.brand_id) === brand))
      .map((p) => ({ ...p, ...productMetrics(p), couverture: p.qty_12m ? p.stock / (p.qty_12m / 12) : p.stock ? 99 : 0 }))
      .sort((a, b) => {
        const va = a[sort.k] ?? "", vb = b[sort.k] ?? "";
        return (typeof va === "string" ? va.localeCompare(String(vb), "fr") : (va as number) - (vb as number)) * sort.dir;
      });
  }, [products, q, uni, brand, sort]);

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
        <span className="text-sm text-gray-500">{rows.length} produits · CA 12 m {eur(tot.rev)} · marge {eur(tot.mar)} ({pct(tot.rev ? tot.mar / tot.rev : 0)}) · stock {eur(tot.stock)}</span>
        <button className="btn-primary ml-auto" onClick={() => setEditing({ vat_rate: 20, stock: 0, purchase_price_ht: 0, sale_price_ttc: 0 })}><Plus className="h-4 w-4" />Nouveau produit</button>
      </div>
      <div className="card overflow-x-auto">
        <table className="table">
          <thead><tr>
            <Th k="name">Produit</Th><Th k="brand">Marque</Th><th>Famille / univers</th><th className="num">PA HT</th><th className="num">PV TTC</th><th className="num">Marge unit.</th>
            <Th k="tauxMarque" right>Tx marque</Th><th className="num">Tx marge</th><Th k="stock" right>Stock</Th><Th k="couverture" right>Couv. (mois)</Th><Th k="qty_12m" right>Qté 12 m</Th><Th k="revenue_12m" right>CA HT 12 m</Th><Th k="margin_12m" right>Marge 12 m</Th><th />
          </tr></thead>
          <tbody>
            {rows.map((p) => (
              <tr key={p.id}>
                <td><div className="font-medium">{p.name}</div><div className="text-xs text-gray-500">{p.ean ?? "—"}</div></td>
                <td>{p.brand ?? "—"}</td>
                <td className="text-xs">{p.family ?? "—"}<div className="flex items-center gap-1 text-gray-500">{p.universe_color && <span className="h-2 w-2 rounded-sm" style={{ background: p.universe_color }} />}{p.universe}</div></td>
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
