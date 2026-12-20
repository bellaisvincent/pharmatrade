// Schéma PostgreSQL de Pharma Trade.
// Compatible PGlite (base locale embarquée) et Supabase / PostgreSQL.
// Toutes les tables métier portent un pharmacy_id : modèle multi-pharmacies.
export const SCHEMA_SQL = /* sql */ `
create table if not exists pharmacies (
  id serial primary key,
  name text not null,
  city text,
  sales_area_m2 numeric(8,2) default 120,
  created_at timestamptz default now()
);

create table if not exists app_users (
  id serial primary key,
  name text not null,
  email text unique not null,
  created_at timestamptz default now()
);

create table if not exists memberships (
  user_id int references app_users(id) on delete cascade,
  pharmacy_id int references pharmacies(id) on delete cascade,
  role text not null default 'titulaire', -- titulaire | adjoint | preparateur | lecture
  primary key (user_id, pharmacy_id)
);

create table if not exists universes (
  id serial primary key,
  pharmacy_id int not null references pharmacies(id) on delete cascade,
  name text not null,
  color text not null default '#16a34a',
  unique (pharmacy_id, name)
);

create table if not exists families (
  id serial primary key,
  pharmacy_id int not null references pharmacies(id) on delete cascade,
  universe_id int references universes(id) on delete set null,
  name text not null,
  unique (pharmacy_id, name)
);

create table if not exists brands (
  id serial primary key,
  pharmacy_id int not null references pharmacies(id) on delete cascade,
  name text not null,
  laboratory text,
  priority boolean default false,
  unique (pharmacy_id, name)
);

create table if not exists products (
  id serial primary key,
  pharmacy_id int not null references pharmacies(id) on delete cascade,
  ean text,
  reference text,
  name text not null,
  brand_id int references brands(id) on delete set null,
  family_id int references families(id) on delete set null,
  universe_id int references universes(id) on delete set null,
  purchase_price_ht numeric(10,3) not null default 0,  -- prix d'achat HT net
  sale_price_ttc numeric(10,3) not null default 0,     -- prix de vente public TTC
  vat_rate numeric(5,2) not null default 20,           -- TVA en %
  stock int not null default 0,
  updated_at timestamptz default now(),
  unique (pharmacy_id, ean)
);
create index if not exists products_pharmacy_idx on products(pharmacy_id);
-- Classement automatique (rayon, source, confiance) : corrigeable dans le catalogue
alter table products add column if not exists rayon text;
alter table products add column if not exists class_auto boolean not null default false;
alter table products add column if not exists class_conf int;
alter table products add column if not exists class_why text;

-- Ventes agrégées par mois (format le plus courant des exports Winpharma).
create table if not exists sales (
  id serial primary key,
  pharmacy_id int not null references pharmacies(id) on delete cascade,
  product_id int not null references products(id) on delete cascade,
  month date not null, -- premier jour du mois
  quantity int not null default 0,
  revenue_ht numeric(12,2) not null default 0,
  margin_ht numeric(12,2) not null default 0,
  unique (product_id, month)
);
create index if not exists sales_pharmacy_month_idx on sales(pharmacy_id, month);

-- Plan 2D : une pharmacie a un plan ; les éléments sont en centimètres.
create table if not exists floor_plans (
  id serial primary key,
  pharmacy_id int not null unique references pharmacies(id) on delete cascade,
  width_cm int not null default 1400,
  height_cm int not null default 1000,
  background_data_url text,
  background_opacity numeric(3,2) default 0.5,
  updated_at timestamptz default now()
);

-- Contour des murs (polygone en cm) et tracés de fond importés (DXF).
alter table floor_plans add column if not exists outline jsonb;
alter table floor_plans add column if not exists bg_lines jsonb;

create table if not exists plan_elements (
  id serial primary key,
  pharmacy_id int not null references pharmacies(id) on delete cascade,
  kind text not null, -- mur | gondole | lineaire_mural | comptoir | tg | bac | espace | circulation | entree | vitrine
  label text not null default '',
  x_cm numeric(8,1) not null default 0,
  y_cm numeric(8,1) not null default 0,
  width_cm numeric(8,1) not null default 100,
  height_cm numeric(8,1) not null default 50,
  rotation numeric(6,2) not null default 0,
  universe_id int references universes(id) on delete set null,
  color text,
  shelves int default 5, -- nombre d'étagères pour calcul du linéaire développé
  points jsonb          -- pour le circuit client (polyligne)
);
create index if not exists plan_elements_pharmacy_idx on plan_elements(pharmacy_id);

-- Plan commercial annuel : stratégie, objectifs et budget.
create table if not exists commercial_plans (
  id serial primary key,
  pharmacy_id int not null references pharmacies(id) on delete cascade,
  year int not null,
  strategy text not null default 'equilibree', -- rentabilite | volume | equilibree
  tg_per_month int not null default 4,
  bacs_per_month int not null default 2,
  unique (pharmacy_id, year)
);

-- Objectifs commerciaux (mensuels ou thématiques).
create table if not exists objectives (
  id serial primary key,
  pharmacy_id int not null references pharmacies(id) on delete cascade,
  year int not null,
  month int not null check (month between 1 and 12),
  label text not null,
  target_revenue_ht numeric(12,2) default 0,
  target_margin_ht numeric(12,2) default 0,
  promo_budget numeric(12,2) default 0,
  universe_id int references universes(id) on delete set null
);
create index if not exists objectives_pharmacy_idx on objectives(pharmacy_id, year, month);

-- Opérations commerciales : TG, bacs, animations, promotions, déstockage.
-- Fonctionnalité centrale : objectif + emplacement plan 2D + dates.
create table if not exists operations (
  id serial primary key,
  pharmacy_id int not null references pharmacies(id) on delete cascade,
  kind text not null default 'tg', -- tg | bac | animation | promotion | destockage
  title text not null,
  theme text,
  brand_id int references brands(id) on delete set null,
  objective_id int references objectives(id) on delete set null,
  plan_element_id int references plan_elements(id) on delete set null,
  start_date date not null,
  end_date date not null,
  discount_pct numeric(5,2) default 0,
  budget numeric(12,2) default 0,      -- budget promo engagé (remises, PLV, animation)
  target_revenue_ht numeric(12,2) default 0,
  strategy text,
  notes text,
  created_at timestamptz default now(),
  check (end_date >= start_date)
);
create index if not exists operations_pharmacy_idx on operations(pharmacy_id, start_date);

create table if not exists operation_products (
  operation_id int references operations(id) on delete cascade,
  product_id int references products(id) on delete cascade,
  promo_price_ttc numeric(10,3), -- null = prix catalogue moins remise de l'opération
  purchase_price_ht numeric(10,3), -- null = prix d'achat catalogue
  qty_ordered int default 0,
  qty_sold int default 0,
  primary key (operation_id, product_id)
);

create table if not exists imports_log (
  id serial primary key,
  pharmacy_id int not null references pharmacies(id) on delete cascade,
  filename text,
  kind text,
  rows_read int,
  products_created int,
  products_updated int,
  sales_rows int,
  created_at timestamptz default now()
);

-- Données des écrans (plan, opérations, planogrammes, affiches, accords labos, commandes) : un document JSON par pharmacie et par module
create table if not exists docs (
  pharmacy_id int not null references pharmacies(id) on delete cascade,
  k text not null,
  v jsonb not null,
  updated_at timestamptz default now(),
  primary key (pharmacy_id, k)
);
`;
