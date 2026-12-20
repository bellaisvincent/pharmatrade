import { pharmacyId } from "@/lib/session";
import { catalogue } from "@/lib/modules";

// Catalogue compact pour la recherche des références dans les écrans : [code, désignation, prix TTC, marque]
export async function GET() {
  const rows = await catalogue(await pharmacyId());
  return Response.json(
    rows.map((r) => [r.c, r.n, r.p, r.b ?? ""]),
    { headers: { "cache-control": "private, max-age=60" } }
  );
}
