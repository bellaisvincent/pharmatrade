import "server-only";
import fs from "node:fs";
import path from "node:path";
import { getDb } from "@/lib/db";
import { readTable, guessMapping, monthColumns } from "./parse";
import { rememberedMapping } from "./memory";
import { runImport } from "./run";

// Import Winpharma automatique (version installée sur le PC) : tout fichier CSV ou Excel déposé dans le dossier
// « import-auto » (ou IMPORT_DIR) est importé dans la minute, puis rangé dans « traites » (ou « erreurs » avec un .log).
// Pas d'import automatique en ligne (Vercel) : il n'y a pas de dossier partagé.
const g = globalThis as unknown as { __ptAuto?: { dir: string; last?: string } };

export function autoImportDir() {
  return process.env.IMPORT_DIR || path.join(process.cwd(), "import-auto");
}
export function autoImportStatus() {
  return g.__ptAuto ?? null;
}

const README = `Import automatique Pharma Trade
===============================
Déposez ici (ou programmez Winpharma pour y enregistrer) vos exports CSV ou Excel :
liste de produits et/ou statistiques de ventes.

Pharma Trade vérifie ce dossier toutes les minutes tant que l'appli est lancée :
- chaque fichier est importé (colonnes reconnues automatiquement, produits classés automatiquement) ;
- il est ensuite déplacé dans « traites » ;
- en cas de problème, il va dans « erreurs » avec un fichier .log qui explique pourquoi.

Le mois des ventes est pris dans la colonne Mois ou Date si elle existe (les ventes jour par jour
sont additionnées par mois), sinon dans le nom du fichier (par exemple ventes-2027-01.csv),
sinon c'est le mois précédent. Un export avec une colonne par mois (Janv. 2026, Févr. 2026…)
est importé mois par mois.

Si un fichier n'est pas reconnu, importe-le une fois depuis « Catalogue et import » en
corrigeant les colonnes : Pharma Trade retient l'association pour les fichiers suivants.
`;

function monthOf(name: string) {
  const m = name.match(/(20\d\d)[-_. ]?(0[1-9]|1[0-2])/);
  if (m) return `${m[1]}-${m[2]}-01`;
  const d = new Date();
  const p = new Date(d.getFullYear(), d.getMonth() - 1, 1);
  return `${p.getFullYear()}-${String(p.getMonth() + 1).padStart(2, "0")}-01`;
}

function move(from: string, dir: string, name: string) {
  const stamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, "-");
  const to = path.join(dir, `${stamp}_${name}`);
  fs.renameSync(from, to);
  return to;
}

async function tick(dir: string) {
  const files = fs.readdirSync(dir).filter((f) => /\.(csv|txt|xlsx|xls)$/i.test(f) && !/^lisez-moi/i.test(f));
  for (const f of files) {
    const p = path.join(dir, f);
    const st = fs.statSync(p);
    if (!st.isFile() || Date.now() - st.mtimeMs < 10_000) continue; // fichier peut-être encore en cours d'écriture
    try {
      const buf = fs.readFileSync(p);
      const rows = readTable(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength) as ArrayBuffer, f);
      if (rows.length < 2) throw new Error("le fichier ne contient pas de données");
      const db = await getDb();
      const wanted = Number(process.env.IMPORT_PHARMACY_ID) || null;
      const [ph] = await db.query<{ id: number }>("select id from pharmacies where ($1::int is null or id=$1) order by id limit 1", [wanted]);
      if (!ph) throw new Error("aucune pharmacie trouvée");
      const mapping = (await rememberedMapping(ph.id, rows[0])) ?? guessMapping(rows[0]);
      if (mapping.name === undefined && mapping.ean === undefined && mapping.reference === undefined)
        throw new Error("colonnes non reconnues : il faut au moins un code EAN/CIP ou une désignation. Importe ce fichier une fois depuis l'écran Catalogue et import pour associer les colonnes : les suivants seront reconnus.");
      const s = await runImport(ph.id, rows.slice(1), mapping, `auto : ${f}`, monthOf(f), mapping.qty_sold === undefined ? monthColumns(rows[0]) : []);
      move(p, path.join(dir, "traites"), f);
      g.__ptAuto!.last = `${new Date().toLocaleString("fr-FR")} : ${f} importé (${s.created} créés, ${s.updated} mis à jour, ${s.sales} ventes)`;
    } catch (e) {
      const to = move(p, path.join(dir, "erreurs"), f);
      fs.writeFileSync(to + ".log", `Import impossible : ${(e as Error).message}\n`);
      g.__ptAuto!.last = `${new Date().toLocaleString("fr-FR")} : ${f} en erreur (${(e as Error).message})`;
    }
  }
}

export function startAutoImport() {
  if (g.__ptAuto || process.env.VERCEL || process.env.AUTO_IMPORT === "0") return;
  const dir = autoImportDir();
  try {
    fs.mkdirSync(path.join(dir, "traites"), { recursive: true });
    fs.mkdirSync(path.join(dir, "erreurs"), { recursive: true });
    const rd = path.join(dir, "LISEZ-MOI.txt");
    if (!fs.existsSync(rd)) fs.writeFileSync(rd, README);
  } catch {
    return; // dossier impossible à créer (lecture seule) : pas d'import automatique
  }
  g.__ptAuto = { dir };
  let busy = false;
  const run = () => {
    if (busy) return;
    busy = true;
    tick(dir)
      .catch(() => {})
      .finally(() => (busy = false));
  };
  setTimeout(run, 5_000);
  setInterval(run, 60_000).unref?.();
}
