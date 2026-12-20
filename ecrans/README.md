# Écrans de Pharma Trade

Les six écrans principaux (tableau de bord, plan POS, plan promo, planogramme, affiche promo, accords labos)
sont des pages HTML autonomes, validées sous forme d'aperçu puis intégrées telles quelles dans l'appli.

- Sources : `*.src.html` (une page par écran), `common.py` (en-tête, navigation, icônes), images en `*.txt` (data URL).
- `python3 ecrans/build.py` régénère :
  - `ecrans/apercu/*.html` : l'aperçu, ouvrable sans serveur, avec des données de démonstration ;
  - `src/modules/pages.ts` : les pages servies par l'appli (`src/lib/modules.ts`).

## Données

Dans l'appli, le serveur injecte `window.__PT__` : `docs` (plan, ops, planos, affiches, labos, orders),
`catalogue` (produits importés), `floor` (contour du plan), et pour le tableau de bord `kpi`, `univ`, `real`.
Chaque écran renvoie son état à `PUT /api/docs/<clé>` (sauvegarde automatique toutes les 1,5 s si quelque chose a changé,
et à la fermeture de la page). Sans `window.__PT__` (aperçu), rien n'est enregistré.

Une seule liste d'opérations (`ops`) est partagée : `{y, m (0-11), s (emplacement), k (tg|bac|autre), t, b, u, d, mk, ds, de, ca, mg, coop, plv, refs:[{c, n, op, np, q, man}], r?}`.
À la première ouverture, `plan`, `ops` et `labos` sont créés à partir de `src/lib/db/seed-docs.json`.
