// Import de plans DXF (AutoCAD, exports de relevés, applis de mesure laser…).
// Extrait le contour des murs (plus grande polyligne fermée, ou chaînage des segments)
// et les autres tracés comme lignes de fond. Résultat en centimètres, origine en haut à gauche.
import DxfParser from "dxf-parser";
import { polygonArea, bbox } from "./geometry";

type Pt = { x: number; y: number };
export type DxfResult = { outline: number[] | null; lines: number[][]; width_cm: number; height_cm: number; unitLabel: string; area_m2: number | null };

const UNIT_TO_CM: Record<number, [number, string]> = { 1: [2.54, "pouces"], 2: [30.48, "pieds"], 4: [0.1, "mm"], 5: [1, "cm"], 6: [100, "m"] };

export function parseDxf(text: string): DxfResult {
  const dxf = new DxfParser().parseSync(text);
  if (!dxf) throw new Error("Fichier DXF illisible.");
  const polys: { pts: Pt[]; closed: boolean }[] = [];
  const segs: [Pt, Pt][] = [];
  for (const e of dxf.entities as unknown as Record<string, unknown>[]) {
    const type = e.type as string;
    if (type === "LWPOLYLINE" || type === "POLYLINE") {
      const v = ((e.vertices as Pt[]) ?? []).map((p) => ({ x: p.x, y: p.y }));
      if (v.length >= 2) polys.push({ pts: v, closed: Boolean(e.shape) || Boolean(e.closed) || same(v[0], v[v.length - 1]) });
    } else if (type === "LINE") {
      const v = e.vertices as Pt[];
      if (v?.length === 2) segs.push([{ x: v[0].x, y: v[0].y }, { x: v[1].x, y: v[1].y }]);
    }
  }
  if (!polys.length && !segs.length) throw new Error("Aucun tracé (polyligne ou ligne) trouvé dans le DXF.");

  // contour : 1) boucle formée par les LINE (axe des murs des relevés laser, les faces étant en polylignes),
  // 2) sinon plus grande polyligne fermée, 3) sinon boucle formée par tous les segments.
  let outline: Pt[] | null = null;
  let best = 0;
  const lineLoop = chain(segs);
  if (lineLoop && lineLoop.length >= 3) { outline = lineLoop; best = polygonArea(flat(lineLoop)); }
  for (const p of outline ? [] : polys.filter((p) => p.closed && p.pts.length >= 3)) {
    const a = polygonArea(flat(p.pts));
    if (a > best) { best = a; outline = p.pts; }
  }
  const allSegs = lineLoop && outline === lineLoop ? [] : [...segs];
  for (const p of polys.filter((p) => p.pts !== outline)) for (let i = 0; i < p.pts.length - 1; i++) allSegs.push([p.pts[i], p.pts[i + 1]]);
  if (!outline) {
    const loop = chain(allSegs);
    if (loop) { outline = loop; best = polygonArea(flat(loop)); }
  }

  // unités : $INSUNITS sinon déduction d'après la taille
  for (const p of polys.filter((p) => p.closed && p.pts !== outline)) allSegs.push([p.pts[p.pts.length - 1], p.pts[0]]);
  const raw = flat([...(outline ?? []), ...allSegs.flat()]);
  const bb = bbox(raw);
  const size = Math.max(bb.maxX - bb.minX, bb.maxY - bb.minY);
  const ins = Number((dxf.header as Record<string, unknown>)?.["$INSUNITS"] ?? 0);
  // sans unité déclarée : on retient l'unité qui donne une surface plausible pour une officine (10 à 3 000 m²)
  const rawArea = outline ? best : (bb.maxX - bb.minX) * (bb.maxY - bb.minY);
  const guess = ([[100, "m (déduit)"], [1, "cm (déduit)"], [0.1, "mm (déduit)"]] as [number, string][])
    .find(([kk]) => { const m2 = (rawArea * kk * kk) / 10000; return m2 >= 10 && m2 <= 3000; }) ?? (size < 200 ? [100, "m (déduit)"] : size < 20000 ? [1, "cm (déduit)"] : [0.1, "mm (déduit)"]);
  const [k, unitLabel] = UNIT_TO_CM[ins] ?? guess;

  const tx = (p: Pt) => [(p.x - bb.minX) * k, (bb.maxY - p.y) * k]; // axe Y inversé
  const outlineCm = outline ? outline.flatMap((p) => tx(p)).map(round) : null;
  const lines = (outline ? allSegs.filter(([a, b]) => !onOutline(a, b, outline!)) : allSegs).map(([a, b]) => [...tx(a), ...tx(b)].map(round));
  return {
    outline: outlineCm,
    lines,
    width_cm: Math.ceil(((bb.maxX - bb.minX) * k) / 10) * 10,
    height_cm: Math.ceil(((bb.maxY - bb.minY) * k) / 10) * 10,
    unitLabel,
    area_m2: outline ? (best * k * k) / 10000 : null,
  };
}

const round = (v: number) => Math.round(v * 10) / 10;
const flat = (pts: Pt[]) => pts.flatMap((p) => [p.x, p.y]);
function same(a: Pt, b: Pt, tol = 1e-6) { return Math.abs(a.x - b.x) <= tol && Math.abs(a.y - b.y) <= tol; }
function onOutline(a: Pt, b: Pt, o: Pt[]) {
  return o.some((p, i) => { const q = o[(i + 1) % o.length]; return (same(a, p, 1e-4) && same(b, q, 1e-4)) || (same(a, q, 1e-4) && same(b, p, 1e-4)); });
}

// Chaîne des segments bout à bout jusqu'à revenir au point de départ (plus longue boucle trouvée).
function chain(segs: [Pt, Pt][]): Pt[] | null {
  if (segs.length < 3) return null;
  const bb = bbox(segs.flat().flatMap((p) => [p.x, p.y]));
  const tol = Math.max(bb.maxX - bb.minX, bb.maxY - bb.minY) * 0.002;
  let bestLoop: Pt[] | null = null;
  let bestArea = 0;
  const tried = new Set<number>();
  for (let s = 0; s < segs.length; s++) {
    if (tried.has(s)) continue;
    const used = new Set([s]);
    const path = [segs[s][0], segs[s][1]];
    let progressed = true;
    while (progressed) {
      progressed = false;
      const end = path[path.length - 1];
      for (let i = 0; i < segs.length; i++) {
        if (used.has(i)) continue;
        const [a, b] = segs[i];
        if (same(a, end, tol)) { path.push(b); used.add(i); progressed = true; break; }
        if (same(b, end, tol)) { path.push(a); used.add(i); progressed = true; break; }
      }
      if (path.length > 3 && same(path[0], path[path.length - 1], tol)) {
        path.pop();
        used.forEach((u) => tried.add(u));
        const a = polygonArea(flat(path));
        if (a > bestArea) { bestArea = a; bestLoop = [...path]; }
        break;
      }
    }
  }
  return bestLoop;
}
