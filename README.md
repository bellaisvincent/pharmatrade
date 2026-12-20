# Pharma Trade – MVP

Application web de trade marketing et merchandising officinal (Next.js 16, TypeScript, Tailwind CSS 4, PostgreSQL, Konva, Recharts).

## Lancer l'application (Windows)

1. Installer **Node.js LTS** (https://nodejs.org) si ce n'est pas déjà fait.
2. Double-cliquer sur **`Lancer Pharma Trade.bat`**. La première fois, les dépendances s'installent (1 à 3 minutes).
3. Le navigateur s'ouvre sur http://localhost:3000.

En ligne de commande : `npm install` puis `npm run dev`.

## Données

- Base **PostgreSQL embarquée** (PGlite), stockée dans `data/pgdata`. Rien à installer, les données persistent entre deux lancements.
- Au premier démarrage, des **données de démonstration fictives** sont créées (2 pharmacies, 70 produits, 24 mois de ventes, plan, opérations).
- `npm run db:reset` efface la base locale (elle sera recréée avec la démo au prochain démarrage).
- **Supabase / PostgreSQL distant** : définir `DATABASE_URL=postgresql://...` dans un fichier `.env.local`. Le schéma est créé automatiquement.

## Mise en ligne (Vercel + Supabase)

1. Code sur un dépôt GitHub privé.
2. Projet Supabase (région Europe) : récupérer la chaîne de connexion *Transaction pooler* (port 6543).
3. Vercel : importer le dépôt, puis définir les variables d'environnement :
   - `DATABASE_URL` = chaîne de connexion Supabase (avec le mot de passe de la base) ;
   - `APP_PASSWORD` = mot de passe d'accès au site (écran de connexion), profil **titulaire** (tout).
   - facultatif : `APP_PASSWORD_ADJOINT` (tout sauf les accords labos) et `APP_PASSWORD_PREPARATEUR` (consultation du plan, du plan promo et des planogrammes, affiches, mode rayon).
4. Au premier affichage, les tables et les données de démonstration sont créées automatiquement dans Supabase.

Sans `APP_PASSWORD` (en local), il n'y a pas d'écran de connexion.

## Modules du MVP

| Onglet | Contenu |
|---|---|
| Tableau de bord | CA, marges, taux de marque, objectifs, budget promo, TG et bacs, opérations en cours et à venir, marques, univers |
| Plan POS | Plan 2D éditable en cm (gondoles, linéaires, TG, bacs, comptoirs, espaces, zones univers, circuit client, fond de plan image), données POS, opérations du mois, surfaces et linéaires par univers |
| Plan commercial | Stratégie (rentabilité / volume / équilibrée), 4 à 6 TG par mois, objectifs et budget mensuels, proposition automatique de TG et bacs à partir des ventes |
| Opérations | Fiches TG / bac / animation / promotion / déstockage : objectif + emplacement + dates, produits, prix, remises, quantités, marges prévisionnelles et réelles |
| Calendrier | Vue 12 mois par emplacement |
| Gammes | Catalogue produits, marques, import CSV / Excel (exports Winpharma) |
| Performances | Analyse des ventes par univers, marque, famille, produit ; rentabilité des opérations |

## Hypothèses du MVP

- Pas encore d'authentification : un utilisateur de démo est rattaché aux pharmacies (tables `app_users` / `memberships` prêtes pour Supabase Auth).
- Montants analysés en HT ; prix de vente saisis TTC avec taux de TVA.
- Taux de marque = marge / PV HT ; taux de marge = marge / PA HT.
- Import : colonnes reconnues par synonymes courants (Code CIP, Désignation, Laboratoire, PA HT, PV TTC…), association corrigeable avant import. Le format exact des exports Winpharma reste à valider sur un vrai fichier.
- Fond de plan : images (PNG, JPG, SVG). PDF et DXF prévus plus tard.


## Écrans, import automatique et mode rayon

- Les écrans principaux sont générés depuis `ecrans/` (voir `ecrans/README.md`) : `python3 ecrans/build.py`.
- **Import automatique** (version installée sur le PC) : tout export CSV ou Excel déposé dans le dossier `import-auto/`
  (ou `IMPORT_DIR`) est importé dans la minute, puis rangé dans `import-auto/traites` (ou `erreurs` avec un `.log`).
  `IMPORT_PHARMACY_ID` choisit la pharmacie (par défaut la première). `AUTO_IMPORT=0` le désactive.
- **Classement automatique** des produits à l'import (univers, famille, rayon) : `src/lib/import/classify.ts`.
- **Mode rayon** sur téléphone : `/rayon` (scan du code-barres ou du DataMatrix quand le navigateur le permet, fiche produit, affiche, photo de contrôle).
- **Formats d'import acceptés** (`src/lib/import/parse.ts`) : CSV/TXT (`;` `,` tabulation `|` ou colonnes fixes ; UTF-8, Windows-1252 ou UTF-16),
  XLS/XLSX/ODS (feuille la plus remplie). Lignes de titre, en-têtes répétés et lignes de total ignorés ; nombres `1 234,56`, `1.234,56`, `(12)` ;
  codes CIP avec apostrophe ou `.0` ; CIP7 rangé en référence ; ventes jour par jour additionnées par mois ; export en colonnes mensuelles
  (« Janv. 2026 », « 2026-02 »…) importé mois par mois. Les associations de colonnes corrigées à la main sont retenues par forme de fichier
  (`src/lib/import/memory.ts`, document `imap`) et réutilisées par l'import automatique.
- **Résultats des opérations** : `opsPerf` (`src/lib/modules.ts`) calcule pour chaque opération (mois en cours et 13 mois passés) les ventes de
  ses références, la vente habituelle (moyenne des 3 mois précédents) et le stock ; les écrans en tirent le suivi d'écoulement, les alertes de
  rupture et le bilan avec verdict (`ecrans/perf.js`). Bon de commande par opération dans le Plan promo (CSV, impression, copie).
- **Enregistrement sûr** : chaque document porte une version (`updated_at`) ; si un autre poste l'a modifié entre-temps, l'écran est prévenu
  (409) au lieu d'écraser, et un bandeau signale tout échec d'enregistrement.
