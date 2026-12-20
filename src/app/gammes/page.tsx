import Link from "next/link";
import clsx from "clsx";
import { pharmacyId } from "@/lib/session";
import { products, brandsStats, families, brandsLite, universes } from "@/lib/queries";
import { getDb } from "@/lib/db";
import { PageTitle } from "@/components/ui";
import Catalogue from "@/components/gammes/Catalogue";
import ImportPanel from "@/components/gammes/ImportPanel";
import { autoImportStatus } from "@/lib/import/auto";
import { saveBrand } from "@/lib/actions";
import { eur, pct, num } from "@/lib/calc";

export default async function Gammes({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const tab = (await searchParams).tab ?? "catalogue";
  const pid = await pharmacyId();
  const tabs = [["catalogue", "Catalogue produits"], ["marques", "Marques"], ["import", "Import Winpharma (CSV / Excel)"]];
  return (
    <div>
      <PageTitle title="Catalogue" subtitle="Base produits et marques : prix, marges, stocks, ventes, classement par univers, famille et rayon. Import Winpharma." />
      <div className="mb-4 flex gap-1 border-b border-gray-200">
        {tabs.map(([k, l]) => <Link key={k} href={`/gammes?tab=${k}`} className={clsx("-mb-px border-b-2 px-4 py-2 text-sm font-medium", tab === k ? "border-pharma-600 text-pharma-700" : "border-transparent text-gray-600 hover:text-gray-900")}>{l}</Link>)}
      </div>
      {tab === "catalogue" && <Catalogue products={await products(pid)} brands={await brandsLite(pid)} families={await families(pid)} universes={await universes(pid)} />}
      {tab === "marques" && <Brands pid={pid} />}
      {tab === "import" && <ImportTab pid={pid} />}
    </div>
  );
}

async function Brands({ pid }: { pid: number }) {
  const rows = await brandsStats(pid);
  const total = rows.reduce((t, r) => t + r.revenue, 0);
  return (
    <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_320px]">
      <div className="card overflow-x-auto">
        <table className="table">
          <thead><tr><th>Marque</th><th>Laboratoire</th><th className="num">Réf.</th><th className="num">Qté 12 m</th><th className="num">CA HT 12 m</th><th className="num">Part</th><th className="num">Marge HT</th><th className="num">Tx marque</th><th className="num">Évol. N-1</th><th className="num">Stock (PA)</th><th className="num">Opérations</th></tr></thead>
          <tbody>
            {rows.map((b) => {
              const e = b.revenue_prev ? b.revenue / b.revenue_prev - 1 : null;
              return (
                <tr key={b.id}>
                  <td className="font-semibold">{b.name}{b.priority && <span className="chip ml-1.5 bg-tg/10 text-tg">Prioritaire</span>}</td>
                  <td className="text-gray-600">{b.laboratory}</td>
                  <td className="num">{b.products}</td><td className="num">{num(b.qty)}</td><td className="num">{eur(b.revenue)}</td>
                  <td className="num">{pct(total ? b.revenue / total : 0)}</td><td className="num">{eur(b.margin)}</td>
                  <td className="num">{pct(b.revenue ? b.margin / b.revenue : 0)}</td>
                  <td className={`num ${e === null ? "" : e >= 0 ? "text-pharma-600" : "text-red-600"}`}>{e === null ? "—" : `${e >= 0 ? "+" : ""}${pct(e)}`}</td>
                  <td className="num">{eur(b.stock_value)}</td><td className="num">{b.ops}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <form action={saveBrand} className="card h-fit space-y-2 p-4">
        <div className="card-title">Ajouter une marque</div>
        <div><span className="label">Nom</span><input className="input" name="name" required /></div>
        <div><span className="label">Laboratoire</span><input className="input" name="laboratory" /></div>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="priority" className="accent-pharma-600" />Marque prioritaire</label>
        <button className="btn-primary w-full">Ajouter</button>
      </form>
    </div>
  );
}

async function ImportTab({ pid }: { pid: number }) {
  const db = await getDb();
  const log = await db.query<{ id: number; filename: string; kind: string; rows_read: number; products_created: number; products_updated: number; sales_rows: number; created_at: string }>(
    "select id,filename,kind,rows_read,products_created,products_updated,sales_rows,to_char(created_at,'DD/MM/YYYY HH24:MI') created_at from imports_log where pharmacy_id=$1 order by id desc limit 10",
    [pid]
  );
  return (
    <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_380px]">
      <ImportPanel />
      <div className="space-y-4">
        <div className="card p-4 text-sm text-gray-600">
          <div className="card-title mb-2">Comment exporter depuis Winpharma</div>
          <p>Exportez une liste de produits ou une statistique de ventes en CSV ou Excel. Les colonnes sont reconnues automatiquement (Code CIP / EAN, Désignation, Laboratoire, Famille, PA HT, PV TTC, TVA, Stock, Quantité vendue, Mois) et vous pouvez corriger l&apos;association avant l&apos;import.</p>
          <p className="mt-2">Les produits sont rapprochés par EAN (ou par désignation à défaut) : un réimport met à jour prix et stocks sans créer de doublon. Les ventes sont enregistrées par mois.</p>
          <a className="btn-ghost mt-3" href="/modele-import-winpharma.csv" download>Télécharger un fichier modèle</a>
        </div>
        {autoImportStatus() && (
          <div className="card p-4 text-sm text-gray-600">
            <div className="card-title mb-2">Import automatique</div>
            <p>Dépose tes exports Winpharma (ou programme Winpharma pour les enregistrer) dans ce dossier : ils sont importés dans la minute, tant que l&apos;appli est lancée.</p>
            <code className="mt-2 block break-all rounded bg-gray-100 px-2 py-1 text-xs text-gray-800">{autoImportStatus()!.dir}</code>
            {autoImportStatus()!.last && <p className="mt-2 text-xs">Dernier : {autoImportStatus()!.last}</p>}
          </div>
        )}
        <div className="card p-4">
          <div className="card-title mb-2">Derniers imports</div>
          {log.length === 0 ? <p className="text-sm text-gray-500">Aucun import pour l&apos;instant.</p> : (
            <ul className="space-y-1 text-xs">{log.map((l) => <li key={l.id}><b>{l.filename}</b> · {l.created_at}<br />{l.rows_read} lignes · {l.products_created} créés · {l.products_updated} mis à jour · {l.sales_rows} ventes</li>)}</ul>
          )}
        </div>
      </div>
    </div>
  );
}
