import "server-only";
import path from "node:path";
import fs from "node:fs";
import { SCHEMA_SQL } from "./schema";
import { seedDemo } from "./seed";

/**
 * Accès base de données.
 * - Par défaut : PGlite (vrai PostgreSQL embarqué, persistant dans ./data/pgdata).
 * - Si DATABASE_URL est défini (ex. Supabase) : connexion PostgreSQL distante.
 */
export interface Db {
  query<T = Record<string, unknown>>(sql: string, params?: unknown[]): Promise<T[]>;
  exec(sql: string): Promise<void>;
  transaction<T>(fn: (tx: Db) => Promise<T>): Promise<T>;
}

type G = typeof globalThis & { __ptDb?: Promise<Db> };
const g = globalThis as G;

async function createPglite(): Promise<Db> {
  const { PGlite } = await import("@electric-sql/pglite");
  const dir = path.join(process.cwd(), "data", "pgdata");
  fs.mkdirSync(dir, { recursive: true });
  const pg = await PGlite.create(dir);
  const wrap = (c: { query: typeof pg.query; exec: typeof pg.exec }): Db => ({
    async query(sql, params = []) {
      const r = await c.query(sql, params as unknown[]);
      return r.rows as never[];
    },
    async exec(sql) {
      await c.exec(sql);
    },
    async transaction(fn) {
      return pg.transaction(async (tx) => fn(wrap(tx as never)));
    },
  });
  return wrap(pg);
}

async function createRemote(url: string): Promise<Db> {
  const postgres = (await import("postgres")).default;
  const sql = postgres(url, { prepare: false, max: 3, ssl: url.includes("localhost") ? false : "require" });
  const wrap = (c: typeof sql): Db => ({
    async query(q, params = []) {
      return (await c.unsafe(q, params as never[])) as never[];
    },
    async exec(q) {
      await c.unsafe(q);
    },
    async transaction(fn) {
      return (await sql.begin(async (tx) => fn(wrap(tx as never)))) as never;
    },
  });
  return wrap(sql);
}

async function init(): Promise<Db> {
  const url = process.env.DATABASE_URL;
  const db = url ? await createRemote(url) : await createPglite();
  await db.exec(SCHEMA_SQL);
  const [{ n }] = await db.query<{ n: number }>("select count(*)::int as n from pharmacies");
  if (n === 0) await seedDemo(db);
  // import Winpharma automatique (dossier surveillé) sur l'installation locale
  if (!process.env.VERCEL) import("../import/auto").then((m) => m.startAutoImport()).catch(() => {});
  return db;
}

export function getDb(): Promise<Db> {
  if (!g.__ptDb) g.__ptDb = init();
  return g.__ptDb;
}
