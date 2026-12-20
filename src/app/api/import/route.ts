import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { pharmacyId } from "@/lib/session";
import { readTable, guessMapping, FIELDS, type FieldKey } from "@/lib/import/parse";
import { runImport } from "@/lib/import/run";

export const runtime = "nodejs";

export async function POST(req: Request) {
  const fd = await req.formData();
  const file = fd.get("file");
  if (!(file instanceof File)) return NextResponse.json({ error: "Aucun fichier reçu." }, { status: 400 });
  let rows: string[][];
  try {
    rows = readTable(await file.arrayBuffer(), file.name);
  } catch (e) {
    return NextResponse.json({ error: "Lecture impossible : " + (e as Error).message }, { status: 400 });
  }
  if (rows.length < 2) return NextResponse.json({ error: "Le fichier ne contient pas de données." }, { status: 400 });
  const headers = rows[0];
  const data = rows.slice(1);

  if (fd.get("mode") !== "import") {
    return NextResponse.json({ headers, sample: data.slice(0, 8), total: data.length, mapping: guessMapping(headers), fields: FIELDS });
  }

  const mapping = JSON.parse(String(fd.get("mapping") || "{}")) as Partial<Record<FieldKey, number>>;
  if (mapping.name === undefined && mapping.ean === undefined) return NextResponse.json({ error: "Associez au moins la désignation ou l'EAN." }, { status: 400 });
  const defaultMonth = String(fd.get("month") || new Date().toISOString().slice(0, 7)) + "-01";
  const pid = await pharmacyId();
  const stats = await runImport(pid, data, mapping, file.name, defaultMonth);
  revalidatePath("/", "layout");
  return NextResponse.json({ ok: true, stats });
}
