export type El = {
  id: number | null;
  key: string; // identifiant local stable (id base ou temporaire)
  kind: string;
  label: string;
  x_cm: number;
  y_cm: number;
  width_cm: number;
  height_cm: number;
  rotation: number;
  universe_id: number | null;
  color: string | null;
  shelves: number;
  points: number[] | null;
};

export type OpOnPlan = { id: number; kind: string; title: string; discount_pct: number; brands: string };

export const KINDS: Record<string, { label: string; fill: string; stroke: string; text: string; w: number; h: number }> = {
  gondole: { label: "Gondole / linéaire", fill: "#e9d5ff", stroke: "#a855f7", text: "#4c1d95", w: 100, h: 200 },
  lineaire_mural: { label: "Linéaire mural", fill: "#1f5f43", stroke: "#0f3d2a", text: "#ffffff", w: 150, h: 55 },
  tg: { label: "TG (tête de gondole)", fill: "#7e22ce", stroke: "#581c87", text: "#ffffff", w: 100, h: 60 },
  bac: { label: "Bac soldeur", fill: "#facc15", stroke: "#ca8a04", text: "#422006", w: 90, h: 60 },
  comptoir: { label: "Comptoir", fill: "#1f5f43", stroke: "#0f3d2a", text: "#ffffff", w: 250, h: 80 },
  espace: { label: "Mobilier spécifique / espace", fill: "#e7dccd", stroke: "#b8a58c", text: "#44403c", w: 200, h: 200 },
  zone: { label: "Zone univers", fill: "#22c55e", stroke: "#16a34a", text: "#14532d", w: 300, h: 200 },
  vitrine: { label: "Vitrine", fill: "#bae6fd", stroke: "#0284c7", text: "#075985", w: 200, h: 25 },
  entree: { label: "Entrée", fill: "#bae6fd", stroke: "#0284c7", text: "#075985", w: 200, h: 30 },
  circulation: { label: "Circuit client", fill: "transparent", stroke: "#16a34a", text: "#16a34a", w: 0, h: 0 },
};

export const PROMO_KINDS = ["tg", "bac"];
// Les éléments "au sol" qui occupent de la surface (pour le taux de circulation).
export const OCCUPYING = ["gondole", "lineaire_mural", "tg", "bac", "comptoir", "espace", "vitrine"];
