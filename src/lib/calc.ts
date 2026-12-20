// Calculs métier officinaux (purs, utilisables côté serveur et client).

export const ht = (ttc: number, vat: number) => ttc / (1 + vat / 100);

export function productMetrics(p: { purchase_price_ht: number; sale_price_ttc: number; vat_rate: number }) {
  const pvht = ht(p.sale_price_ttc, p.vat_rate);
  const marge = pvht - p.purchase_price_ht;
  return {
    pvht,
    margeUnitaire: marge,
    tauxMarge: p.purchase_price_ht > 0 ? marge / p.purchase_price_ht : 0, // marge / PA HT
    tauxMarque: pvht > 0 ? marge / pvht : 0, // marge / PV HT
    coefficient: p.purchase_price_ht > 0 ? p.sale_price_ttc / p.purchase_price_ht : 0,
  };
}

export type OpLine = {
  sale_price_ttc: number;
  vat_rate: number;
  purchase_price_ht: number;
  promo_price_ttc: number | null;
  op_purchase_price_ht: number | null;
  qty_ordered: number;
  qty_sold: number;
};

export function promoPriceTtc(l: OpLine, discountPct: number) {
  return l.promo_price_ttc ?? l.sale_price_ttc * (1 - discountPct / 100);
}

export function operationMetrics(lines: OpLine[], discountPct: number, budget: number) {
  let caPrev = 0, margePrev = 0, caReel = 0, margeReel = 0, qo = 0, qs = 0, achat = 0;
  for (const l of lines) {
    const pvht = ht(promoPriceTtc(l, discountPct), l.vat_rate);
    const pa = l.op_purchase_price_ht ?? l.purchase_price_ht;
    caPrev += l.qty_ordered * pvht;
    margePrev += l.qty_ordered * (pvht - pa);
    caReel += l.qty_sold * pvht;
    margeReel += l.qty_sold * (pvht - pa);
    achat += l.qty_ordered * pa;
    qo += l.qty_ordered;
    qs += l.qty_sold;
  }
  return {
    caPrev, margePrev, caReel, margeReel, achat,
    qtyOrdered: qo, qtySold: qs,
    tauxMarquePrev: caPrev ? margePrev / caPrev : 0,
    tauxEcoulement: qo ? qs / qo : 0,
    rentabiliteNette: margeReel - budget,
    roi: budget > 0 ? (margeReel - budget) / budget : null,
  };
}

export type OpStatus = "a_venir" | "en_cours" | "terminee";
export function opStatus(start: string, end: string, today = todayIso()): OpStatus {
  if (today < start) return "a_venir";
  if (today > end) return "terminee";
  return "en_cours";
}
export const STATUS_LABEL: Record<OpStatus, string> = { a_venir: "À venir", en_cours: "En cours", terminee: "Terminée" };

export function todayIso() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export const OP_KINDS: Record<string, { label: string; color: string; bg: string }> = {
  tg: { label: "TG", color: "#ffffff", bg: "#7e22ce" },
  bac: { label: "Bac", color: "#422006", bg: "#facc15" },
  destockage: { label: "Déstockage", color: "#422006", bg: "#fbbf24" },
  promotion: { label: "Promotion", color: "#ffffff", bg: "#db2777" },
  animation: { label: "Animation", color: "#ffffff", bg: "#0d9488" },
};

export const STRATEGIES: Record<string, { label: string; desc: string; discount: number }> = {
  rentabilite: { label: "Rentabilité", desc: "Priorité aux marques et produits à forte marge, remises limitées.", discount: 10 },
  volume: { label: "Volume", desc: "Priorité aux plus fortes rotations et au trafic, remises plus agressives.", discount: 20 },
  equilibree: { label: "Équilibrée", desc: "Compromis entre marge dégagée, chiffre d'affaires et rotation.", discount: 15 },
};

export const MONTHS = ["Janvier", "Février", "Mars", "Avril", "Mai", "Juin", "Juillet", "Août", "Septembre", "Octobre", "Novembre", "Décembre"];
export const MONTHS_SHORT = ["Janv.", "Févr.", "Mars", "Avr.", "Mai", "Juin", "Juil.", "Août", "Sept.", "Oct.", "Nov.", "Déc."];

export const eur = (n: number, digits = 0) =>
  new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR", maximumFractionDigits: digits, minimumFractionDigits: digits }).format(n || 0);
export const num = (n: number, digits = 0) => new Intl.NumberFormat("fr-FR", { maximumFractionDigits: digits, minimumFractionDigits: digits }).format(n || 0);
export const pct = (n: number, digits = 1) => `${num((n || 0) * 100, digits)} %`;
export const frDate = (iso: string) => new Date(iso + "T00:00:00").toLocaleDateString("fr-FR", { day: "2-digit", month: "short", year: "numeric" });
