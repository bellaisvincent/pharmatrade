"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Upload, FileSpreadsheet, Check } from "lucide-react";

type Preview = { headers: string[]; sample: string[][]; total: number; mapping: Record<string, number>; fields: Record<string, { label: string; required: boolean }> };

export default function ImportPanel() {
  const router = useRouter();
  const [file, setFile] = useState<File | null>(null);
  const [prev, setPrev] = useState<Preview | null>(null);
  const [mapping, setMapping] = useState<Record<string, number>>({});
  const [month, setMonth] = useState(new Date().toISOString().slice(0, 7));
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [res, setRes] = useState<Record<string, number> | null>(null);

  const load = async (f: File) => {
    setFile(f); setErr(null); setRes(null); setBusy(true);
    const fd = new FormData(); fd.set("file", f); fd.set("mode", "preview");
    const r = await fetch("/api/import", { method: "POST", body: fd }).then((x) => x.json());
    setBusy(false);
    if (r.error) return setErr(r.error);
    setPrev(r); setMapping(r.mapping);
  };
  const run = async () => {
    if (!file) return;
    setBusy(true); setErr(null);
    const fd = new FormData(); fd.set("file", file); fd.set("mode", "import"); fd.set("mapping", JSON.stringify(mapping)); fd.set("month", month);
    const r = await fetch("/api/import", { method: "POST", body: fd }).then((x) => x.json());
    setBusy(false);
    if (r.error) return setErr(r.error);
    setRes(r.stats); router.refresh();
  };

  return (
    <div className="card p-4">
      <label
        className="flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed border-pharma-300 bg-pharma-50/50 p-8 text-center hover:bg-pharma-50"
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => { e.preventDefault(); const f = e.dataTransfer.files[0]; if (f) load(f); }}
      >
        <Upload className="h-8 w-8 text-pharma-600" />
        <div className="mt-2 font-semibold">Déposez un export Winpharma ou cliquez pour choisir</div>
        <div className="text-xs text-gray-500">CSV (; , ou tabulation, UTF-8 ou Windows-1252), XLS, XLSX</div>
        <input type="file" className="hidden" accept=".csv,.txt,.xls,.xlsx,.ods" onChange={(e) => e.target.files?.[0] && load(e.target.files[0])} />
      </label>
      {busy && <p className="mt-3 text-sm text-gray-500">Traitement…</p>}
      {err && <p className="mt-3 rounded bg-red-50 p-2 text-sm text-red-700">{err}</p>}
      {prev && (
        <div className="mt-4">
          <div className="mb-2 flex items-center gap-2 text-sm"><FileSpreadsheet className="h-4 w-4 text-pharma-600" /><b>{file?.name}</b> · {prev.total} lignes · {prev.headers.length} colonnes</div>
          <div className="card-title mb-2">Association des colonnes</div>
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {Object.entries(prev.fields).map(([k, f]) => (
              <div key={k}>
                <span className="label">{f.label}{f.required ? " *" : ""}</span>
                <select className={`input ${mapping[k] !== undefined && mapping[k] >= 0 ? "border-pharma-400" : ""}`} value={mapping[k] ?? -1} onChange={(e) => setMapping({ ...mapping, [k]: Number(e.target.value) })}>
                  <option value={-1}>— Ignorer —</option>
                  {prev.headers.map((h, i) => <option key={i} value={i}>{h || `Colonne ${i + 1}`}</option>)}
                </select>
              </div>
            ))}
            <div>
              <span className="label">Mois des ventes (si pas de colonne date)</span>
              <input className="input" type="month" value={month} onChange={(e) => setMonth(e.target.value)} />
            </div>
          </div>
          <div className="mt-4 overflow-x-auto rounded-lg border border-gray-200">
            <table className="table text-xs">
              <thead><tr>{prev.headers.map((h, i) => <th key={i}>{h}</th>)}</tr></thead>
              <tbody>{prev.sample.map((r, i) => <tr key={i}>{prev.headers.map((_, j) => <td key={j}>{r[j]}</td>)}</tr>)}</tbody>
            </table>
          </div>
          <button className="btn-primary mt-4" onClick={run} disabled={busy}><Check className="h-4 w-4" />Importer {prev.total} lignes</button>
        </div>
      )}
      {res && (
        <div className="mt-4 rounded-lg bg-pharma-50 p-3 text-sm text-pharma-800">
          Import terminé : {res.created} produits créés, {res.updated} mis à jour, {res.sales} lignes de ventes, {res.brands} marques et {res.families} familles ajoutées{res.skipped ? `, ${res.skipped} lignes ignorées` : ""}.{res.classified ? ` Classement automatique : ${res.classified} produits rangés par univers, famille et rayon${res.toCheck ? `, ${res.toCheck} à vérifier (filtre « À vérifier » du catalogue)` : ""}.` : ""}
        </div>
      )}
    </div>
  );
}
