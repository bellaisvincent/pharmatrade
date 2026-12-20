import type { Db } from "./index";
import realPlan from "./plan-voie-romaine.json";

// Données de démonstration (fictives) : 2 pharmacies, ~90 produits, 24 mois de ventes,
// un plan d'occupation au sol, un plan commercial 2027 et des opérations TG / bacs.

function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

export function ean13(base12: string) {
  const d = base12.split("").map(Number);
  const sum = d.reduce((a, n, i) => a + n * (i % 2 ? 3 : 1), 0);
  return base12 + ((10 - (sum % 10)) % 10);
}

const UNIVERSES: [string, string][] = [
  ["Dermatologie", "#0ea5e9"],
  ["Hygiène corps & cheveux", "#14b8a6"],
  ["Bébé / Maman", "#f472b6"],
  ["Santé naturelle", "#65a30d"],
  ["Micronutrition", "#f59e0b"],
  ["Premiers soins", "#ef4444"],
  ["Bucco-dentaire", "#06b6d4"],
  ["Ortho & Mobilité", "#64748b"],
  ["Minceur Nutrition", "#a855f7"],
  ["Phyto & Aroma", "#16a34a"],
  ["Conseil OTC", "#2563eb"],
];

// [famille, univers]
const FAMILIES: [string, string][] = [
  ["Soins visage", "Dermatologie"],
  ["Peaux sèches & atopiques", "Dermatologie"],
  ["Solaires", "Dermatologie"],
  ["Capillaires", "Hygiène corps & cheveux"],
  ["Hygiène corps", "Hygiène corps & cheveux"],
  ["Soins bébé", "Bébé / Maman"],
  ["Laits infantiles", "Bébé / Maman"],
  ["Immunité", "Santé naturelle"],
  ["Sommeil & stress", "Santé naturelle"],
  ["Vitamines & minéraux", "Micronutrition"],
  ["Probiotiques", "Micronutrition"],
  ["Pansements", "Premiers soins"],
  ["Antiseptiques", "Premiers soins"],
  ["Soins dentaires", "Bucco-dentaire"],
  ["Contention & maintien", "Ortho & Mobilité"],
  ["Minceur", "Minceur Nutrition"],
  ["Huiles essentielles", "Phyto & Aroma"],
  ["Douleur & fièvre", "Conseil OTC"],
  ["ORL", "Conseil OTC"],
];

// [marque, laboratoire, prioritaire]
const BRANDS: [string, string, boolean][] = [
  ["La Roche-Posay", "L'Oréal Dermatological Beauty", true],
  ["Avène", "Pierre Fabre", true],
  ["Bioderma", "NAOS", false],
  ["Uriage", "Uriage", false],
  ["Nuxe", "Nuxe", false],
  ["Mustela", "Expanscience", true],
  ["Klorane", "Pierre Fabre", false],
  ["Ducray", "Pierre Fabre", false],
  ["Arkopharma", "Arkopharma", true],
  ["Pileje", "Pileje", false],
  ["Santé Verte", "Santé Verte", false],
  ["Solgar", "Solgar", false],
  ["Elgydium", "Pierre Fabre", false],
  ["Gum", "Sunstar", false],
  ["Puressentiel", "Puressentiel", false],
  ["Urgo", "Urgo", false],
  ["Mercurochrome", "Mercurochrome", false],
  ["Physiomer", "Omega Pharma", false],
  ["Thuasne", "Thuasne", false],
  ["Gallia", "Danone", false],
  ["Dodie", "Dodie", false],
  ["Upsa", "Upsa", false],
  ["XLS Medical", "Perrigo", false],
];

// [nom, marque, famille, PA HT, PV TTC, TVA, ventes mensuelles moyennes]
const PRODUCTS: [string, string, string, number, number, number, number][] = [
  ["Effaclar Gel moussant 400ml", "La Roche-Posay", "Soins visage", 8.9, 17.9, 20, 42],
  ["Effaclar Duo+M 40ml", "La Roche-Posay", "Soins visage", 9.8, 19.9, 20, 38],
  ["Lipikar Baume AP+M 400ml", "La Roche-Posay", "Peaux sèches & atopiques", 11.2, 22.5, 20, 46],
  ["Cicaplast Baume B5+ 40ml", "La Roche-Posay", "Peaux sèches & atopiques", 5.1, 10.9, 20, 70],
  ["Anthelios UVMune 400 SPF50+ 50ml", "La Roche-Posay", "Solaires", 10.4, 21.9, 20, 30],
  ["Toleriane Sensitive 40ml", "La Roche-Posay", "Soins visage", 8.2, 16.9, 20, 25],
  ["Cicalfate+ crème 40ml", "Avène", "Peaux sèches & atopiques", 5.0, 10.5, 20, 64],
  ["XeraCalm A.D Baume 400ml", "Avène", "Peaux sèches & atopiques", 11.0, 22.9, 20, 34],
  ["Eau thermale spray 300ml", "Avène", "Soins visage", 4.6, 10.2, 20, 55],
  ["Cleanance Gel nettoyant 400ml", "Avène", "Soins visage", 7.4, 15.5, 20, 28],
  ["Solaire Fluide SPF50+ 50ml", "Avène", "Solaires", 9.6, 19.9, 20, 26],
  ["Sensibio H2O 500ml", "Bioderma", "Soins visage", 6.9, 15.9, 20, 60],
  ["Atoderm Huile de douche 1L", "Bioderma", "Peaux sèches & atopiques", 7.8, 16.5, 20, 33],
  ["Photoderm Max SPF50+ 40ml", "Bioderma", "Solaires", 8.1, 17.2, 20, 22],
  ["Xémose Crème 400ml", "Uriage", "Peaux sèches & atopiques", 9.1, 18.9, 20, 18],
  ["Eau thermale Uriage 300ml", "Uriage", "Soins visage", 4.2, 9.5, 20, 30],
  ["Huile Prodigieuse 100ml", "Nuxe", "Soins visage", 12.8, 29.9, 20, 24],
  ["Rêve de Miel Stick lèvres", "Nuxe", "Soins visage", 3.2, 7.9, 20, 45],
  ["Hydra Bébé Crème visage 40ml", "Mustela", "Soins bébé", 5.6, 11.9, 20, 28],
  ["Gel lavant doux 500ml", "Mustela", "Soins bébé", 6.1, 12.9, 20, 36],
  ["Liniment oléo-calcaire 400ml", "Mustela", "Soins bébé", 4.9, 10.5, 20, 40],
  ["Stelatopia Crème émolliente 200ml", "Mustela", "Soins bébé", 8.4, 17.5, 20, 20],
  ["Shampooing à l'avoine 400ml", "Klorane", "Capillaires", 4.4, 9.9, 20, 38],
  ["Shampooing sec à l'ortie 150ml", "Klorane", "Capillaires", 4.1, 9.2, 20, 44],
  ["Anaphase+ Shampooing 400ml", "Ducray", "Capillaires", 7.2, 15.9, 20, 22],
  ["Kelual DS Shampooing 100ml", "Ducray", "Capillaires", 5.6, 12.4, 20, 18],
  ["Azinc Forme & Vitalité 120 gél.", "Arkopharma", "Vitamines & minéraux", 7.9, 17.9, 5.5, 34],
  ["Arkogélules Echinacée 45 gél.", "Arkopharma", "Immunité", 3.9, 8.9, 5.5, 30],
  ["Arkoroyal Gelée royale 150mg", "Arkopharma", "Immunité", 6.5, 14.5, 5.5, 26],
  ["Arkogélules Valériane", "Arkopharma", "Sommeil & stress", 3.8, 8.7, 5.5, 22],
  ["Lactibiane Référence 30 gél.", "Pileje", "Probiotiques", 10.2, 23.5, 5.5, 30],
  ["Magdyn 120 gél.", "Pileje", "Vitamines & minéraux", 8.8, 19.9, 5.5, 18],
  ["Lactibiane Imedia 30 gél.", "Pileje", "Immunité", 9.4, 21.5, 5.5, 20],
  ["Magnésium 300+ 80 cp", "Santé Verte", "Vitamines & minéraux", 6.2, 14.9, 5.5, 40],
  ["Vitamine D3 1000 UI", "Santé Verte", "Vitamines & minéraux", 4.1, 9.9, 5.5, 36],
  ["Somniphyt 30 cp", "Santé Verte", "Sommeil & stress", 5.9, 13.5, 5.5, 24],
  ["Vitamine C 1000mg 100 cp", "Solgar", "Immunité", 9.8, 22.9, 5.5, 16],
  ["Omega 3 950mg 50 caps", "Solgar", "Vitamines & minéraux", 12.1, 27.5, 5.5, 14],
  ["Dentifrice Sensibilité 75ml", "Elgydium", "Soins dentaires", 2.1, 4.9, 20, 62],
  ["Brosse à dents Clinic 15/100", "Elgydium", "Soins dentaires", 1.6, 3.9, 20, 70],
  ["Bain de bouche Paroex 300ml", "Gum", "Soins dentaires", 3.4, 7.6, 20, 32],
  ["Brossettes Trav-ler x6", "Gum", "Soins dentaires", 3.1, 6.9, 20, 40],
  ["Spray assainissant 39 HE 200ml", "Puressentiel", "Huiles essentielles", 7.5, 16.9, 20, 34],
  ["Huile essentielle Ravintsara 10ml", "Puressentiel", "Huiles essentielles", 2.9, 6.9, 20, 28],
  ["Respiratoire Inhaleur", "Puressentiel", "Huiles essentielles", 2.7, 6.5, 20, 26],
  ["Urgo Pansements assortis x40", "Urgo", "Pansements", 2.3, 5.4, 20, 48],
  ["Urgo Filmogel ampoules", "Urgo", "Pansements", 3.1, 7.2, 20, 28],
  ["Mercurochrome Sérum physiologique x40", "Mercurochrome", "Antiseptiques", 1.9, 4.5, 5.5, 55],
  ["Mercurochrome Spray antiseptique", "Mercurochrome", "Antiseptiques", 2.6, 5.9, 10, 34],
  ["Physiomer Spray nasal enfant 115ml", "Physiomer", "ORL", 5.2, 11.5, 20, 40],
  ["Physiomer Hypertonique 135ml", "Physiomer", "ORL", 5.0, 11.2, 20, 34],
  ["Genouillère Ligaflex", "Thuasne", "Contention & maintien", 18.5, 39.9, 20, 6],
  ["Chevillère Malleo Dynastab", "Thuasne", "Contention & maintien", 21.0, 45.0, 20, 5],
  ["Gallia Calisma 1 800g", "Gallia", "Laits infantiles", 15.2, 24.9, 5.5, 30],
  ["Gallia Bébé Expert AR 800g", "Gallia", "Laits infantiles", 15.9, 25.9, 5.5, 22],
  ["Dodie Biberon 3en1 270ml", "Dodie", "Soins bébé", 5.1, 11.9, 20, 18],
  ["Dodie Sucette Physio 0-2 mois", "Dodie", "Soins bébé", 3.0, 7.2, 20, 26],
  ["Dafalgan 1g 8 cp", "Upsa", "Douleur & fièvre", 1.1, 2.18, 2.1, 160],
  ["Efferalgan 500mg 16 cp", "Upsa", "Douleur & fièvre", 1.0, 1.95, 2.1, 120],
  ["Fervex adulte 8 sachets", "Upsa", "ORL", 3.0, 6.9, 10, 46],
  ["XLS Medical Capteur de graisses 180 cp", "XLS Medical", "Minceur", 26.0, 54.9, 20, 8],
  ["XLS Medical Ultra 5 Sticks", "XLS Medical", "Minceur", 17.5, 37.9, 20, 6],
  ["Arkopharma Thé vert 45 gél.", "Arkopharma", "Minceur", 3.9, 8.9, 5.5, 12],
  ["Bioderma Cicabio crème 40ml", "Bioderma", "Peaux sèches & atopiques", 4.8, 9.9, 20, 30],
  ["Avène Coffret Noël Hydrance", "Avène", "Soins visage", 13.5, 27.9, 20, 4],
  ["Nuxe Coffret Prodigieux", "Nuxe", "Soins visage", 16.0, 35.9, 20, 3],
  ["Mustela Coffret Naissance", "Mustela", "Soins bébé", 12.0, 25.9, 20, 3],
  ["Urgo Stop Bouton de fièvre", "Urgo", "Pansements", 4.6, 9.9, 20, 14],
  ["Santé Verte Fer + Vit. C", "Santé Verte", "Vitamines & minéraux", 4.6, 10.9, 5.5, 14],
  ["Pileje Ergyphilus Plus 30 gél.", "Pileje", "Probiotiques", 11.2, 26.5, 5.5, 12],
];

// Saisonnalité par univers (indice multiplicatif par mois, janvier = 0).
const SEASON: Record<string, number[]> = {
  Immunité: [1.6, 1.5, 1.1, 0.8, 0.6, 0.5, 0.5, 0.5, 0.8, 1.2, 1.5, 1.6],
  ORL: [1.7, 1.5, 1.1, 0.8, 0.6, 0.5, 0.4, 0.5, 0.8, 1.2, 1.5, 1.7],
  Solaires: [0.1, 0.1, 0.3, 0.7, 1.4, 2.4, 2.8, 2.2, 0.8, 0.2, 0.1, 0.1],
  Minceur: [1.3, 1.2, 1.4, 1.6, 1.6, 1.3, 0.8, 0.6, 1.0, 0.8, 0.6, 0.5],
  "Peaux sèches & atopiques": [1.4, 1.3, 1.0, 0.8, 0.7, 0.6, 0.6, 0.7, 0.9, 1.1, 1.3, 1.4],
  "Soins visage": [1, 1, 1, 1, 1, 0.9, 0.8, 0.8, 1, 1, 1.1, 1.6],
};

export async function seedDemo(db: Db) {
  await db.transaction(async (tx) => {
    const [ph1] = await tx.query<{ id: number }>(
      "insert into pharmacies(name, city, sales_area_m2) values ($1,$2,$3) returning id",
      ["Pharmacie de la Voie Romaine", "Démo", 120]
    );
    const [ph2] = await tx.query<{ id: number }>(
      "insert into pharmacies(name, city, sales_area_m2) values ($1,$2,$3) returning id",
      ["Pharmacie du Centre (démo)", "Démo", 85]
    );
    const [u] = await tx.query<{ id: number }>(
      "insert into app_users(name, email) values ($1,$2) returning id",
      ["Titulaire (démo)", "titulaire@demo.pharmatrade.fr"]
    );
    await tx.query("insert into memberships(user_id, pharmacy_id, role) values ($1,$2,'titulaire'),($1,$3,'titulaire')", [
      u.id,
      ph1.id,
      ph2.id,
    ]);

    for (const [i, ph] of [ph1, ph2].entries()) {
      await seedPharmacy(tx, ph.id, i === 0 ? 1 : 0.7, i === 0 ? 42 : 7, i === 0);
    }
  });
}

async function seedPharmacy(tx: Db, pid: number, scale: number, seed: number, useRealPlan = false) {
  const rand = rng(seed);
  const uni: Record<string, number> = {};
  for (const [name, color] of UNIVERSES) {
    const [r] = await tx.query<{ id: number }>(
      "insert into universes(pharmacy_id,name,color) values ($1,$2,$3) returning id",
      [pid, name, color]
    );
    uni[name] = r.id;
  }
  const fam: Record<string, { id: number; uni: string }> = {};
  for (const [name, u] of FAMILIES) {
    const [r] = await tx.query<{ id: number }>(
      "insert into families(pharmacy_id,universe_id,name) values ($1,$2,$3) returning id",
      [pid, uni[u], name]
    );
    fam[name] = { id: r.id, uni: u };
  }
  const brand: Record<string, number> = {};
  for (const [name, lab, prio] of BRANDS) {
    const [r] = await tx.query<{ id: number }>(
      "insert into brands(pharmacy_id,name,laboratory,priority) values ($1,$2,$3,$4) returning id",
      [pid, name, lab, prio]
    );
    brand[name] = r.id;
  }

  const prodIds: Record<string, number> = {};
  const months: string[] = [];
  for (let y = 2025; y <= 2026; y++) for (let m = 1; m <= 12; m++) months.push(`${y}-${String(m).padStart(2, "0")}-01`);
  const salesRows: unknown[][] = [];

  for (const [idx, [name, b, f, pa, pv, tva, avg]] of PRODUCTS.entries()) {
    const ean = ean13("340093" + String(100000 + idx * 137).slice(-6));
    const [r] = await tx.query<{ id: number }>(
      `insert into products(pharmacy_id,ean,reference,name,brand_id,family_id,universe_id,purchase_price_ht,sale_price_ttc,vat_rate,stock)
       values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) returning id`,
      [pid, ean, "REF" + (1000 + idx), name, brand[b], fam[f].id, uni[fam[f].uni], pa, pv, tva, Math.round(avg * (0.5 + rand() * 1.5) * scale * (idx % 9 === 4 ? 6 : 1))]
    );
    prodIds[name] = r.id;
    const season = SEASON[f] ?? SEASON[fam[f].uni] ?? new Array(12).fill(1);
    const isCoffret = name.includes("Coffret");
    for (const mo of months) {
      const m = Number(mo.slice(5, 7)) - 1;
      const growth = mo.startsWith("2026") ? 1.06 : 1;
      let q = avg * scale * season[m] * growth * (0.8 + rand() * 0.4);
      if (isCoffret) q = m === 11 ? avg * 12 * scale : m === 10 ? avg * 3 * scale : 0;
      if (mo > "2026-12-01") continue;
      if (mo === "2026-12-01") q = q * 0.65; // mois en cours, partiel
      const qty = Math.max(0, Math.round(q));
      const pvht = pv / (1 + tva / 100);
      const rev = +(qty * pvht).toFixed(2);
      const mar = +(qty * (pvht - pa)).toFixed(2);
      salesRows.push([pid, r.id, mo, qty, rev, mar]);
    }
  }
  // insertion des ventes par lots
  for (let i = 0; i < salesRows.length; i += 200) {
    const chunk = salesRows.slice(i, i + 200);
    const values = chunk.map((_, j) => `($${j * 6 + 1},$${j * 6 + 2},$${j * 6 + 3},$${j * 6 + 4},$${j * 6 + 5},$${j * 6 + 6})`).join(",");
    await tx.query(`insert into sales(pharmacy_id,product_id,month,quantity,revenue_ht,margin_ht) values ${values}`, chunk.flat());
  }

  // ---- Plan d'occupation au sol (cm).
  const el = async (kind: string, label: string, x: number, y: number, w: number, h: number, u?: string, extra: Record<string, unknown> = {}) => {
    const [r] = await tx.query<{ id: number }>(
      `insert into plan_elements(pharmacy_id,kind,label,x_cm,y_cm,width_cm,height_cm,universe_id,shelves,points,rotation)
       values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10::text::jsonb,$11) returning id`,
      [pid, kind, label, x, y, w, h, u ? uni[u] : null, extra.shelves ?? (kind === "lineaire_mural" || kind === "gondole" ? 5 : 3), extra.points ? JSON.stringify(extra.points) : null, extra.rotation ?? 0]
    );
    return r.id;
  };
  const tgIds: number[] = [];
  let tg5 = 0, bac1 = 0, bac2 = 0;
  if (useRealPlan) {
    // Plan réel de la pharmacie (relevé DXF) ; mobilier repris de la capture du plan corrigé par Vincent.
    await tx.query("insert into floor_plans(pharmacy_id,width_cm,height_cm,outline,bg_lines) values ($1,$2,$3,$4::text::jsonb,$5::text::jsonb)", [
      pid, realPlan.width_cm, realPlan.height_cm, JSON.stringify(realPlan.outline), JSON.stringify(realPlan.bg_lines),
    ]);
    await tx.query("update pharmacies set sales_area_m2=88.61 where id=$1", [pid]);
    // Mobilier relevé sur le plan de Vincent (capture du 20/12/2026) : linéaires, comptoirs, 2 TG, 11 bacs.
    await el("lineaire_mural", "Bébé / Maman", 123, -34, 400, 44, "Bébé / Maman");
    await el("lineaire_mural", "Couches", 523, 5, 61, 123, "Bébé / Maman");
    await el("lineaire_mural", "Hygiène dentaire", 517, 187, 52, 286, "Bucco-dentaire");
    await el("lineaire_mural", "Dermato", 517, 482, 284, 45, "Dermatologie");
    await el("lineaire_mural", "Santé naturelle", 828, 494, 247, 47, "Santé naturelle", { rotation: 39 });
    await el("lineaire_mural", "Vitamines", 939, 824, 144, 47, "Micronutrition", { rotation: -74 });
    await el("lineaire_mural", "Petits prix", 888, 960, 138, 42, "Hygiène corps & cheveux", { rotation: -69 });
    await el("lineaire_mural", "Déodorants", -19, 305, 33, 134, "Hygiène corps & cheveux");
    await el("lineaire_mural", "Préservatifs", -13, 141, 34, 136, "Premiers soins");
    await el("lineaire_mural", "MKL", 97, 716, 195, 45, "Ortho & Mobilité");
    await el("lineaire_mural", "Ordonnances / Conseil", 75, 833, 469, 62, "Conseil OTC", { rotation: 45 });
    await el("lineaire_mural", "Ordonnances / Conseil", 397, 1170, 229, 62, "Conseil OTC", { rotation: 13 });
    await el("lineaire_mural", "Ordonnances / Conseil", 644, 1202, 230, 59, "Conseil OTC", { rotation: 6 });
    await el("gondole", "Mat. médical", 384, 723, 106, 62, "Ortho & Mobilité");
    await el("espace", "Comptoir", 112, 187, 92, 169, undefined);
    await el("espace", "Comptoir", 274, 882, 176, 74, undefined, { rotation: 31 });
    await el("espace", "Comptoir", 439, 1029, 176, 74, undefined, { rotation: 22 });
    await el("espace", "Comptoir", 671, 1096, 176, 73, undefined, { rotation: 4 });
    await el("espace", "Mobilier", 722, 735, 38, 42, undefined);
    await el("entree", "Entrée", 95, 588, 197, 127, undefined);
    tgIds.push(await el("tg", "TG 1", 617, 1079, 44, 39, undefined, { shelves: 3 }));
    tg5 = await el("tg", "TG 5", 1084, 1034, 117, 53, undefined, { shelves: 3 });
    bac1 = await el("bac", "Bac 1", 339, 386, 49, 53, undefined);
    bac2 = await el("bac", "Bac 2", 339, 449, 49, 53, undefined);
    await el("bac", "Bac 3", 498, 682, 53, 53, undefined);
    await el("bac", "Bac 4", 553, 682, 53, 53, undefined);
    await el("bac", "Bac 5", 610, 682, 53, 53, undefined);
    await el("bac", "Bac 6", 666, 682, 53, 53, undefined);
    await el("bac", "Bac 7", 722, 682, 51, 53, undefined);
    await el("bac", "Bac 8", 497, 767, 55, 55, undefined);
    await el("bac", "Bac 9", 555, 767, 49, 55, undefined);
    await el("bac", "Bac 10", 606, 767, 52, 55, undefined);
    await el("bac", "Bac 11", 659, 767, 53, 55, undefined);
  } else {
  await tx.query("insert into floor_plans(pharmacy_id,width_cm,height_cm) values ($1,1400,900)", [pid]);
  // Linéaires muraux du fond
  await el("lineaire_mural", "Dermatologie", 200, 0, 170, 55, "Dermatologie");
  await el("lineaire_mural", "Hygiène Corps & Cheveux", 375, 0, 170, 55, "Hygiène corps & cheveux");
  await el("lineaire_mural", "Bébé / Maman", 550, 0, 170, 55, "Bébé / Maman");
  await el("lineaire_mural", "Santé naturelle", 725, 0, 170, 55, "Santé naturelle");
  // Mur gauche
  await el("lineaire_mural", "Bucco-dentaire", 0, 120, 55, 140, "Bucco-dentaire");
  await el("lineaire_mural", "Ortho & Mobilité", 0, 270, 55, 140, "Ortho & Mobilité");
  await el("lineaire_mural", "Minceur Nutrition", 0, 420, 55, 140, "Minceur Nutrition");
  await el("lineaire_mural", "Phyto & Aroma", 0, 570, 55, 140, "Phyto & Aroma");
  // Mur droit
  await el("lineaire_mural", "Micronutrition", 1345, 260, 55, 150, "Micronutrition");
  await el("lineaire_mural", "Premiers soins", 1345, 420, 55, 120, "Premiers soins");
  // Comptoir et espaces
  await el("comptoir", "Ordonnances / Conseil", 1000, 90, 300, 90, "Conseil OTC");
  await el("espace", "Espace confidentialité", 1130, 600, 270, 300);
  await el("entree", "Entrée", 600, 870, 200, 30);
  // Gondoles centrales + TG
  const gx = [270, 470, 670, 870];
  const gondUni = ["Santé naturelle", "Dermatologie", "Bébé / Maman", "Micronutrition"];
  for (let i = 0; i < 4; i++) {
    await el("gondole", `Gondole ${i + 1}`, gx[i] + 5, 220, 100, 220, gondUni[i]);
    tgIds.push(await el("tg", `TG ${i + 1}`, gx[i], 445, 110, 95, gondUni[i], { shelves: 4 }));
  }
  tg5 = await el("tg", "TG 5", 1000, 185, 130, 70, "Conseil OTC", { shelves: 3 }); // TG comptoir
  bac1 = await el("bac", "Bac 1", 320, 630, 120, 85);
  bac2 = await el("bac", "Bac 2", 740, 630, 120, 85);
  await el("circulation", "Circuit client", 0, 0, 0, 0, undefined, {
    points: [640, 840, 460, 770, 190, 740, 160, 220, 260, 140, 920, 140, 980, 290, 1080, 380, 1080, 560, 990, 760, 860, 790],
  });

  }

  // ---- Plan commercial, objectifs, opérations
  await tx.query("insert into commercial_plans(pharmacy_id,year,strategy,tg_per_month,bacs_per_month) values ($1,2026,'equilibree',4,2),($1,2027,'equilibree',4,2)", [pid]);
  const objIds: Record<string, number> = {};
  const objLabels = ["Immunité & ORL hiver", "Peaux sèches hiver", "Minceur printemps", "Minceur & beauté", "Pré-solaire", "Solaire", "Solaire & voyage", "Rentrée bébé & capillaire", "Rentrée immunité", "Immunité automne", "Préparation Noël", "Coffrets & cadeaux"];
  for (const y of [2026, 2027]) {
    for (let m = 1; m <= 12; m++) {
      const [{ rev, mar }] = await tx.query<{ rev: number; mar: number }>(
        "select coalesce(sum(revenue_ht),0)::float as rev, coalesce(sum(margin_ht),0)::float as mar from sales where pharmacy_id=$1 and month=$2",
        [pid, `2025-${String(m).padStart(2, "0")}-01`]
      );
      const factor = y === 2026 ? 1.05 : 1.1;
      const [r] = await tx.query<{ id: number }>(
        `insert into objectives(pharmacy_id,year,month,label,target_revenue_ht,target_margin_ht,promo_budget) values ($1,$2,$3,$4,$5,$6,$7) returning id`,
        [pid, y, m, objLabels[m - 1], Math.round(rev * factor), Math.round(mar * factor), Math.round(rev * 0.06)]
      );
      objIds[`${y}-${m}`] = r.id;
    }
  }

  type Op = {
    kind: string; title: string; theme: string; brand?: string; month: [number, number]; el?: number; disc: number; budget: number; products: string[]; past?: boolean; startDay?: number; endDay?: number; target?: number;
  };
  const ops: Op[] = [
    // Janvier 2027 (la capture de référence)
    { kind: "tg", title: "Immunité & Hiver", theme: "Immunité", brand: "Arkopharma", month: [2027, 1], el: tgIds[0], disc: 20, budget: 450, products: ["Arkogélules Echinacée 45 gél.", "Arkoroyal Gelée royale 150mg", "Lactibiane Imedia 30 gél.", "Fervex adulte 8 sachets", "Vitamine C 1000mg 100 cp"] },
    { kind: "tg", title: "Dermato – Peaux sèches", theme: "Peaux sèches", brand: "La Roche-Posay", month: [2027, 1], el: tgIds[1], disc: 15, budget: 380, products: ["Lipikar Baume AP+M 400ml", "Cicaplast Baume B5+ 40ml", "XeraCalm A.D Baume 400ml", "Cicalfate+ crème 40ml"] },
    { kind: "tg", title: "Bébé & Enfant", theme: "Bébé", brand: "Mustela", month: [2027, 1], el: tgIds[2], disc: 20, budget: 300, products: ["Hydra Bébé Crème visage 40ml", "Gel lavant doux 500ml", "Liniment oléo-calcaire 400ml", "Physiomer Spray nasal enfant 115ml"] },
    { kind: "tg", title: "Forme & Vitalité", theme: "Vitalité", brand: "Santé Verte", month: [2027, 1], el: tgIds[3], disc: 15, budget: 320, products: ["Magnésium 300+ 80 cp", "Vitamine D3 1000 UI", "Azinc Forme & Vitalité 120 gél.", "Omega 3 950mg 50 caps"] },
    { kind: "bac", title: "Petits prix (1 € / 2 €)", theme: "Petits prix", month: [2027, 1], el: bac1, disc: 0, budget: 80, products: ["Brosse à dents Clinic 15/100", "Rêve de Miel Stick lèvres", "Mercurochrome Sérum physiologique x40"] },
    { kind: "destockage", title: "Fin de série -30 %", theme: "Déstockage", month: [2027, 1], el: bac2, disc: 30, budget: 0, products: ["Avène Coffret Noël Hydrance", "Nuxe Coffret Prodigieux", "Mustela Coffret Naissance"] },
    // Février 2027 (prévu)
    { kind: "tg", title: "ORL & Respiration", theme: "ORL", brand: "Puressentiel", month: [2027, 2], el: tgIds[0], disc: 15, budget: 350, products: ["Spray assainissant 39 HE 200ml", "Respiratoire Inhaleur", "Physiomer Hypertonique 135ml"] },
    { kind: "tg", title: "Capillaire anti-chute", theme: "Capillaire", brand: "Ducray", month: [2027, 2], el: tgIds[1], disc: 20, budget: 300, products: ["Anaphase+ Shampooing 400ml", "Kelual DS Shampooing 100ml", "Shampooing à l'avoine 400ml"] },
    { kind: "animation", title: "Journée conseil peau atopique", theme: "Animation", brand: "Avène", month: [2027, 2], disc: 0, budget: 250, products: [], startDay: 12, endDay: 12 },
    // Mars 2027
    { kind: "tg", title: "Minceur printemps", theme: "Minceur", brand: "XLS Medical", month: [2027, 3], el: tgIds[3], disc: 20, budget: 500, products: ["XLS Medical Capteur de graisses 180 cp", "XLS Medical Ultra 5 Sticks", "Arkopharma Thé vert 45 gél."] },
    // Décembre 2026 (en cours)
    { kind: "tg", title: "Coffrets de Noël", theme: "Noël", brand: "Nuxe", month: [2026, 12], el: tgIds[1], disc: 0, budget: 400, products: ["Nuxe Coffret Prodigieux", "Avène Coffret Noël Hydrance", "Mustela Coffret Naissance"] },
    { kind: "tg", title: "Défenses hivernales", theme: "Immunité", brand: "Pileje", month: [2026, 12], el: tgIds[0], disc: 15, budget: 350, products: ["Lactibiane Imedia 30 gél.", "Arkogélules Echinacée 45 gél.", "Vitamine C 1000mg 100 cp"] },
    { kind: "tg", title: "Nez & gorge", theme: "ORL", brand: "Physiomer", month: [2026, 12], el: tgIds[2], disc: 10, budget: 200, products: ["Physiomer Spray nasal enfant 115ml", "Physiomer Hypertonique 135ml", "Fervex adulte 8 sachets"] },
    { kind: "tg", title: "Lèvres & mains", theme: "Hiver", brand: "Nuxe", month: [2026, 12], el: tgIds[3], disc: 15, budget: 180, products: ["Rêve de Miel Stick lèvres", "Cicalfate+ crème 40ml"] },
    { kind: "bac", title: "Petits cadeaux", theme: "Noël", month: [2026, 12], el: bac1, disc: 0, budget: 60, products: ["Rêve de Miel Stick lèvres", "Huile essentielle Ravintsara 10ml"] },
    // Opérations passées 2026 (pour la performance)
    { kind: "tg", title: "Solaire Anthelios", theme: "Solaire", brand: "La Roche-Posay", month: [2026, 6], el: tgIds[1], disc: 15, budget: 450, products: ["Anthelios UVMune 400 SPF50+ 50ml", "Solaire Fluide SPF50+ 50ml", "Photoderm Max SPF50+ 40ml"], past: true },
    { kind: "tg", title: "Minceur été", theme: "Minceur", brand: "XLS Medical", month: [2026, 5], el: tgIds[3], disc: 20, budget: 500, products: ["XLS Medical Capteur de graisses 180 cp", "Arkopharma Thé vert 45 gél."], past: true },
    { kind: "tg", title: "Rentrée immunité", theme: "Immunité", brand: "Arkopharma", month: [2026, 10], el: tgIds[0], disc: 20, budget: 400, products: ["Arkoroyal Gelée royale 150mg", "Arkogélules Echinacée 45 gél.", "Lactibiane Imedia 30 gél."], past: true },
    { kind: "tg", title: "Bébé confort", theme: "Bébé", brand: "Mustela", month: [2026, 9], el: tgIds[2], disc: 15, budget: 300, products: ["Gel lavant doux 500ml", "Liniment oléo-calcaire 400ml", "Stelatopia Crème émolliente 200ml"], past: true },
    { kind: "tg", title: "Sommeil & stress", theme: "Sommeil", brand: "Santé Verte", month: [2026, 11], el: tgIds[3], disc: 15, budget: 280, products: ["Somniphyt 30 cp", "Arkogélules Valériane", "Magnésium 300+ 80 cp"], past: true },
    { kind: "tg", title: "Comptoir douleur", theme: "OTC", brand: "Upsa", month: [2026, 11], el: tg5, disc: 0, budget: 50, products: ["Dafalgan 1g 8 cp", "Efferalgan 500mg 16 cp"], past: true },
  ];

  for (const o of ops) {
    const [y, m] = o.month;
    const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
    const start = `${y}-${String(m).padStart(2, "0")}-${String(o.startDay ?? 1).padStart(2, "0")}`;
    const end = `${y}-${String(m).padStart(2, "0")}-${String(o.endDay ?? last).padStart(2, "0")}`;
    const [r] = await tx.query<{ id: number }>(
      `insert into operations(pharmacy_id,kind,title,theme,brand_id,objective_id,plan_element_id,start_date,end_date,discount_pct,budget,target_revenue_ht,strategy)
       values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,'equilibree') returning id`,
      [pid, o.kind, o.title, o.theme, o.brand ? brand[o.brand] : null, objIds[`${y}-${m}`], o.el ?? null, start, end, o.disc, o.past ? Math.round(o.budget / 4) : o.budget, 0]
    );
    let target = 0;
    for (const pn of o.products) {
      const p = PRODUCTS.find((x) => x[0] === pn)!;
      const qo = Math.max(6, Math.round(p[6] * scale * 0.8));
      const qs = o.past ? Math.round(qo * (0.7 + rand() * 0.5)) : y === 2026 && m === 12 ? Math.round(qo * 0.55) : 0;
      await tx.query(
        "insert into operation_products(operation_id,product_id,qty_ordered,qty_sold) values ($1,$2,$3,$4)",
        [r.id, prodIds[pn], qo, Math.min(qs, qo)]
      );
      target += (qo * p[4] * (1 - o.disc / 100)) / (1 + p[5] / 100);
    }
    await tx.query("update operations set target_revenue_ht=$2 where id=$1", [r.id, Math.round(target)]);
  }
}
