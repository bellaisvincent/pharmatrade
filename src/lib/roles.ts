// Accès par profil. Sans mot de passe configuré (usage local), tout le monde est titulaire.
// En ligne : APP_PASSWORD = titulaire, APP_PASSWORD_ADJOINT et APP_PASSWORD_PREPARATEUR (facultatifs).
export type Role = "titulaire" | "adjoint" | "preparateur";
export const ROLE_LABEL: Record<Role, string> = { titulaire: "Titulaire", adjoint: "Adjoint", preparateur: "Préparateur" };
export const ROLE_HEADER = "x-pt-role";

export function rolePasswords(): [Role, string][] {
  const L: [Role, string | undefined][] = [
    ["titulaire", process.env.APP_PASSWORD],
    ["adjoint", process.env.APP_PASSWORD_ADJOINT],
    ["preparateur", process.env.APP_PASSWORD_PREPARATEUR],
  ];
  return L.filter((x): x is [Role, string] => !!x[1]);
}

// Pages interdites par profil (préfixes)
const DENY: Record<Role, string[]> = {
  titulaire: [],
  adjoint: ["/labos"],
  preparateur: ["/labos", "/gammes", "/api/import", "/operations", "/plan-commercial", "/performances", "/calendrier"],
};
export function canOpen(role: Role, path: string) {
  return !DENY[role].some((p) => path === p || path.startsWith(p + "/"));
}
// Données que chaque profil peut enregistrer
const SAVE: Record<Role, string[] | "all"> = { titulaire: "all", adjoint: ["plan", "ops", "planos", "affiches", "orders", "tpl", "seuils"], preparateur: ["affiches"] };
export function canSave(role: Role, key: string) {
  const s = SAVE[role];
  return s === "all" || s.includes(key);
}
export function savableKeys(role: Role, all: readonly string[]) {
  return all.filter((k) => canSave(role, k));
}
export const asRole = (v: string | null | undefined): Role => (v === "adjoint" || v === "preparateur" ? v : "titulaire");
