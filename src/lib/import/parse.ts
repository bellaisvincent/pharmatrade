import "server-only";
import * as XLSX from "xlsx";
import Papa from "papaparse";

// Lecture des exports Winpharma (et autres LGO) : CSV (séparateur ; , ou tabulation,
// encodage UTF-8 ou Windows-1252) et Excel (.xls / .xlsx).
export function readTable(buf: ArrayBuffer, filename: string): string[][] {
  const lower = filename.toLowerCase();
  if (lower.endsWith(".xlsx") || lower.endsWith(".xls") || lower.endsWith(".ods")) {
    const wb = XLSX.read(buf, { type: "array", cellDates: true });
    const ws = wb.Sheets[wb.SheetNames[0]];
    const rows = XLSX.utils.sheet_to_json<unknown[]>(ws, { header: 1, raw: false, defval: "" });
    return clean(rows.map((r) => r.map((c) => String(c ?? ""))));
  }
  let text = new TextDecoder("utf-8").decode(buf);
  if (text.includes("\uFFFD")) text = new TextDecoder("windows-1252").decode(buf);
  text = text.replace(/^\uFEFF/, "");
  const parsed = Papa.parse<string[]>(text, { delimitersToGuess: [";", "\t", ",", "|"], skipEmptyLines: true });
  return clean(parsed.data);
}

function clean(rows: string[][]) {
  const out = rows.map((r) => r.map((c) => c.trim())).filter((r) => r.some((c) => c !== ""));
  // certains exports ont des lignes de titre avant l'en-tête : on prend la première ligne "large"
  const width = Math.max(...out.slice(0, 30).map((r) => r.filter(Boolean).length));
  const h = out.findIndex((r) => r.filter(Boolean).length >= Math.min(3, width));
  return h > 0 ? out.slice(h) : out;
}

export const FIELDS = {
  ean: { label: "EAN / Code CIP", required: false },
  reference: { label: "Référence interne", required: false },
  name: { label: "Désignation", required: true },
  brand: { label: "Marque / Laboratoire", required: false },
  family: { label: "Famille", required: false },
  universe: { label: "Univers", required: false },
  purchase_price_ht: { label: "Prix d'achat HT", required: false },
  sale_price_ttc: { label: "Prix de vente TTC", required: false },
  vat_rate: { label: "TVA (%)", required: false },
  stock: { label: "Stock", required: false },
  qty_sold: { label: "Quantité vendue", required: false },
  revenue_ht: { label: "CA HT", required: false },
  month: { label: "Mois / date de vente", required: false },
} as const;
export type FieldKey = keyof typeof FIELDS;

// Synonymes d'en-têtes rencontrés dans les exports Winpharma / LGO (hypothèse, ajustable dans l'écran d'import).
const SYN: Record<FieldKey, string[]> = {
  ean: ["ean", "ean13", "code ean", "cip", "cip13", "code cip", "cip 13", "code barre", "code-barre", "gencod", "acl"],
  reference: ["reference", "ref", "code produit", "code interne", "cip7", "cip 7", "code"],
  name: ["designation", "libelle", "produit", "nom", "libelle produit", "designation produit"],
  brand: ["marque", "laboratoire", "labo", "fabricant", "fournisseur", "titulaire"],
  family: ["famille", "sous famille", "categorie", "rayon", "famille winpharma"],
  universe: ["univers", "segment", "groupe"],
  purchase_price_ht: ["pa ht", "prix achat", "prix d'achat", "pa net", "pamp", "prix achat ht", "pa", "pu achat", "pa net ht", "prix achat net"],
  sale_price_ttc: ["pv ttc", "prix vente", "prix de vente", "pvp", "prix public", "pv", "prix ttc", "pvttc", "pu vente ttc"],
  vat_rate: ["tva", "taux tva", "taux de tva", "tx tva"],
  stock: ["stock", "qte stock", "quantite stock", "stock actuel", "qte en stock"],
  qty_sold: ["qte vendue", "quantite vendue", "ventes", "qte vendues", "nb ventes", "quantite", "qte", "unites vendues"],
  revenue_ht: ["ca ht", "chiffre d'affaires", "ca", "ca net ht", "montant ht"],
  month: ["mois", "periode", "date", "date vente", "annee mois"],
};

const norm = (s: string) => s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[._]/g, " ").replace(/\s+/g, " ").trim();

export function guessMapping(headers: string[]): Partial<Record<FieldKey, number>> {
  const m: Partial<Record<FieldKey, number>> = {};
  const used = new Set<number>();
  // passe 1 : égalité exacte ; passe 2 : inclusion
  for (const pass of [0, 1]) {
    for (const k of Object.keys(SYN) as FieldKey[]) {
      if (m[k] !== undefined) continue;
      const idx = headers.findIndex((h, i) => !used.has(i) && SYN[k].some((s) => (pass === 0 ? norm(h) === s : norm(h).includes(s) && s.length > 2)));
      if (idx >= 0) { m[k] = idx; used.add(idx); }
    }
  }
  return m;
}

export function frNumber(v: string | undefined): number | null {
  if (v === undefined) return null;
  const t = v.replace(/[\s\u00a0€%]/g, "").replace(",", ".");
  if (t === "") return null;
  const x = Number(t);
  return Number.isFinite(x) ? x : null;
}

export function toMonth(v: string | undefined, fallback: string): string {
  if (!v) return fallback;
  let m = v.match(/^(\d{4})[-/](\d{1,2})/);
  if (m) return `${m[1]}-${m[2].padStart(2, "0")}-01`;
  m = v.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{2,4})/); // jj/mm/aaaa
  if (m) return `${m[3].length === 2 ? "20" + m[3] : m[3]}-${m[2].padStart(2, "0")}-01`;
  m = v.match(/^(\d{1,2})[-/](\d{4})$/); // mm/aaaa
  if (m) return `${m[2]}-${m[1].padStart(2, "0")}-01`;
  return fallback;
}
