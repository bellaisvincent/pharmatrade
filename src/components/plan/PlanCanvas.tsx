"use client";
import { useEffect, useRef, useState } from "react";
import { Stage, Layer, Rect, Text, Group, Arrow, Circle, Transformer, Image as KImage, Line } from "react-konva";
import type Konva from "konva";
import { KINDS, type El, type OpOnPlan } from "./types";
import { polygonArea, segLength } from "@/lib/plan/geometry";

type Props = {
  widthCm: number;
  heightCm: number;
  elements: El[];
  universes: Record<number, { name: string; color: string }>;
  opsByElement: Record<number, OpOnPlan>;
  editable: boolean;
  selected: string | null;
  onSelect: (key: string | null) => void;
  onChange: (key: string, patch: Partial<El>) => void;
  background: string | null;
  backgroundOpacity: number;
  highlightUniverse: number | null;
  outline: number[] | null;
  bgLines: number[][];
  onOutlineChange: (pts: number[]) => void;
  drawing: number[] | null; // tracé des murs en cours
  onDrawPoint: (x: number, y: number) => void;
};

const PAD = 40; // cm autour du plan
const SNAP = 5; // cm
const snap = (v: number) => Math.round(v / SNAP) * SNAP;

export default function PlanCanvas(p: Props) {
  const wrap = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(900);
  const trRef = useRef<Konva.Transformer>(null);
  const layerRef = useRef<Konva.Layer>(null);
  const [img, setImg] = useState<HTMLImageElement | null>(null);
  const [hover, setHover] = useState<[number, number] | null>(null);
  const ol = p.outline && p.outline.length >= 6 ? p.outline : null;
  const olAbs = ol ? ol.map((v) => v + PAD) : null;
  const wallsSelected = p.selected === "__walls";

  useEffect(() => {
    const el = wrap.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setW(el.clientWidth));
    ro.observe(el);
    setW(el.clientWidth);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    if (!p.background) return setImg(null);
    const i = new window.Image();
    i.onload = () => setImg(i);
    i.src = p.background;
  }, [p.background]);

  const scale = Math.min(w / (p.widthCm + PAD * 2), 680 / (p.heightCm + PAD * 2));
  const Y0 = PAD + p.heightCm + PAD / 2 + 14 / scale; // ligne de la barre d'échelle
  const SX = PAD + 62 / scale; // début de la barre d'échelle
  const h = (p.heightCm + PAD * 2) * scale + 80;

  useEffect(() => {
    const tr = trRef.current;
    if (!tr) return;
    const node = p.editable && p.selected ? layerRef.current?.findOne(`#el-${p.selected}`) : null;
    const sel = p.elements.find((e) => e.key === p.selected);
    tr.nodes(node && sel?.kind !== "circulation" ? [node] : []);
    tr.getLayer()?.batchDraw();
  }, [p.selected, p.editable, p.elements]);

  const sorted = [...p.elements].sort((a, b) => order(a.kind) - order(b.kind));
  const fs = (cm: number) => Math.max(9, cm) ; // taille de police en cm (échelle du stage)

  return (
    <div ref={wrap} className="w-full select-none">
      <Stage
        width={w}
        height={h}
        scaleX={scale}
        scaleY={scale}
        onMouseDown={(e) => {
          if (p.drawing) return;
          if (e.target === e.target.getStage() || e.target.name() === "floor") p.onSelect(null);
        }}
        onClick={(e) => {
          if (!p.drawing) return;
          const pos = e.target.getStage()?.getPointerPosition();
          if (pos) p.onDrawPoint(snap(pos.x / scale - PAD), snap(pos.y / scale - PAD));
        }}
        onMouseMove={(e) => {
          if (!p.drawing) return;
          const pos = e.target.getStage()?.getPointerPosition();
          if (pos) setHover([snap(pos.x / scale - PAD), snap(pos.y / scale - PAD)]);
        }}
      >
        <Layer listening={false}>
          {/* Sol + murs */}
          {!olAbs && <Rect x={PAD - 12} y={PAD - 12} width={p.widthCm + 24} height={p.heightCm + 24} fill="#3f3f46" cornerRadius={6} />}
          {olAbs ? <Line points={olAbs} closed fill="#f6efe8" /> : <Rect x={PAD} y={PAD} width={p.widthCm} height={p.heightCm} fill="#f6efe8" />}
          <Group clipFunc={olAbs ? (ctx) => { ctx.beginPath(); ctx.moveTo(olAbs[0], olAbs[1]); for (let i = 2; i < olAbs.length; i += 2) ctx.lineTo(olAbs[i], olAbs[i + 1]); ctx.closePath(); } : undefined}>
            {Array.from({ length: Math.floor(p.widthCm / 50) }, (_, i) => (
              <Line key={"v" + i} points={[PAD + (i + 1) * 50, PAD, PAD + (i + 1) * 50, PAD + p.heightCm]} stroke="#ebe0d5" strokeWidth={1} />
            ))}
            {Array.from({ length: Math.floor(p.heightCm / 50) }, (_, i) => (
              <Line key={"h" + i} points={[PAD, PAD + (i + 1) * 50, PAD + p.widthCm, PAD + (i + 1) * 50]} stroke="#ebe0d5" strokeWidth={1} />
            ))}
          </Group>
          {img && <KImage image={img} x={PAD} y={PAD} width={p.widthCm} height={p.heightCm} opacity={p.backgroundOpacity} />}
          {p.bgLines.map((l, i) => <Line key={"bg" + i} points={l.map((v) => v + PAD)} stroke="#9ca3af" strokeWidth={2} />)}
        </Layer>
        <Layer ref={layerRef}>
          <Rect name="floor" x={PAD} y={PAD} width={p.widthCm} height={p.heightCm} fill="rgba(0,0,0,0)" />
          {olAbs && (
            <Line points={olAbs} closed stroke={wallsSelected ? "#f97316" : "#3f3f46"} strokeWidth={12} lineJoin="miter" hitStrokeWidth={24}
              listening={p.editable && !p.drawing}
              onClick={() => p.onSelect("__walls")}
              onDblClick={(e) => {
                // double-clic sur un mur : ajoute un angle
                const pos = e.target.getStage()?.getPointerPosition();
                if (!pos || !ol) return;
                const x = snap(pos.x / scale - PAD), y = snap(pos.y / scale - PAD);
                let best = 0, bd = Infinity;
                for (let i = 0; i < ol.length / 2; i++) {
                  const j = (i + 1) % (ol.length / 2);
                  const d = distSeg(x, y, ol[2 * i], ol[2 * i + 1], ol[2 * j], ol[2 * j + 1]);
                  if (d < bd) { bd = d; best = i; }
                }
                const np = [...ol]; np.splice(2 * best + 2, 0, x, y); p.onOutlineChange(np);
              }}
            />
          )}
          {ol && Array.from({ length: ol.length / 2 }, (_, i) => {
            const L = segLength(ol, i);
            if (L * scale < 42) return null;
            const j = (i + 1) % (ol.length / 2);
            const x1 = ol[2 * i] + PAD, y1 = ol[2 * i + 1] + PAD, x2 = ol[2 * j] + PAD, y2 = ol[2 * j + 1] + PAD;
            let ang = (Math.atan2(y2 - y1, x2 - x1) * 180) / Math.PI;
            if (ang > 90 || ang < -90) ang += 180;
            return (
              <Text key={"len" + i} x={(x1 + x2) / 2} y={(y1 + y2) / 2} text={`${(L / 100).toLocaleString("fr-FR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} m`}
                fontSize={12 / scale} fill="#374151" rotation={ang} offsetX={24 / scale} offsetY={-9 / scale} listening={false} />
            );
          })}
          {sorted.map((e) => {
            const k = KINDS[e.kind] ?? KINDS.espace;
            const sel = p.selected === e.key;
            if (e.kind === "circulation") {
              const pts = (e.points ?? []).map((v, i) => v + (i % 2 === 0 ? PAD + e.x_cm : PAD + e.y_cm));
              return (
                <Group key={e.key}>
                  <Arrow
                    id={`el-${e.key}`}
                    points={pts}
                    stroke={k.stroke}
                    fill={k.stroke}
                    strokeWidth={sel ? 7 : 5}
                    dash={[22, 16]}
                    pointerLength={22}
                    pointerWidth={22}
                    tension={0.25}
                    hitStrokeWidth={30}
                    draggable={p.editable}
                    onClick={() => p.onSelect(e.key)}
                    onTap={() => p.onSelect(e.key)}
                    onDragEnd={(ev) => {
                      const node = ev.target;
                      p.onChange(e.key, { x_cm: snap(e.x_cm + node.x()), y_cm: snap(e.y_cm + node.y()) });
                      node.position({ x: 0, y: 0 });
                    }}
                  />
                  {sel && p.editable &&
                    (e.points ?? []).map((_, i) =>
                      i % 2 === 0 ? (
                        <Circle
                          key={i}
                          x={pts[i]}
                          y={pts[i + 1]}
                          radius={10}
                          fill="#fff"
                          stroke={k.stroke}
                          strokeWidth={3}
                          draggable
                          onDragMove={(ev) => {
                            const np = [...(e.points ?? [])];
                            np[i] = snap(ev.target.x() - PAD - e.x_cm);
                            np[i + 1] = snap(ev.target.y() - PAD - e.y_cm);
                            p.onChange(e.key, { points: np });
                          }}
                        />
                      ) : null
                    )}
                </Group>
              );
            }
            const uni = e.universe_id ? p.universes[e.universe_id] : null;
            const op = e.id ? p.opsByElement[e.id] : undefined;
            const dim = p.highlightUniverse && e.universe_id !== p.highlightUniverse && e.kind !== "zone";
            let fill = e.color ?? k.fill;
            let opacity = 1;
            if (e.kind === "zone") { fill = uni?.color ?? k.fill; opacity = 0.18; }
            if (e.kind === "gondole" && uni) fill = mix(uni.color, 0.75);
            const small = Math.min(e.width_cm, e.height_cm);
            const vertical = e.height_cm > e.width_cm * 1.6 && e.kind !== "tg" && e.kind !== "bac";
            const title = e.kind === "tg" || e.kind === "bac" ? e.label : e.label;
            const subtitle = (e.kind === "tg" || e.kind === "bac") ? op ? `${op.title}${op.discount_pct && !op.title.includes("%") ? `\n-${op.discount_pct} %` : ""}` : "Libre" : e.kind === "gondole" && uni ? uni.name : "";
            return (
              <Group
                key={e.key}
                id={`el-${e.key}`}
                x={PAD + e.x_cm}
                y={PAD + e.y_cm}
                rotation={e.rotation}
                draggable={p.editable}
                opacity={dim ? 0.35 : 1}
                onClick={() => p.onSelect(e.key)}
                onTap={() => p.onSelect(e.key)}
                onDragEnd={(ev) => p.onChange(e.key, { x_cm: snap(ev.target.x() - PAD), y_cm: snap(ev.target.y() - PAD) })}
                onTransformEnd={(ev) => {
                  const n = ev.target;
                  const patch = {
                    x_cm: snap(n.x() - PAD),
                    y_cm: snap(n.y() - PAD),
                    width_cm: Math.max(10, snap(e.width_cm * n.scaleX())),
                    height_cm: Math.max(10, snap(e.height_cm * n.scaleY())),
                    rotation: Math.round(n.rotation()),
                  };
                  n.scale({ x: 1, y: 1 });
                  p.onChange(e.key, patch);
                }}
                onMouseEnter={(ev) => { const c = ev.target.getStage()?.container(); if (c) c.style.cursor = p.editable ? "move" : "pointer"; }}
                onMouseLeave={(ev) => { const c = ev.target.getStage()?.container(); if (c) c.style.cursor = "default"; }}
              >
                <Rect
                  width={e.width_cm}
                  height={e.height_cm}
                  fill={fill}
                  opacity={opacity}
                  stroke={sel ? "#f97316" : e.kind === "zone" ? uni?.color ?? k.stroke : k.stroke}
                  strokeWidth={sel ? 5 : 2}
                  dash={e.kind === "zone" ? [12, 8] : undefined}
                  cornerRadius={e.kind === "tg" || e.kind === "bac" ? 8 : 4}
                  shadowColor="#000"
                  shadowOpacity={e.kind === "zone" ? 0 : 0.15}
                  shadowBlur={8}
                  shadowOffsetY={3}
                />
                {e.kind === "lineaire_mural" && uni && (
                  <Rect x={4} y={vertical ? 4 : e.height_cm - 12} width={vertical ? 8 : e.width_cm - 8} height={vertical ? e.height_cm - 8 : 8} fill={uni.color} cornerRadius={2} />
                )}
                {e.kind === "gondole" && Array.from({ length: Math.max(1, Math.floor(e.height_cm / 40)) }, (_, i) => (
                  <Line key={i} points={[6, (i + 1) * 40, e.width_cm - 6, (i + 1) * 40]} stroke="#ffffff" strokeWidth={3} opacity={0.8} />
                ))}
                <Text
                  text={title + (subtitle ? "\n" + subtitle : "")}
                  width={vertical ? e.height_cm : e.width_cm}
                  height={vertical ? e.width_cm : e.height_cm}
                  rotation={vertical ? 90 : 0}
                  x={vertical ? e.width_cm : 0}
                  align="center"
                  verticalAlign="middle"
                  padding={4}
                  fontStyle="bold"
                  fontSize={fs(Math.min(e.kind === "tg" || e.kind === "bac" ? 17 : 19, small / 2.6))}
                  lineHeight={1.1}
                  fill={e.kind === "gondole" && uni ? "#1f2937" : k.text}
                  wrap="word"
                  ellipsis
                  listening={false}
                />
              </Group>
            );
          })}
          {p.editable && wallsSelected && ol && Array.from({ length: ol.length / 2 }, (_, i) => (
            <Circle key={"a" + i} x={ol[2 * i] + PAD} y={ol[2 * i + 1] + PAD} radius={9} fill="#fff" stroke="#f97316" strokeWidth={3} draggable
              onDragMove={(ev) => { const np = [...ol]; np[2 * i] = snap(ev.target.x() - PAD); np[2 * i + 1] = snap(ev.target.y() - PAD); p.onOutlineChange(np); }}
              onDblClick={() => { if (ol.length > 6) { const np = [...ol]; np.splice(2 * i, 2); p.onOutlineChange(np); } }}
            />
          ))}
          {p.drawing && (
            <Group listening={false}>
              <Line points={[...p.drawing, ...(hover ?? [])].map((v) => v + PAD)} stroke="#f97316" strokeWidth={6} dash={[14, 8]} />
              {Array.from({ length: p.drawing.length / 2 }, (_, i) => <Circle key={i} x={p.drawing![2 * i] + PAD} y={p.drawing![2 * i + 1] + PAD} radius={7} fill={i === 0 ? "#16a34a" : "#f97316"} />)}
              {hover && p.drawing.length >= 2 && (
                <Text x={hover[0] + PAD + 12} y={hover[1] + PAD + 12} fontSize={15} fill="#9a3412"
                  text={`${(Math.hypot(hover[0] - p.drawing[p.drawing.length - 2], hover[1] - p.drawing[p.drawing.length - 1]) / 100).toLocaleString("fr-FR", { maximumFractionDigits: 2 })} m`} />
              )}
            </Group>
          )}
          <Transformer
            ref={trRef}
            rotationSnaps={[0, 45, 90, 135, 180, 225, 270, 315]}
            keepRatio={false}
            ignoreStroke
            boundBoxFunc={(o, n) => (n.width < 8 || n.height < 8 ? o : n)}
          />
        </Layer>
        <Layer listening={false}>
          {/* Échelle */}
          <Text x={PAD} y={Y0 - 7 / scale} text="Échelle" fontSize={13 / scale} fill="#374151" />
          <Line points={[SX, Y0, SX + 500, Y0]} stroke="#111827" strokeWidth={2 / scale} />
          {Array.from({ length: 6 }, (_, i) => (
            <Group key={i}>
              <Line points={[SX + i * 100, Y0 - 6 / scale, SX + i * 100, Y0 + 6 / scale]} stroke="#111827" strokeWidth={2 / scale} />
              <Text x={SX + i * 100 - 20 / scale} y={Y0 + 9 / scale} width={40 / scale} align="center" text={i === 5 ? "5 m" : String(i)} fontSize={11 / scale} fill="#374151" />
            </Group>
          ))}
          <Text x={SX + 520 + 20 / scale} y={Y0 - 7 / scale} fontSize={13 / scale} fill="#374151"
            text={`Surface au sol : ${((ol ? polygonArea(ol) : p.widthCm * p.heightCm) / 10000).toLocaleString("fr-FR", { maximumFractionDigits: 2 })} m²  (emprise ${(p.widthCm / 100).toLocaleString("fr-FR")} × ${(p.heightCm / 100).toLocaleString("fr-FR")} m)`} />
        </Layer>
      </Stage>
    </div>
  );
}

function order(kind: string) {
  return ({ zone: 0, espace: 1, entree: 2, vitrine: 2, lineaire_mural: 3, comptoir: 3, gondole: 4, tg: 5, bac: 5, circulation: 6 } as Record<string, number>)[kind] ?? 4;
}

function mix(hex: string, amount: number) {
  const n = parseInt(hex.slice(1), 16);
  const r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
  const m = (c: number) => Math.round(c + (255 - c) * amount);
  return `rgb(${m(r)},${m(g)},${m(b)})`;
}

function distSeg(px: number, py: number, x1: number, y1: number, x2: number, y2: number) {
  const dx = x2 - x1, dy = y2 - y1;
  const t = dx || dy ? Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / (dx * dx + dy * dy))) : 0;
  return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
}
