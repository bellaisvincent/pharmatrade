// Supprime la base locale : elle sera recréée avec les données de démonstration au prochain démarrage.
import fs from "node:fs";
import path from "node:path";
const dir = path.join(process.cwd(), "data", "pgdata");
fs.rmSync(dir, { recursive: true, force: true });
console.log("Base locale supprimée. Relancez `npm run dev` pour recréer les données de démonstration.");
