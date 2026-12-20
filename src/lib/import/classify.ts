// Classement automatique des produits : univers, famille et rayon.
// Ordre de confiance : famille Winpharma reconnue > mots-clés de la désignation > marque / laboratoire.
// Le résultat donne une confiance (0-100) et la raison ; en dessous de 60 le produit est marqué « à vérifier ».

export type Classification = { universe: string; family: string; rayon: string; conf: number; why: string };

type Rule = { kw: string[]; universe: string; family: string; rayon: string };

// Mots-clés recherchés dans la désignation (sans accents, en minuscules). Le premier qui correspond l'emporte.
const RULES: Rule[] = [
  { kw: ["lait 1er age", "lait 2eme age", "lait croissance", "lait infantile", "guigoz", "gallia", "modilac", "nidal"], universe: "Bébé / Maman", family: "Laits infantiles", rayon: "Bébé / Maman" },
  { kw: ["bebe", "nourrisson", "liniment", "change bebe", "mustela", "biberon", "tetine", "couche", "lingette bebe", "grossesse", "allaitement", "vergeture"], universe: "Bébé / Maman", family: "Soins bébé", rayon: "Bébé / Maman" },
  { kw: ["spf", "solaire", "apres-soleil", "apres soleil", "anthelios", "photoderm", "ecran total", "autobronz"], universe: "Dermatologie", family: "Solaires", rayon: "Solaire" },
  { kw: ["dentifrice", "brosse a dents", "brosse dent", "bain de bouche", "fil dentaire", "brossette", "interdentaire", "gencive", "elgydium", "fluocaril", "sensodyne", "parodontax", "meridol", "blanchiment", "appareil dentaire", "polident", "steradent", "fixodent"], universe: "Bucco-dentaire", family: "Soins dentaires", rayon: "Hygiène dentaire" },
  { kw: ["pastille", "gorge", "toux", "sirop", "rhume", "nez bouche", "spray nasal", "nasal", "serum physiologique", "eau de mer", "physiomer", "sterimar", "humex", "fervex", "strepsils", "drill", "lysopaine", "actifed", "vicks", "inhal", "mouche-bebe", "mouche bebe", "rhinite", "sinus"], universe: "Conseil OTC", family: "ORL", rayon: "Voies respiratoires" },
  { kw: ["allerg", "antihistamin", "cetirizine", "loratadine", "zyrtec", "aerius", "pollen"], universe: "Conseil OTC", family: "ORL", rayon: "Voies respiratoires" },
  { kw: ["paracetamol", "ibuprofene", "doliprane", "dafalgan", "efferalgan", "advil", "nurofen", "aspirine", "antalgique", "douleur", "fievre", "migraine", "anti-inflammatoire", "gel chauffant", "voltaren", "flector", "arnica"], universe: "Conseil OTC", family: "Douleur & fièvre", rayon: "Douleur" },
  { kw: ["digest", "transit", "constipation", "diarrhee", "ballonnement", "brulure d'estomac", "gaviscon", "smecta", "charbon", "nausee", "mal des transports", "mercalm"], universe: "Conseil OTC", family: "Digestion", rayon: "Digestion" },
  { kw: ["pansement", "compresse", "sparadrap", "bande", "strip", "ampoule", "steri-strip", "cicatrisant", "biafine", "brulure", "coricide"], universe: "Premiers soins", family: "Pansements", rayon: "Premiers soins" },
  { kw: ["antiseptique", "chlorhexidine", "biseptine", "betadine", "dakin", "mercurochrome", "alcool 70", "eau oxygenee", "hydroalcoolique", "desinfect"], universe: "Premiers soins", family: "Antiseptiques", rayon: "Premiers soins" },
  { kw: ["anti-moustique", "anti moustique", "repulsif", "moustique", "piqure", "insect", "cinq sur cinq", " tique"], universe: "Premiers soins", family: "Anti-moustiques", rayon: "Premiers soins" },
  { kw: ["poux", "lente", "pouxit", "paranix", "anti-poux"], universe: "Hygiène corps & cheveux", family: "Poux", rayon: "Hygiène" },
  { kw: ["shampo", "apres-shampo", "capillaire", "chute de cheveux", "antichute", "anti-chute", "cheveux", "pellicule", "ducray", "klorane", "furterer", "phyto ", "masque capillaire"], universe: "Hygiène corps & cheveux", family: "Capillaires", rayon: "Capillaire" },
  { kw: ["deodorant", " deo ", "anti-transpirant", "antitranspirant", "etiaxil"], universe: "Hygiène corps & cheveux", family: "Déodorants", rayon: "Déodorants" },
  { kw: ["preservatif", "lubrifiant", "durex", "manix", "test de grossesse", "test d'ovulation", "intime", "saforelle", "gyn"], universe: "Hygiène corps & cheveux", family: "Hygiène intime", rayon: "Préservatifs / intime" },
  { kw: ["gel douche", "savon", "pain dermatologique", "huile lavante", "creme lavante", "bain moussant", "coton", "coton-tige", "disque demaquillant", "lingette"], universe: "Hygiène corps & cheveux", family: "Hygiène corps", rayon: "Hygiène" },
  { kw: ["probiotique", "lactibiane", "ultra-levure", "ergyphilus", "flore intestinale"], universe: "Micronutrition", family: "Probiotiques", rayon: "Vitamines" },
  { kw: ["vitamine", "magnesium", "zinc", " fer ", "multivitamine", "berocca", "supradyn", "azinc", "omega 3", "omega-3", "calcium", "vit d", "vitamin", "acerola"], universe: "Micronutrition", family: "Vitamines & minéraux", rayon: "Vitamines" },
  { kw: ["minceur", "brule-graisse", "draineur", "detox", "xls", "satiete", "ventre plat", "substitut de repas"], universe: "Minceur Nutrition", family: "Minceur", rayon: "Santé naturelle" },
  { kw: ["huile essentielle", " he ", "aroma", "puressentiel", "pranarom", "diffuseur", "roll-on"], universe: "Phyto & Aroma", family: "Huiles essentielles", rayon: "Santé naturelle" },
  { kw: ["sommeil", "stress", "melatonine", "euphytose", "valeriane", "passiflore", "relaxation", "anxiete", "spasmine"], universe: "Santé naturelle", family: "Sommeil & stress", rayon: "Santé naturelle" },
  { kw: ["immunite", "echinacee", "propolis", "gelee royale", "defenses", "elderberry", "sureau"], universe: "Santé naturelle", family: "Immunité", rayon: "Santé naturelle" },
  { kw: ["gelule", "arkogelule", "arkopharma", "phyto", "plante", "tisane", "infusion", "bourgeon"], universe: "Santé naturelle", family: "Phytothérapie", rayon: "Santé naturelle" },
  { kw: ["contention", "chaussette", "bas de contention", "genouillere", "chevillere", "attelle", "orthese", "ceinture lombaire", "poignet", "semelle", "canne", "tensiometre", "thermometre"], universe: "Ortho & Mobilité", family: "Contention & maintien", rayon: "Mat. médical" },
  { kw: ["levre", "stick levres", "baume levres", "creme mains", "mains", "cold cream", "pieds", "talons", "ongle", "vernis"], universe: "Dermatologie", family: "Mains, lèvres & pieds", rayon: "Dermato" },
  { kw: ["atopique", "peau seche", "peaux seches", "emollient", "lipikar", "xeracalm", "atoderm", "relipidant", "eczema", "baume corps"], universe: "Dermatologie", family: "Peaux sèches & atopiques", rayon: "Dermato" },
  { kw: ["serum", "creme visage", "anti-age", "antiage", "anti-rides", "contour des yeux", "hydratant", "eau micellaire", "demaquillant", "nettoyant visage", "acne", "imperfection", "fond de teint", "maquillage", "rouge a levres", "mascara", "eau thermale", "creme de jour", "creme de nuit", "masque visage", "gommage"], universe: "Dermatologie", family: "Soins visage", rayon: "Dermato" },
  { kw: ["coffret"], universe: "Dermatologie", family: "Coffrets", rayon: "Dermato" },
];

// Marques et laboratoires dont l'univers principal est connu (confiance plus faible que les mots-clés)
const BRANDS: [string[], string, string, string][] = [
  [["la roche-posay", "avene", "bioderma", "uriage", "vichy", "cerave", "eucerin", "nuxe", "caudalie", "svr", "a-derma", "noreva", "filorga", "lierac", "topicrem", "neutrogena", "embryolisse", "weleda", "vaseline", "nivea"], "Dermatologie", "Soins visage", "Dermato"],
  [["mustela", "dexeryl bebe", "physiolac", "gallia", "guigoz"], "Bébé / Maman", "Soins bébé", "Bébé / Maman"],
  [["pileje", "nutergia", "solgar", "berocca", "supradyn", "forte pharma", "granions", "nutrisante"], "Micronutrition", "Vitamines & minéraux", "Vitamines"],
  [["arkopharma", "arkogelule", "naturactive", "juvamine", "boiron", "lehning", "superdiet"], "Santé naturelle", "Phytothérapie", "Santé naturelle"],
  [["puressentiel", "pranarom", "phytosun"], "Phyto & Aroma", "Huiles essentielles", "Santé naturelle"],
  [["elgydium", "gum", "inava", "sensodyne", "parodontax", "meridol", "fluocaril", "elmex", "colgate"], "Bucco-dentaire", "Soins dentaires", "Hygiène dentaire"],
  [["ducray", "klorane", "rene furterer", "phyto"], "Hygiène corps & cheveux", "Capillaires", "Capillaire"],
  [["thuasne", "sigvaris", "gibaud", "innothera", "donjoy", "omron"], "Ortho & Mobilité", "Contention & maintien", "Mat. médical"],
  [["urgo", "hansaplast", "mercurochrome", "compeed", "biafine"], "Premiers soins", "Pansements", "Premiers soins"],
  [["humex", "strepsils", "drill", "physiomer", "sterimar", "vicks", "actifed", "fervex"], "Conseil OTC", "ORL", "Voies respiratoires"],
  [["durex", "manix", "saforelle"], "Hygiène corps & cheveux", "Hygiène intime", "Préservatifs / intime"],
];

export const norm = (s: string | null | undefined) =>
  String(s ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[-_/]/g, " ")
    .replace(/\s+/g, " ")
    .trim();

// Familles Winpharma (ou autres logiciels) les plus courantes, ramenées aux familles de l'appli
const SOFT_FAMILIES: [string[], string][] = [
  [["dermo", "cosmeto", "visage"], "creme visage"],
  [["solaire"], "solaire"],
  [["bucco", "dentaire", "hygiene bucc"], "dentifrice"],
  [["orl", "respiratoire", "toux", "gorge"], "toux"],
  [["bebe", "puericulture", "infantile"], "bebe"],
  [["capillaire", "cheveux"], "cheveux"],
  [["vitamine", "complement", "micronutrition", "dietetique"], "vitamine"],
  [["phyto", "plante"], "phyto"],
  [["aroma", "huiles essentielles"], "huile essentielle"],
  [["orthopedie", "contention", "maintien", "materiel medical"], "contention"],
  [["pansement", "premiers soins", "petits soins"], "pansement"],
  [["antiseptique"], "antiseptique"],
  [["minceur"], "minceur"],
  [["douleur", "antalgique"], "douleur"],
  [["digestion", "gastro"], "digest"],
  [["hygiene"], "gel douche"],
];

// mots-clés normalisés comme les textes (sans accents, tirets remplacés par des espaces) ; les espaces de bord sont gardés
const NRULES = RULES.map((r) => ({ ...r, kw: r.kw.map((k) => (k.startsWith(" ") ? " " : "") + norm(k) + (k.endsWith(" ") ? " " : "")) }));
const NBRANDS = () => BRANDS.map(([l, u, f, r]) => [l.map((x) => norm(x)), u, f, r] as const);

function byKeywords(text: string): Rule | null {
  const t = " " + text + " ";
  for (const r of NRULES) if (r.kw.some((k) => t.includes(k))) return r;
  return null;
}

export function classify(input: { name?: string | null; brand?: string | null; family?: string | null; universe?: string | null }): Classification | null {
  const name = norm(input.name);
  const brand = norm(input.brand);
  const fam = norm(input.family);

  // 1. Famille fournie par le logiciel : on la traduit si possible
  if (fam) {
    for (const [keys, probe] of SOFT_FAMILIES) {
      if (keys.some((k) => fam.includes(k))) {
        // la désignation précise la famille quand elle reste dans le même univers
        const r = byKeywords(probe);
        if (!r) continue;
        const d = byKeywords(name);
        const best = d && d.universe === r.universe ? d : r;
        return { universe: best.universe, family: best.family, rayon: best.rayon, conf: 90, why: `famille du fichier « ${input.family} »` };
      }
    }
    const own = byKeywords(fam);
    if (own) return { universe: own.universe, family: own.family, rayon: own.rayon, conf: 85, why: `famille du fichier « ${input.family} »` };
  }
  // 2. Mots-clés dans la désignation (complétés par la marque)
  const r = byKeywords(name);
  const b = brand || name;
  const br = NBRANDS().find(([list]) => list.some((x) => b.includes(x)));
  if (r) {
    const agree = br && br[1] === r.universe;
    return { universe: r.universe, family: r.family, rayon: r.rayon, conf: agree ? 92 : br ? 70 : 80, why: agree ? "désignation et marque" : "mots-clés de la désignation" };
  }
  // 3. Marque ou laboratoire seuls
  if (br) return { universe: br[1], family: br[2], rayon: br[3], conf: 55, why: `marque ${input.brand || ""}`.trim() };
  return null;
}

export const UNIVERSE_COLORS: Record<string, string> = {
  Dermatologie: "#0ea5e9",
  "Hygiène corps & cheveux": "#14b8a6",
  "Bébé / Maman": "#f472b6",
  "Santé naturelle": "#65a30d",
  Micronutrition: "#f59e0b",
  "Premiers soins": "#ef4444",
  "Bucco-dentaire": "#06b6d4",
  "Ortho & Mobilité": "#64748b",
  "Minceur Nutrition": "#a855f7",
  "Phyto & Aroma": "#16a34a",
  "Conseil OTC": "#2563eb",
};
