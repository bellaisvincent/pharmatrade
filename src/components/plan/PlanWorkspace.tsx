"use client";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useEffect, useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import clsx from "clsx";
import {
  Pencil, Save, X, Plus, Trash2, Copy, Upload, ChevronLeft, ChevronRight, LayoutGrid, Tag, ShoppingBasket, ShoppingCart, MoveHorizontal,
  Sparkles, BarChart3, MapPin, Ruler, FileUp, PenLine, Eraser,
} from "lucide-react";
import { polygonArea, rotatePlan, straightenAngle, mirrorY } from "@/lib/plan/geometry";
import { savePlan, moveOperation } from "@/lib/actions";
import { KINDS, OCCUPYING, type El } from "./types";
import { MONTHS, MONTHS_SHORT, eur, num, pct } from "@/lib/calc";
import type { PlanElement, Universe } from "@/lib/queries";

const PlanCanvas = dynamic(() => import("./PlanCanvas"), { ssr: false, loading: () => <div className="h-[600px] animate-pulse rounded-lg bg-gray-100" /> });

type Op = { id: number; kind: string; title: string; brands: string; discount_pct: number; plan_element_id: number | null; status: string; caPrev: number; margePrev: number; budget: number; start: string; end: string };

type Props = {
  month: string;
  salesArea: number;
  plan: { width_cm: number; height_cm: number; background_data_url: string | null; background_opacity: number; outline: number[] | null; bg_lines: number[][] | null };
  elements: PlanElement[];
  universes: Universe[];
  ops: Op[];
  objective: { revenue: number; budget: number; label: string | null };
  uniSales: { universe_id: number; revenue: number; margin: number }[];
  tgPerMonth: number[];
};

const toEl = (e: PlanElement): El => ({ ...e, key: String(e.id), points: e.points ?? null });
const area = (e: El) => (e.width_cm * e.height_cm) / 10000;

export default function PlanWorkspace(p: Props) {
  const router = useRouter();
  const [els, setEls] = useState<El[]>(() => p.elements.map(toEl));
  const [dims, setDims] = useState({ w: p.plan.width_cm, h: p.plan.height_cm });
  const [bg, setBg] = useState<string | null>(p.plan.background_data_url);
  const [bgOpacity, setBgOpacity] = useState(p.plan.background_opacity);
  const [edit, setEdit] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [selected, setSelected] = useState<string | null>(null);
  const [tab, setTab] = useState<"pos" | "produits" | "merch">("pos");
  const [hlUni, setHlUni] = useState<number | null>(null);
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<string | null>(null);
  const [outline, setOutline] = useState<number[] | null>(p.plan.outline);
  const [bgLines, setBgLines] = useState<number[][]>(p.plan.bg_lines ?? []);
  const [drawing, setDrawing] = useState<number[] | null>(null);

  const finishDrawing = () => {
    if (drawing && drawing.length >= 6) {
      setOutline(drawing);
      const xs = drawing.filter((_, i) => i % 2 === 0), ys = drawing.filter((_, i) => i % 2 === 1);
      setDims({ w: Math.max(dims.w, Math.ceil(Math.max(...xs) / 10) * 10), h: Math.max(dims.h, Math.ceil(Math.max(...ys) / 10) * 10) });
      setDirty(true);
    }
    setDrawing(null);
  };
  useEffect(() => {
    if (!drawing) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Enter") finishDrawing();
      if (e.key === "Escape") setDrawing(null);
      if (e.key === "Backspace") setDrawing((d) => (d ? d.slice(0, -2) : d));
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const rotate = (deg: number) => {
    const r = rotatePlan(outline, bgLines, deg);
    setOutline(r.outline); setBgLines(r.lines); setDims({ w: Math.max(100, r.width_cm), h: Math.max(100, r.height_cm) }); setDirty(true);
  };
  const mirror = () => {
    const r = mirrorY(outline, bgLines, dims.h);
    setOutline(r.outline); setBgLines(r.lines);
    setEls((xs) => xs.map((e) => e.kind === "circulation" ? { ...e, points: (e.points ?? []).map((v, i) => (i % 2 ? dims.h - v - 2 * e.y_cm : v)) } : { ...e, y_cm: dims.h - e.y_cm - e.height_cm, rotation: -e.rotation }));
    setDirty(true);
  };
  const onDxf = async (f: File | undefined) => {
    if (!f) return;
    try {
      const { parseDxf } = await import("@/lib/plan/dxf");
      const r = parseDxf(await f.text());
      setOutline(r.outline);
      setBgLines(r.lines);
      setDims({ w: Math.max(100, r.width_cm), h: Math.max(100, r.height_cm) });
      setDirty(true);
      setMsg(`DXF importé (unités : ${r.unitLabel})${r.area_m2 ? ` · surface ${num(r.area_m2, 2)} m²` : " · aucun contour fermé trouvé, tracés affichés en fond"}. Replacez le mobilier puis enregistrez.`);
    } catch (e) {
      alert("Import DXF impossible : " + (e as Error).message);
    }
  };

  useEffect(() => {
    if (!dirty) {
      setEls(p.elements.map(toEl));
      setDims({ w: p.plan.width_cm, h: p.plan.height_cm });
      setBg(p.plan.background_data_url);
      setOutline(p.plan.outline);
      setBgLines(p.plan.bg_lines ?? []);
    }
  }, [p.elements, p.plan, dirty]);

  const [year, mo] = p.month.split("-").map(Number);
  const uniMap = useMemo(() => Object.fromEntries(p.universes.map((u) => [u.id, { name: u.name, color: u.color }])), [p.universes]);
  const opsByElement = useMemo(() => {
    const m: Record<number, { id: number; kind: string; title: string; discount_pct: number; brands: string }> = {};
    for (const o of p.ops) if (o.plan_element_id) m[o.plan_element_id] = o;
    return m;
  }, [p.ops]);

  const change = (key: string, patch: Partial<El>) => {
    setEls((xs) => xs.map((e) => (e.key === key ? { ...e, ...patch } : e)));
    setDirty(true);
  };
  const sel = els.find((e) => e.key === selected) ?? null;

  const add = (kind: string) => {
    const k = KINDS[kind];
    const key = "new-" + Math.random().toString(36).slice(2, 8);
    const count = els.filter((e) => e.kind === kind).length + 1;
    const label = kind === "tg" ? `TG ${count}` : kind === "bac" ? `Bac ${count}` : kind === "circulation" ? "Circuit client" : k.label.split(" ")[0] + " " + count;
    const e: El = {
      id: null, key, kind, label, x_cm: Math.round(dims.w / 2 - k.w / 2), y_cm: Math.round(dims.h / 2 - k.h / 2), width_cm: k.w, height_cm: k.h,
      rotation: 0, universe_id: null, color: null, shelves: kind === "gondole" || kind === "lineaire_mural" ? 5 : 3,
      points: kind === "circulation" ? [dims.w / 2 - 200, dims.h / 2, dims.w / 2 + 200, dims.h / 2] : null,
    };
    if (kind === "circulation") { e.x_cm = 0; e.y_cm = 0; }
    setEls((xs) => [...xs, e]);
    setSelected(key);
    setDirty(true);
  };
  const remove = () => { if (!sel) return; setEls((xs) => xs.filter((e) => e.key !== sel.key)); setSelected(null); setDirty(true); };
  const duplicate = () => {
    if (!sel) return;
    const key = "new-" + Math.random().toString(36).slice(2, 8);
    setEls((xs) => [...xs, { ...sel, id: null, key, x_cm: sel.x_cm + 20, y_cm: sel.y_cm + 20, label: sel.label + " (copie)" }]);
    setSelected(key);
    setDirty(true);
  };
  const save = () =>
    start(async () => {
      await savePlan({
        width_cm: dims.w, height_cm: dims.h, background_data_url: bg, background_opacity: bgOpacity, outline, bg_lines: bgLines,
        elements: els.map(({ key: _k, ...e }) => e),
      });
      setDirty(false);
      setEdit(false);
      setMsg("Plan enregistré.");
      router.refresh();
      setTimeout(() => setMsg(null), 4000);
    });
  const cancel = () => { setDrawing(null); setOutline(p.plan.outline); setBgLines(p.plan.bg_lines ?? []); setDirty(false); setEdit(false); setSelected(null); setEls(p.elements.map(toEl)); setDims({ w: p.plan.width_cm, h: p.plan.height_cm }); setBg(p.plan.background_data_url); };

  const onBackground = (f: File | undefined) => {
    if (!f) return;
    if (!/^image\//.test(f.type)) { alert("Pour l'instant, importez une image (PNG, JPG ou SVG). Les PDF et DXF sont prévus dans une prochaine version : exportez votre plan en image en attendant."); return; }
    const r = new FileReader();
    r.onload = () => { setBg(String(r.result)); setDirty(true); };
    r.readAsDataURL(f);
  };

  // ---- indicateurs
  const floorArea = (outline && outline.length >= 6 ? polygonArea(outline) : dims.w * dims.h) / 10000;
  const salesArea = outline && outline.length >= 6 ? floorArea : p.salesArea;
  const tgs = els.filter((e) => e.kind === "tg");
  const bacs = els.filter((e) => e.kind === "bac");
  const promoArea = [...tgs, ...bacs].reduce((t, e) => t + area(e), 0);
  const occupied = els.filter((e) => OCCUPYING.includes(e.kind)).reduce((t, e) => t + area(e), 0);
  const freeRatio = floorArea ? 1 - occupied / floorArea : 0;
  const circ = freeRatio > 0.55 ? { l: "Bon", c: "bg-pharma-100 text-pharma-700" } : freeRatio > 0.4 ? { l: "Correct", c: "bg-amber-100 text-amber-700" } : { l: "Encombré", c: "bg-red-100 text-red-700" };
  const caPrev = p.ops.reduce((t, o) => t + o.caPrev, 0);
  const margePrev = p.ops.reduce((t, o) => t + o.margePrev, 0);
  const budget = p.ops.reduce((t, o) => t + o.budget, 0);

  // surfaces et linéaires par univers
  const byUni = p.universes.map((u) => {
    const mine = els.filter((e) => e.universe_id === u.id && OCCUPYING.includes(e.kind));
    const floor = mine.reduce((t, e) => t + area(e), 0);
    // linéaire développé : longueur de façade x nombre d'étagères (gondole double face)
    const lin = mine.filter((e) => ["gondole", "lineaire_mural", "tg"].includes(e.kind)).reduce((t, e) => {
      const facade = Math.max(e.width_cm, e.height_cm) / 100;
      return t + facade * (e.shelves || 1) * (e.kind === "gondole" ? 2 : 1);
    }, 0);
    const s = p.uniSales.find((x) => x.universe_id === u.id);
    return { ...u, floor, lin, revenue: s?.revenue ?? 0, margin: s?.margin ?? 0 };
  });
  const totalFloorUni = byUni.reduce((t, u) => t + u.floor, 0);

  const prevM = mo === 1 ? `${year - 1}-12` : `${year}-${String(mo - 1).padStart(2, "0")}`;
  const nextM = mo === 12 ? `${year + 1}-01` : `${year}-${String(mo + 1).padStart(2, "0")}`;
  const promoEls = els.filter((e) => e.id && (e.kind === "tg" || e.kind === "bac"));

  return (
    <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_400px]">
      <div className="space-y-4">
        <div className="card relative overflow-hidden p-3">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <div className="rounded-xl rounded-br-3xl bg-pharma-800 px-4 py-2 text-white shadow">
              <div className="text-lg font-bold leading-tight">Plan d&apos;occupation au sol (POS)</div>
              <div className="flex items-center gap-2 text-base font-semibold">
                <Link href={`/plan?m=${prevM}`} className="rounded hover:bg-white/15"><ChevronLeft className="h-4 w-4" /></Link>
                {MONTHS[mo - 1]} {year}
                <Link href={`/plan?m=${nextM}`} className="rounded hover:bg-white/15"><ChevronRight className="h-4 w-4" /></Link>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {msg && <span className="chip bg-pharma-100 text-pharma-700">{msg}</span>}
              {!edit ? (
                <button className="btn-primary" onClick={() => setEdit(true)}><Pencil className="h-4 w-4" />Modifier le plan</button>
              ) : (
                <>
                  <button className="btn-ghost" onClick={cancel} disabled={pending}><X className="h-4 w-4" />Annuler</button>
                  <button className="btn-primary" onClick={save} disabled={pending}><Save className="h-4 w-4" />{pending ? "Enregistrement…" : "Enregistrer"}</button>
                </>
              )}
            </div>
          </div>
          {edit && (
            <div className="mb-2 flex flex-wrap items-center gap-1.5 rounded-lg bg-gray-50 p-2 text-xs">
              <span className="mr-1 font-semibold text-gray-600">Ajouter :</span>
              {["gondole", "lineaire_mural", "tg", "bac", "comptoir", "espace", "zone", "vitrine", "entree", "circulation"].map((k) => (
                <button key={k} className="btn-ghost !px-2 !py-1 text-xs" onClick={() => add(k)}><Plus className="h-3 w-3" />{KINDS[k].label}</button>
              ))}
              <span className="mx-1 h-5 w-px bg-gray-300" />
              <button className="btn-ghost !px-2 !py-1 text-xs" onClick={duplicate} disabled={!sel}><Copy className="h-3 w-3" />Dupliquer</button>
              <button className="btn-danger !px-2 !py-1 text-xs" onClick={remove} disabled={!sel}><Trash2 className="h-3 w-3" />Supprimer</button>
              <span className="mx-1 h-5 w-px bg-gray-300" />
              <label className="btn-ghost !px-2 !py-1 text-xs"><FileUp className="h-3 w-3" />Importer un plan DXF<input type="file" accept=".dxf" className="hidden" onChange={(e) => { onDxf(e.target.files?.[0]); e.target.value = ""; }} /></label>
              {!drawing ? (
                <button className="btn-ghost !px-2 !py-1 text-xs" onClick={() => { setSelected(null); setDrawing([]); }}><PenLine className="h-3 w-3" />Tracer les murs</button>
              ) : (
                <>
                  <button className="btn-primary !px-2 !py-1 text-xs" onClick={finishDrawing} disabled={drawing.length < 6}>Terminer le tracé ({drawing.length / 2} angles)</button>
                  <button className="btn-ghost !px-2 !py-1 text-xs" onClick={() => setDrawing(null)}>Annuler le tracé</button>
                </>
              )}
              {outline && !drawing && (<>
                <button className="btn-ghost !px-2 !py-1 text-xs" title="Aligne le mur le plus long à l'horizontale" onClick={() => rotate(straightenAngle(outline))}>Redresser</button>
                <button className="btn-ghost !px-2 !py-1 text-xs" onClick={() => rotate(-15)}>↺ 15°</button>
                <button className="btn-ghost !px-2 !py-1 text-xs" onClick={() => rotate(15)}>↻ 15°</button>
                <button className="btn-ghost !px-2 !py-1 text-xs" onClick={() => rotate(90)}>↻ 90°</button>
                <button className="btn-ghost !px-2 !py-1 text-xs" title="Symétrie haut / bas" onClick={mirror}>Miroir</button>
              </>)}
              {outline && !drawing && <button className="btn-ghost !px-2 !py-1 text-xs" onClick={() => { setOutline(null); setBgLines([]); setDirty(true); }}><Eraser className="h-3 w-3" />Murs rectangulaires</button>}
              {els.length > 0 && <button className="btn-danger !px-2 !py-1 text-xs" onClick={() => { if (confirm("Retirer tous les éléments du plan ? (annulable tant que vous n'avez pas enregistré)")) { setEls([]); setSelected(null); setDirty(true); } }}>Vider le mobilier</button>}
              <label className="btn-ghost !px-2 !py-1 text-xs"><Upload className="h-3 w-3" />Fond de plan (image)<input type="file" accept="image/*" className="hidden" onChange={(e) => onBackground(e.target.files?.[0])} /></label>
              {bg && <button className="btn-ghost !px-2 !py-1 text-xs" onClick={() => { setBg(null); setDirty(true); }}>Retirer le fond</button>}
              {bg && <input type="range" min={0.1} max={1} step={0.05} value={bgOpacity} onChange={(e) => { setBgOpacity(Number(e.target.value)); setDirty(true); }} title="Opacité du fond" />}
              <span className="ml-auto flex items-center gap-1 text-gray-600"><Ruler className="h-3.5 w-3.5" />Pièce (cm)
                <input className="input !w-20 !py-0.5" type="number" step={10} value={dims.w} onChange={(e) => { setDims({ ...dims, w: Number(e.target.value) || 100 }); setDirty(true); }} />×
                <input className="input !w-20 !py-0.5" type="number" step={10} value={dims.h} onChange={(e) => { setDims({ ...dims, h: Number(e.target.value) || 100 }); setDirty(true); }} />
              </span>
            </div>
          )}
          <PlanCanvas
            widthCm={dims.w} heightCm={dims.h} elements={els} universes={uniMap} opsByElement={opsByElement} editable={edit}
            selected={selected} onSelect={setSelected} onChange={change} background={bg} backgroundOpacity={bgOpacity} highlightUniverse={hlUni}
            outline={outline} bgLines={bgLines} onOutlineChange={(pts) => { setOutline(pts); setDirty(true); }}
            drawing={drawing} onDrawPoint={(x, y) => setDrawing((d) => (d ? [...d, x, y] : d))}
          />
          {drawing && <p className="mt-1 rounded bg-orange-50 p-2 text-xs text-orange-800">Tracé des murs : cliquez chaque angle dans l&apos;ordre (magnétisme 5 cm, la longueur s&apos;affiche). Entrée pour terminer, Retour arrière pour supprimer le dernier point, Échap pour annuler.</p>}
          {edit && <p className="mt-1 text-xs text-gray-500">Glissez les éléments pour les déplacer (magnétisme 5 cm), utilisez les poignées pour redimensionner ou pivoter. Pour le circuit client, déplacez les points blancs. Cliquez sur un mur pour afficher ses angles : glissez-les pour corriger, double-clic sur un angle pour le supprimer, double-clic sur un mur pour en ajouter un.</p>}
        </div>

        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,440px)]">
          <div className="card p-4">
            <div className="card-title mb-3">Légende POS</div>
            <div className="flex flex-wrap gap-x-6 gap-y-3 text-sm">
              <Legend color="#7e22ce" title="TG : Tête de gondole" sub="(mise en avant, opération)" />
              <Legend color="#facc15" title="Bac soldeur" sub="(petits prix, fin de série)" />
              <Legend color="#e9d5ff" title="Gondole / linéaire" />
              <Legend color="#1f5f43" title="Linéaire mural / comptoir" />
              <Legend color="#e7dccd" title="Mobilier spécifique" sub="(conseil, cabine)" />
              <div className="flex items-center gap-2"><span className="w-10 border-t-[3px] border-dashed border-pharma-500" /><div><div className="font-medium">Circuit client</div><div className="text-xs text-gray-500">(parcours optimisé)</div></div></div>
            </div>
          </div>
          <div className="card p-4">
            <div className="card-title mb-3">Calendrier commercial {year}</div>
            <div className="flex items-center gap-1">
              <Link href={`/plan?m=${year - 1}-${String(mo).padStart(2, "0")}`} className="rounded p-1 hover:bg-gray-100"><ChevronLeft className="h-4 w-4" /></Link>
              <div className="grid flex-1 grid-cols-6 gap-1">
                {MONTHS_SHORT.map((l, i) => (
                  <Link key={l} href={`/plan?m=${year}-${String(i + 1).padStart(2, "0")}`}
                    className={clsx("rounded-md border px-1 py-1 text-center text-xs", i + 1 === mo ? "border-pharma-600 bg-pharma-600 font-semibold text-white" : "border-gray-200 hover:bg-pharma-50")}>
                    {l}<div className={clsx("text-[10px]", i + 1 === mo ? "text-pharma-100" : "text-gray-400")}>{p.tgPerMonth[i]} TG</div>
                  </Link>
                ))}
              </div>
              <Link href={`/plan?m=${year + 1}-${String(mo).padStart(2, "0")}`} className="rounded p-1 hover:bg-gray-100"><ChevronRight className="h-4 w-4" /></Link>
            </div>
          </div>
        </div>
      </div>

      {/* Panneau droit */}
      <aside className="space-y-4">
        <div className="card p-1.5">
          <div className="grid grid-cols-3 gap-1">
            {([["pos", "POS"], ["produits", "Plan produits"], ["merch", "Merchandising"]] as const).map(([k, l]) => (
              <button key={k} onClick={() => setTab(k)} className={clsx("rounded-lg px-2 py-2 text-sm font-medium", tab === k ? "bg-pharma-600 text-white" : "text-gray-700 hover:bg-gray-50")}>{l}</button>
            ))}
          </div>
        </div>

        {sel && (
          <div className="card border-orange-300 p-4">
            <div className="card-title mb-2"><MapPin className="h-4 w-4 text-orange-500" />{edit ? "Propriétés de l'élément" : sel.label}</div>
            {edit ? (
              <div className="grid grid-cols-2 gap-2 text-sm">
                <div className="col-span-2"><span className="label">Libellé</span><input className="input" value={sel.label} onChange={(e) => change(sel.key, { label: e.target.value })} /></div>
                <div><span className="label">Type</span>
                  <select className="input" value={sel.kind} onChange={(e) => change(sel.key, { kind: e.target.value })}>
                    {Object.entries(KINDS).filter(([k]) => k !== "circulation" || sel.kind === "circulation").map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
                  </select></div>
                <div><span className="label">Univers</span>
                  <select className="input" value={sel.universe_id ?? ""} onChange={(e) => change(sel.key, { universe_id: e.target.value ? Number(e.target.value) : null })}>
                    <option value="">—</option>{p.universes.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
                  </select></div>
                {sel.kind !== "circulation" && (<>
                  <NumField label="X (cm)" v={sel.x_cm} on={(v) => change(sel.key, { x_cm: v })} />
                  <NumField label="Y (cm)" v={sel.y_cm} on={(v) => change(sel.key, { y_cm: v })} />
                  <NumField label="Largeur (cm)" v={sel.width_cm} on={(v) => change(sel.key, { width_cm: Math.max(10, v) })} />
                  <NumField label="Profondeur (cm)" v={sel.height_cm} on={(v) => change(sel.key, { height_cm: Math.max(10, v) })} />
                  <NumField label="Rotation (°)" v={sel.rotation} on={(v) => change(sel.key, { rotation: v })} />
                  <NumField label="Étagères" v={sel.shelves} on={(v) => change(sel.key, { shelves: Math.max(0, Math.round(v)) })} />
                  <div className="col-span-2 text-xs text-gray-500">Surface au sol : {num(area(sel), 2)} m²</div>
                </>)}
              </div>
            ) : (
              <div className="space-y-1 text-sm text-gray-600">
                <div>{KINDS[sel.kind]?.label}{sel.universe_id ? ` · ${uniMap[sel.universe_id]?.name}` : ""}</div>
                {sel.kind !== "circulation" && <div>{sel.width_cm} × {sel.height_cm} cm · {num(area(sel), 2)} m²</div>}
                {sel.id && opsByElement[sel.id] ? (
                  <Link className="mt-2 inline-flex text-pharma-700 underline" href={`/operations/${opsByElement[sel.id].id}`}>Opération : {opsByElement[sel.id].title}</Link>
                ) : (sel.kind === "tg" || sel.kind === "bac") ? (
                  <Link className="btn-primary mt-2" href={`/operations/nouvelle?element=${sel.id}&m=${p.month}`}><Plus className="h-4 w-4" />Programmer une opération ici</Link>
                ) : null}
              </div>
            )}
          </div>
        )}

        {tab === "pos" && (<>
          <div className="card p-4">
            <div className="card-title mb-2"><LayoutGrid className="h-4 w-4 text-pharma-600" />Données POS ({MONTHS[mo - 1].toLowerCase()})</div>
            <dl className="divide-y divide-gray-100 text-sm">
              <Row icon={<LayoutGrid className="h-4 w-4" />} k="Surface de vente" v={`${num(salesArea, outline ? 2 : 0)} m²`} />
              <Row icon={<Tag className="h-4 w-4" />} k="Surface promotionnelle" v={`${num(promoArea, 1)} m² (${num((promoArea / Math.max(1, salesArea)) * 100, 1)} %)`} />
              <Row icon={<ShoppingBasket className="h-4 w-4" />} k="Nombre de TG" v={`${tgs.length}`} />
              <Row icon={<ShoppingCart className="h-4 w-4" />} k="Nombre de bacs" v={`${bacs.length}`} />
              <Row icon={<MoveHorizontal className="h-4 w-4" />} k="Taux de circulation estimé" v={<span className={clsx("chip", circ.c)} title={`${num(freeRatio * 100)} % de surface libre`}>{circ.l}</span>} />
            </dl>
          </div>

          <div className="card p-4">
            <div className="card-title mb-2"><Sparkles className="h-4 w-4 text-pharma-600" />Opérations du mois – {MONTHS[mo - 1]}</div>
            {p.ops.length === 0 && <p className="text-sm text-gray-500">Aucune opération programmée. <Link className="text-pharma-700 underline" href="/plan-commercial">Construire le plan du mois</Link></p>}
            <ul className="space-y-2">
              {p.ops.map((o) => {
                const elLabel = p.elements.find((e) => e.id === o.plan_element_id)?.label;
                const isTg = o.kind === "tg";
                return (
                  <li key={o.id} className="rounded-lg border border-gray-100 p-2 hover:bg-gray-50">
                    <div className="flex items-start gap-2">
                      <span className={clsx("chip mt-0.5 min-w-[52px] justify-center", isTg ? "bg-tg text-white" : o.kind === "animation" ? "bg-teal-600 text-white" : "bg-bac text-amber-950")}>
                        {elLabel ?? (isTg ? "TG ?" : o.kind === "animation" ? "Anim." : "Bac ?")}
                      </span>
                      <Link href={`/operations/${o.id}`} className="min-w-0 flex-1">
                        <div className="truncate text-sm font-semibold text-gray-800">{o.title}</div>
                        <div className="truncate text-xs text-gray-500">{o.brands || "—"}</div>
                      </Link>
                      {o.discount_pct > 0 && <span className="chip bg-red-50 text-red-600">-{num(o.discount_pct)} %</span>}
                    </div>
                    {o.kind !== "animation" && (
                      <select
                        className="input mt-1.5 !py-1 text-xs"
                        value={o.plan_element_id ?? ""}
                        disabled={pending}
                        onChange={(e) => start(async () => { await moveOperation(o.id, e.target.value ? Number(e.target.value) : null); router.refresh(); })}
                      >
                        <option value="">Sans emplacement</option>
                        {promoEls.map((e) => {
                          const taken = opsByElement[e.id!] && opsByElement[e.id!].id !== o.id;
                          return <option key={e.key} value={e.id!}>{e.label}{taken ? ` (occupé : ${opsByElement[e.id!].title})` : ""}</option>;
                        })}
                      </select>
                    )}
                  </li>
                );
              })}
            </ul>
            <Link href={`/operations/nouvelle?m=${p.month}`} className="btn-ghost mt-3 w-full"><Plus className="h-4 w-4" />Nouvelle opération</Link>
          </div>

          <div className="card p-4">
            <div className="card-title mb-2"><BarChart3 className="h-4 w-4 text-pharma-600" />Indicateurs prévisionnels</div>
            <dl className="divide-y divide-gray-100 text-sm">
              <Row k="CA prévisionnel des opérations" v={<b className="text-pharma-700">{eur(caPrev)}</b>} />
              <Row k="Marge prévisionnelle" v={<b className="text-pharma-700">{eur(margePrev)}</b>} />
              <Row k="Budget promo engagé" v={`${eur(budget)} / ${eur(p.objective.budget)}`} />
              <Row k="Objectif CA du mois" v={eur(p.objective.revenue)} />
              <Row k="Poids des opérations dans l'objectif" v={<b>{pct(p.objective.revenue ? caPrev / p.objective.revenue : 0)}</b>} />
            </dl>
            {p.objective.label && <p className="mt-2 text-xs text-gray-500">Objectif : {p.objective.label}</p>}
          </div>
        </>)}

        {tab === "produits" && (
          <div className="card p-4">
            <div className="card-title mb-1">Surfaces par univers</div>
            <p className="mb-2 text-xs text-gray-500">Cliquez sur un univers pour le mettre en évidence sur le plan.</p>
            <table className="table">
              <thead><tr><th>Univers</th><th className="num">Sol m²</th><th className="num">Part</th><th className="num">Linéaire</th></tr></thead>
              <tbody>
                {byUni.filter((u) => u.floor > 0).sort((a, b) => b.floor - a.floor).map((u) => (
                  <tr key={u.id} className={clsx("cursor-pointer", hlUni === u.id && "bg-pharma-50")} onClick={() => setHlUni(hlUni === u.id ? null : u.id)}>
                    <td><span className="mr-1.5 inline-block h-2.5 w-2.5 rounded-sm" style={{ background: u.color }} />{u.name}</td>
                    <td className="num">{num(u.floor, 1)}</td>
                    <td className="num">{pct(totalFloorUni ? u.floor / totalFloorUni : 0, 0)}</td>
                    <td className="num">{num(u.lin, 1)} m</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="mt-2 text-xs text-gray-500">Linéaire développé = façade × étagères (× 2 pour une gondole double face). Univers non affectés : {byUni.filter((u) => u.floor === 0).map((u) => u.name).join(", ") || "aucun"}.</p>
          </div>
        )}

        {tab === "merch" && (
          <div className="card p-4">
            <div className="card-title mb-1">Rendement des linéaires</div>
            <p className="mb-2 text-xs text-gray-500">CA HT des 12 derniers mois rapporté au linéaire développé du plan.</p>
            <table className="table">
              <thead><tr><th>Univers</th><th className="num">CA 12 m</th><th className="num">CA / m lin.</th></tr></thead>
              <tbody>
                {byUni.filter((u) => u.lin > 0).map((u) => ({ ...u, r: u.revenue / u.lin })).sort((a, b) => b.r - a.r).map((u) => (
                  <tr key={u.id}><td>{u.name}</td><td className="num">{eur(u.revenue)}</td><td className="num font-semibold">{eur(u.r)}</td></tr>
                ))}
              </tbody>
            </table>
            <p className="mt-2 text-xs text-amber-700">Le module Merchandising complet (planogrammes, facings, recommandations) est la prochaine étape.</p>
          </div>
        )}
      </aside>
    </div>
  );
}

function Row({ k, v, icon }: { k: string; v: React.ReactNode; icon?: React.ReactNode }) {
  return <div className="flex items-center gap-2 py-1.5"><span className="text-pharma-600">{icon}</span><dt className="flex-1 text-gray-600">{k}</dt><dd className="font-semibold text-gray-900">{v}</dd></div>;
}
function Legend({ color, title, sub }: { color: string; title: string; sub?: string }) {
  return <div className="flex items-center gap-2"><span className="h-6 w-9 rounded" style={{ background: color }} /><div><div className="font-medium">{title}</div>{sub && <div className="text-xs text-gray-500">{sub}</div>}</div></div>;
}
function NumField({ label, v, on }: { label: string; v: number; on: (v: number) => void }) {
  return <div><span className="label">{label}</span><input className="input" type="number" value={v} onChange={(e) => on(Number(e.target.value) || 0)} /></div>;
}
