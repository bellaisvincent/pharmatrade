import "server-only";
import * as XLSX from "xlsx";
import Papa from "papaparse";

// Lecture des exports Winpharma (et autres LGO) : CSV (séparateur ; , ou tabulation,
// encodage UTF-8 ou Windows-1252) et Excel (.xls / .xlsx).
export function readTable(buf: ArrayBuffer, filename: string): string[][] {
  const lower = filename.toLowerCase();
  const b = new Uint8Array(buf);
  const isZip = b[0] === 0x50 && b[1] === 0x4b; // xlsx / ods
  const isOle = b[0] === 0xd0 && b[1] === 0xcf; // xls
  if (lower.endsWith(".xlsx") || lower.endsWith(".xls") || lower.endsWith(".ods") || isZip || isOle) {
    const wb = XLSX.read(buf, { type: "array", cellDates: true });
    // la feuille la plus remplie (certains exports ont une page de garde)
    let best: string[][] = [];
    for (const n of wb.SheetNames) {
      // valeurs brutes : un code CIP saisi en nombre reste entier (pas de « 3,40E+12 »)
      const rows = XLSX.utils
        .sheet_to_json<unknown[]>(wb.Sheets[n], { header: 1, raw: true, defval: "" })
        .map((r) => r.map(cell));
      if (rows.length > best.length) best = rows;
    }
    return clean(best);
  }
  let text: string;
  if (b[0] === 0xff && b[1] === 0xfe) text = new TextDecoder("utf-16le").decode(buf);
  else if (b[0] === 0xfe && b[1] === 0xff) text = new TextDecoder("utf-16be").decode(buf);
  else {
    text = new TextDecoder("utf-8").decode(buf);
    if (text.includes("\uFFFD")) text = new TextDecoder("windows-1252").decode(buf);
  }
  text = text.replace(/^\uFEFF/, "");
  // exports en colonnes de largeur fixe (sans séparateur) : on découpe sur 2 espaces ou plus
  const first = text.split(/\r?\n/).find((l) => l.trim()) ?? "";
  if (!/[;\t,|]/.test(first) && / {2,}/.test(first)) {
    return clean(text.split(/\r?\n/).map((l) => l.trim().split(/ {2,}/)));
  }
  const parsed = Papa.parse<string[]>(text, { delimitersToGuess: [";", "\t", ",", "|"], skipEmptyLines: true });
  return clean(parsed.data);
}

function cell(c: unknown): string {
  if (c instanceof Date) {
    const d = new Date(c.getTime() + 12 * 3600e3); // évite le décalage de fuseau sur les dates Excel
    return d.toISOString().slice(0, 10);
  }
  if (typeof c === "number") return Number.isInteger(c) ? c.toFixed(0) : String(Math.round(c * 1e6) / 1e6);
  return String(c ?? "");
}

const TOTAL = /^(sous[- ]?)?totaux?\b|^total\b|^r[ée]capitulatif|^nombre de (lignes|produits)|^edit[ée] le|^page \d/i;

function clean(rows: string[][]) {
  const out = rows.map((r) => r.map((c) => String(c ?? "").replace(/^'/, "").trim())).filter((r) => r.some((c) => c !== ""));
  // l'en-tête est la ligne (parmi les 30 premières) où l'on reconnaît le plus de colonnes ; à défaut la première ligne « large »
  let h = -1, score = 1;
  out.slice(0, 30).forEach((r, i) => {
    const n = Object.keys(guessMapping(r)).length + monthColumns(r).length;
    if (n > score) { score = n; h = i; }
  });
  if (h < 0) {
    const width = Math.max(0, ...out.slice(0, 30).map((r) => r.filter(Boolean).length));
    h = Math.max(0, out.findIndex((r) => r.filter(Boolean).length >= Math.min(3, width)));
  }
  const head = out[h] ?? [];
  const sig = head.join("\u0001");
  // on retire les en-têtes répétés (sauts de page) et les lignes de total
  const body = out.slice(h + 1).filter((r) => r.join("\u0001") !== sig && !TOTAL.test(r.find((c) => c) ?? ""));
  return [head, ...body];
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
  margin_ht: { label: "Marge HT", required: false },
  month: { label: "Mois / date de vente", required: false },
} as const;
export type FieldKey = keyof typeof FIELDS;

// Synonymes d'en-têtes rencontrés dans les exports Winpharma / LGO (hypothèse, ajustable dans l'écran d'import).
const SYN: Record<FieldKey, string[]> = {
  ean: ["ean", "ean13", "ean 13", "code ean", "code ean13", "cip", "cip13", "cip 13", "code cip", "code cip13", "cip acl", "cip/acl", "code acl", "code barre", "code barres", "code-barre", "gencod", "gtin", "acl", "code produit cip"],
  reference: ["reference", "ref", "ref produit", "code produit", "code interne", "code article", "cip7", "cip 7", "code cip7", "code"],
  name: ["designation", "libelle", "produit", "nom", "libelle produit", "designation produit", "libelle article", "designation article", "lib produit", "article", "nom du produit", "denomination"],
  brand: ["marque", "laboratoire", "labo", "fabricant", "fournisseur", "titulaire", "laboratoire exploitant", "fournisseur principal", "exploitant", "nom labo"],
  family: ["famille", "sous famille", "categorie", "rayon", "famille winpharma", "famille produit", "famille de produit", "classe", "sous-famille"],
  universe: ["univers", "segment", "groupe", "famille principale", "grande famille"],
  purchase_price_ht: ["pa ht", "prix achat", "prix d'achat", "pa net", "pamp", "prix achat ht", "pa", "pu achat", "pa net ht", "prix achat net", "paht", "px achat", "prix d'achat ht", "pa remise", "prix achat remise", "cout unitaire", "pump", "pa moyen"],
  sale_price_ttc: ["pv ttc", "prix vente", "prix de vente", "pvp", "prix public", "pv", "prix ttc", "pvttc", "pu vente ttc", "prix public ttc", "pp ttc", "ppttc", "px vente", "px vente ttc", "prix de vente ttc", "prix vente ttc", "pu ttc"],
  vat_rate: ["tva", "taux tva", "taux de tva", "tx tva", "% tva"],
  stock: ["stock", "qte stock", "quantite stock", "stock actuel", "qte en stock", "stock reel", "stock physique", "stk", "en stock", "quantite en stock"],
  qty_sold: ["qte vendue", "quantite vendue", "ventes", "qte vendues", "nb ventes", "quantite", "qte", "unites vendues", "quantites vendues", "qte vend", "nb boites", "boites vendues", "unites", "vtes", "ventes qte", "nombre de ventes", "qte facturee"],
  revenue_ht: ["ca ht", "chiffre d'affaires", "ca", "ca net ht", "montant ht", "ca ht net", "total ht", "chiffre d'affaires ht", "ca total ht", "ventes ht", "montant vente ht"],
  margin_ht: ["marge ht", "marge", "marge brute", "marge brute ht", "mb ht", "marge totale", "marge en valeur"],
  month: ["mois", "periode", "date", "date vente", "annee mois", "date de vente", "jour", "date facture", "mois de vente"],
};

export const norm = (s: string) => s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[._]/g, " ").replace(/\s+/g, " ").trim();

// colonnes trompeuses : taux, coefficients, évolutions, mini/maxi, dates qui ne sont pas des dates de vente
const excluded = (k: FieldKey, h: string) =>
  (k !== "vat_rate" && /\btaux\b|%|\bcoef|\bevol|progression|\bn-1\b|\bn 1\b|moyenne/.test(h)) ||
  (k === "stock" && /\bmini|\bmaxi|\bmin\b|\bmax\b|alerte|commande/.test(h)) ||
  (k === "month" && /peremption|derniere|dernier|creation|modif|commande|reception/.test(h)) ||
  (k === "qty_sold" && /stock|commande|\bmini|\bmaxi|colis|conditionnement/.test(h));

export function guessMapping(headers: string[]): Partial<Record<FieldKey, number>> {
  const m: Partial<Record<FieldKey, number>> = {};
  const used = new Set<number>();
  // passe 1 : égalité exacte ; passe 2 : inclusion
  for (const pass of [0, 1]) {
    for (const k of Object.keys(SYN) as FieldKey[]) {
      if (m[k] !== undefined) continue;
      const idx = headers.findIndex((h, i) => !used.has(i) && !excluded(k, norm(h)) && SYN[k].some((s) => (pass === 0 ? norm(h) === s : norm(h).includes(s) && s.length > 2)));
      if (idx >= 0) { m[k] = idx; used.add(idx); }
    }
  }
  return m;
}

export function frNumber(v: string | undefined): number | null {
  if (v === undefined || v === null) return null;
  let t = String(v).replace(/[\s\u00a0\u202f€%]/g, "");
  if (t === "" || t === "-") return null;
  let neg = false;
  if (/^\(.*\)$/.test(t)) { neg = true; t = t.slice(1, -1); }
  if (/-$/.test(t)) { neg = true; t = t.slice(0, -1); }
  // 1.234,56 ou 1,234.56 ou 1234,56
  if (t.includes(",") && t.includes(".")) t = t.lastIndexOf(",") > t.lastIndexOf(".") ? t.replace(/\./g, "").replace(",", ".") : t.replace(/,/g, "");
  else if (t.includes(",")) t = (t.match(/,/g)!.length > 1 ? t.replace(/,/g, "") : t.replace(",", "."));
  else if ((t.match(/\./g) || []).length > 1) t = t.replace(/\./g, "");
  const x = Number(t);
  return Number.isFinite(x) ? (neg ? -Math.abs(x) : x) : null;
}

// Code CIP/EAN propre : retire apostrophe, espaces, « .0 » final ; null si Excel l'a abîmé (notation scientifique)
export function cleanCode(v: string | undefined): string | null {
  if (!v) return null;
  let t = String(v).trim().replace(/^'/, "").replace(/[\s\u00a0]/g, "");
  if (/^\d+(\.|,)0+$/.test(t)) t = t.replace(/[.,]0+$/, "");
  if (/^\d[.,]?\d*e\+\d+$/i.test(t)) return null;
  return t || null;
}

const MOIS: Record<string, number> = { jan: 1, fev: 2, feb: 2, mar: 3, avr: 4, apr: 4, mai: 5, may: 5, juin: 6, jun: 6, juil: 7, jul: 7, aou: 8, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 };
const monthName = (w: string) => {
  const n = norm(w).replace(/[^a-z]/g, "");
  if (n.startsWith("juin") || n === "jun") return 6;
  if (n.startsWith("juil") || n === "jul") return 7;
  const k = Object.keys(MOIS).find((x) => n.startsWith(x));
  return k && n.length >= 3 ? MOIS[k] : null;
};

// Mois (AAAA-MM-01) à partir d'une date ou d'un libellé : 2026-01, 01/2026, 15/01/2026, janv. 2026, janvier-26, 202601, 01.2026…
export function parseMonth(v: string | undefined): string | null {
  if (!v) return null;
  const t = String(v).trim();
  const f = (y: string | number, m: string | number) => {
    let Y = Number(y), M = Number(m);
    if (Y < 100) Y += 2000;
    return M >= 1 && M <= 12 && Y >= 2000 && Y <= 2100 ? `${Y}-${String(M).padStart(2, "0")}-01` : null;
  };
  let m = t.match(/^(\d{4})[-/. ](\d{1,2})(?:[-/. ]\d{1,2})?(?:[ T].*)?$/);
  if (m) return f(m[1], m[2]);
  m = t.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})(?:[ T].*)?$/); // jj/mm/aaaa
  if (m) return f(m[3], m[2]);
  m = t.match(/^(\d{1,2})[-/. ](\d{4})$/); // mm/aaaa
  if (m) return f(m[2], m[1]);
  m = t.match(/^(20\d\d)(0[1-9]|1[0-2])$/); // 202601
  if (m) return f(m[1], m[2]);
  m = t.match(/^([A-Za-zÀ-ÿ.]+)[\s\-/.']*(\d{2}|\d{4})$/); // janv. 2026, janvier-26
  if (m) { const mo = monthName(m[1]); if (mo) return f(m[2], mo); }
  m = t.match(/^(\d{2}|\d{4})[\s\-/.]+([A-Za-zÀ-ÿ.]+)$/); // 2026 janv.
  if (m) { const mo = monthName(m[2]); if (mo) return f(m[1], mo); }
  return null;
}

export function toMonth(v: string | undefined, fallback: string): string {
  return parseMonth(v) ?? fallback;
}

// Colonnes de ventes mensuelles (« Janv. 2026 », « 2026-02 », « Ventes 03/2026 »…) : export en tableau croisé
export function monthColumns(headers: string[]): { i: number; month: string }[] {
  const out: { i: number; month: string }[] = [];
  headers.forEach((h, i) => {
    const t = String(h ?? "").replace(/^(ventes?|qte|quantit[ée]s?|vte?s?)\s*/i, "").trim();
    const m = parseMonth(t);
    if (m) out.push({ i, month: m });
  });
  return out.length >= 2 ? out : [];
}
