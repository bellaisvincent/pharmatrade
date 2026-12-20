import type { NextRequest } from "next/server";
import { pharmacyId, currentRole } from "@/lib/session";
import { canSave } from "@/lib/roles";
import { isDocKey, saveDoc } from "@/lib/modules";

// Sauvegarde automatique des écrans : chaque module envoie son état complet (JSON).
export async function PUT(req: NextRequest, ctx: { params: Promise<{ key: string }> }) {
  const { key } = await ctx.params;
  if (!isDocKey(key)) return Response.json({ error: "Module inconnu." }, { status: 404 });
  if (!canSave(await currentRole(), key)) return Response.json({ error: "Ton profil ne permet pas de modifier ces données." }, { status: 403 });
  const body = await req.text();
  if (body.length > 15_000_000) return Response.json({ error: "Données trop volumineuses." }, { status: 413 });
  try {
    JSON.parse(body);
  } catch {
    return Response.json({ error: "JSON invalide." }, { status: 400 });
  }
  const r = await saveDoc(await pharmacyId(), key, body, req.headers.get("x-pt-ver"));
  if ("conflict" in r) return Response.json({ error: "Modifié sur un autre poste." }, { status: 409 });
  return Response.json({ ok: true, ver: r.ver });
}
