import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { pharmacyId } from "@/lib/session";
import { readTable, guessMapping, monthColumns, FIELDS, type FieldKey } from "@/lib/import/parse";
import { rememberedMapping, rememberMapping } from "@/lib/import/memory";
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

  const pid = await pharmacyId();
  const months = monthColumns(headers);
  if (fd.get("mode") !== "import") {
    const saved = await rememberedMapping(pid, headers);
    return NextResponse.json({
      headers,
      sample: data.slice(0, 8),
      total: data.length,
      mapping: saved ?? guessMapping(headers),
      remembered: !!saved,
      months: months.map((m) => ({ i: m.i, h: headers[m.i], month: m.month.slice(0, 7) })),
      fields: FIELDS,
    });
  }

  const raw = JSON.parse(String(fd.get("mapping") || "{}")) as Record<string, number>;
  const mapping: Partial<Record<FieldKey, number>> = {};
  for (const [k, v] of Object.entries(raw)) if (k in FIELDS && Number.isInteger(v) && v >= 0) mapping[k as FieldKey] = v;
  if (mapping.name === undefined && mapping.ean === undefined && mapping.reference === undefined)
    return NextResponse.json({ error: "Associe au moins la désignation, le code CIP/EAN ou la référence." }, { status: 400 });
  const defaultMonth = String(fd.get("month") || new Date().toISOString().slice(0, 7)) + "-01";
  const stats = await runImport(pid, data, mapping, file.name, defaultMonth, mapping.qty_sold === undefined ? months : []);
  await rememberMapping(pid, headers, mapping);
  revalidatePath("/", "layout");
  return NextResponse.json({ ok: true, stats });
}
