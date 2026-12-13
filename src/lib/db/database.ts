import "server-only";
import { PGlite } from "@electric-sql/pglite";
import { Pool } from "pg";
import { readFile, mkdir, open, unlink } from "node:fs/promises";
import path from "node:path";
import { demoPeople, demoSections, demoLessons } from "@/lib/data/demo";
import { defaultSettings } from "@/lib/config";
export interface Database {
  query<T extends object = Record<string, unknown>>(
    text: string,
    values?: unknown[],
  ): Promise<{ rows: T[] }>;
  transaction<T>(fn: (db: Database) => Promise<T>): Promise<T>;
}
const globals = globalThis as typeof globalThis & {
  facesDatabase?: Promise<Database>;
};
async function connect(): Promise<Database> {
  let db: Database;
  let cleanup = async () => {};
  if (process.env.DATABASE_URL) {
    const pool = new Pool({
      connectionString: process.env.DATABASE_URL,
      max: 10,
      ssl:
        process.env.DATABASE_SSL === "true"
          ? { rejectUnauthorized: true }
          : undefined,
    });
    db = {
      query: async <T extends object>(sql: string, values?: unknown[]) => ({
        rows: (await pool.query(sql, values)).rows as T[],
      }),
      transaction: async (fn) => {
        const client = await pool.connect();
        try {
          await client.query("BEGIN");
          const tx: Database = {
            query: async <T extends object>(
              sql: string,
              values?: unknown[],
            ) => ({ rows: (await client.query(sql, values)).rows as T[] }),
            transaction: async (nested) => nested(tx),
          };
          const result = await fn(tx);
          await client.query("COMMIT");
          return result;
        } catch (e) {
          await client.query("ROLLBACK");
          throw e;
        } finally {
          client.release();
        }
      },
    };
  } else {
    if (
      process.env.NODE_ENV === "production" &&
      process.env.ALLOW_LOCAL_DATABASE !== "true"
    )
      throw new Error("DATABASE_URL is required in production.");
    const dir = path.resolve(
      /* turbopackIgnore: true */ process.env.LOCAL_DATABASE_DIR ||
        ".data/postgres",
    );
    await mkdir(dir, { recursive: true });
    const lock = dir + ".owner";
    // PGlite is local-only and must never be opened by two application processes.
    try {
      const handle = await open(lock, "wx");
      await handle.writeFile(String(process.pid));
      await handle.close();
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "EEXIST") throw error;
      const pid = Number(await readFile(lock, "utf8"));
      let alive = true;
      try {
        process.kill(pid, 0);
      } catch {
        alive = false;
      }
      if (alive)
        throw new Error(
          "Local database is already open by another server. Stop that server first.",
        );
      await unlink(lock);
      const handle = await open(lock, "wx");
      await handle.writeFile(String(process.pid));
      await handle.close();
    }
    const engine = new PGlite(dir);
    await engine.waitReady;
    cleanup = async () => {
      await engine.close();
      await unlink(lock).catch(() => {});
    };
    db = {
      query: async <T extends object>(sql: string, values?: unknown[]) =>
        values
          ? { rows: (await engine.query<T>(sql, values)).rows }
          : { rows: ((await engine.exec(sql)).at(-1)?.rows || []) as T[] },
      transaction: (fn) =>
        engine.transaction(async (client) => {
          const tx: Database = {
            query: async <T extends object>(sql: string, values?: unknown[]) =>
              values
                ? { rows: (await client.query<T>(sql, values)).rows }
                : {
                    rows: ((await client.exec(sql)).at(-1)?.rows || []) as T[],
                  },
            transaction: async (nested) => nested(tx),
          };
          return fn(tx);
        }),
    };
  }
  try {
    await db.transaction(async (tx) => {
      if (process.env.DATABASE_URL)
        await tx.query("select pg_advisory_xact_lock(814209)");
      await tx.query(
        "create table if not exists schema_migrations(version integer primary key,applied_at timestamptz not null default now())",
      );
      const applied = await tx.query(
        "select version from schema_migrations where version=1",
      );
      if (!applied.rows.length) {
        // Query adapters use the simple protocol for this trusted migration file.
        await tx.query(
          await readFile(
            path.join(process.cwd(), "database/migrations/001_initial.sql"),
            "utf8",
          ),
        );
        await tx.query("insert into schema_migrations(version) values(1)");
        if (
          process.env.SEED_DEMO_DATA === "true" ||
          (!process.env.DATABASE_URL && process.env.SEED_DEMO_DATA !== "false")
        ) {
          for (const record of demoSections)
            await insert(tx, "sections", record);
          for (const record of demoPeople) await insert(tx, "people", record);
          for (const record of demoLessons) await insert(tx, "lessons", record);
        }
        await tx.query("update app_settings set value=$1 where id=1", [
          JSON.stringify(defaultSettings),
        ]);
      }
      for (const [version, file] of [
        [2, "002_scoring.sql"],
        [3, "003_rewards_ranking.sql"],
        [4, "004_public_ranking.sql"],
        [5, "005_lesson_description.sql"],
        [6, "006_gender_achievements.sql"],
      ] as const) {
        const appliedMigration = await tx.query(
          "select version from schema_migrations where version=$1",
          [version],
        );
        if (!appliedMigration.rows.length) {
          await tx.query(
            await readFile(
              path.join(process.cwd(), "database/migrations", file),
              "utf8",
            ),
          );
          await tx.query("insert into schema_migrations(version) values($1)", [
            version,
          ]);
        }
      }
      if (process.env.ADMIN_PASSWORD_HASH) {
        if (
          !/^scrypt:[a-f0-9]{32}:[a-f0-9]{64}$/.test(
            process.env.ADMIN_PASSWORD_HASH,
          )
        )
          throw new Error("Invalid ADMIN_PASSWORD_HASH format");
        await tx.query(
          "insert into accounts(login,password_hash) values('admin',$1) on conflict(login) do nothing",
          [process.env.ADMIN_PASSWORD_HASH],
        );
        await tx.query(
          "insert into admin_members(user_id) select id from accounts where login='admin' on conflict do nothing",
        );
        await tx.query(
          "update profiles set nickname='Администратор' where id=(select id from accounts where login='admin') and nickname='Новый участник'",
        );
      }
    });
  } catch (error) {
    await cleanup();
    throw error;
  }
  return db;
}
async function insert(db: Database, table: string, record: object) {
  const entries = Object.entries(record);
  await db.query(
    `insert into ${table}(${entries.map(([k]) => `"${k}"`).join(",")}) values(${entries.map((_, i) => `$${i + 1}`).join(",")})`,
    entries.map(([, v]) => v),
  );
}
export function database() {
  if (!globals.facesDatabase)
    globals.facesDatabase = connect().catch((error) => {
      delete globals.facesDatabase;
      throw error;
    });
  return globals.facesDatabase;
}
export async function query<T extends object = Record<string, unknown>>(
  sql: string,
  values?: unknown[],
) {
  return (await database()).query<T>(sql, values);
}
