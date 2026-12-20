// Géométrie du plan (coordonnées en cm, polygones à plat [x1, y1, x2, y2, ...]).

export function polygonArea(pts: number[]) {
  let a = 0;
  const n = pts.length / 2;
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    a += pts[2 * i] * pts[2 * j + 1] - pts[2 * j] * pts[2 * i + 1];
  }
  return Math.abs(a) / 2;
}

export function bbox(pts: number[]) {
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (let i = 0; i < pts.length; i += 2) {
    minX = Math.min(minX, pts[i]); maxX = Math.max(maxX, pts[i]);
    minY = Math.min(minY, pts[i + 1]); maxY = Math.max(maxY, pts[i + 1]);
  }
  return { minX, minY, maxX, maxY };
}

export function segLength(pts: number[], i: number) {
  const n = pts.length / 2;
  const j = (i + 1) % n;
  return Math.hypot(pts[2 * j] - pts[2 * i], pts[2 * j + 1] - pts[2 * i + 1]);
}

// Pivote contour + tracés autour de leur centre, puis ramène l'origine en haut à gauche.
export function rotatePlan(outline: number[] | null, lines: number[][], deg: number) {
  const all = [...(outline ?? []), ...lines.flat()];
  if (!all.length) return { outline, lines, width_cm: 0, height_cm: 0 };
  const b = bbox(all);
  const cx = (b.minX + b.maxX) / 2, cy = (b.minY + b.maxY) / 2;
  const r = (deg * Math.PI) / 180, c = Math.cos(r), s = Math.sin(r);
  const rot = (pts: number[]) => pts.map((_, i) => {
    const x = pts[i - (i % 2)] - cx, y = pts[i - (i % 2) + 1] - cy;
    return i % 2 === 0 ? x * c - y * s : x * s + y * c;
  });
  const o2 = outline ? rot(outline) : null;
  const l2 = lines.map(rot);
  const nb = bbox([...(o2 ?? []), ...l2.flat()]);
  const norm = (pts: number[]) => pts.map((v, i) => Math.round((v - (i % 2 === 0 ? nb.minX : nb.minY)) * 10) / 10);
  return { outline: o2 ? norm(o2) : null, lines: l2.map(norm), width_cm: Math.ceil((nb.maxX - nb.minX) / 10) * 10, height_cm: Math.ceil((nb.maxY - nb.minY) / 10) * 10 };
}

// Angle qui rend horizontal le mur le plus long.
export function straightenAngle(outline: number[]) {
  let best = 0, ang = 0;
  const n = outline.length / 2;
  for (let i = 0; i < n; i++) {
    const L = segLength(outline, i);
    if (L > best) {
      best = L;
      const j = (i + 1) % n;
      ang = (Math.atan2(outline[2 * j + 1] - outline[2 * i + 1], outline[2 * j] - outline[2 * i]) * 180) / Math.PI;
    }
  }
  let d = -ang;
  while (d > 45) d -= 90;
  while (d < -45) d += 90;
  return d;
}

// Symétrie verticale (miroir haut/bas) du contour, des tracés et des éléments.
export function mirrorY(outline: number[] | null, lines: number[][], height: number) {
  const f = (pts: number[]) => pts.map((v, i) => (i % 2 === 1 ? Math.round((height - v) * 10) / 10 : v));
  return { outline: outline ? f(outline) : null, lines: lines.map(f) };
}
