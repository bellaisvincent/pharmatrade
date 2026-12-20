import type { NextRequest } from "next/server";
import { pharmacyId } from "@/lib/session";
import { isDocKey, saveDoc } from "@/lib/modules";

// Sauvegarde automatique des écrans : chaque module envoie son état complet (JSON).
export async function PUT(req: NextRequest, ctx: { params: Promise<{ key: string }> }) {
  const { key } = await ctx.params;
  if (!isDocKey(key)) return Response.json({ error: "Module inconnu." }, { status: 404 });
  const body = await req.text();
  if (body.length > 15_000_000) return Response.json({ error: "Données trop volumineuses." }, { status: 413 });
  try {
    JSON.parse(body);
  } catch {
    return Response.json({ error: "JSON invalide." }, { status: 400 });
  }
  await saveDoc(await pharmacyId(), key, body);
  return Response.json({ ok: true });
}
