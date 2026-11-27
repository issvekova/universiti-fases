// Stop the development server before running this script.
import { PGlite } from "@electric-sql/pglite";
import { readFile, mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
const dir = path.resolve(process.env.LOCAL_DATABASE_DIR || ".data/postgres");
try {
  const pid = Number(await readFile(dir + ".owner", "utf8"));
  let alive = true;
  try {
    process.kill(pid, 0);
  } catch {
    alive = false;
  }
  if (alive)
    throw new Error(
      "Stop the application before exporting the local database.",
    );
} catch (e) {
  if (e.code !== "ENOENT") throw e;
}
const pg = new PGlite(dir);
await pg.waitReady;
const tables = [
  "accounts",
  "profiles",
  "admin_members",
  "sections",
  "people",
  "lessons",
  "app_settings",
  "game_sessions",
  "question_attempts",
  "xp_ledger",
  "lesson_completions",
  "audit_log",
  "uploads",
  "schema_migrations",
];
let sql =
  "BEGIN;\nCREATE TABLE IF NOT EXISTS schema_migrations(version integer primary key,applied_at timestamptz not null default now());\n";
const quote = (value) =>
  value === null
    ? "NULL"
    : typeof value === "boolean"
      ? String(value)
      : typeof value === "number" || typeof value === "bigint"
        ? String(value)
        : "'" + String(value).replaceAll("'", "''") + "'";
for (const table of tables) {
  const { rows } = await pg.query(
    `select row_to_json(t)::text as record from "${table}" t`,
  );
  for (const row of rows) {
    const record = JSON.parse(row.record);
    const keys = Object.keys(record);
    const jsonColumns = new Set([
      "progress",
      "questions",
      "public_questions",
      "settings",
      "answers",
      "attempts",
      "result",
      "value",
      "payload",
    ]);
    const values = keys.map((key) => {
      const value = record[key];
      if (value === null) return "NULL";
      if (["person_ids", "types"].includes(key))
        return (
          "ARRAY[" +
          value.map(quote).join(",") +
          "]::" +
          (key === "person_ids" ? "uuid[]" : "text[]")
        );
      return quote(jsonColumns.has(key) ? JSON.stringify(value) : value);
    });
    sql += `INSERT INTO "${table}" (${keys.map((k) => '"' + k + '"').join(",")}) ${["xp_ledger", "audit_log"].includes(table) ? "OVERRIDING SYSTEM VALUE " : ""}VALUES (${values.join(",")}) ON CONFLICT DO NOTHING;\n`;
  }
}
sql += `SELECT setval(pg_get_serial_sequence('xp_ledger','id'),greatest(coalesce((select max(id) from xp_ledger),0),1),true);\nSELECT setval(pg_get_serial_sequence('audit_log','id'),greatest(coalesce((select max(id) from audit_log),0),1),true);\nCOMMIT;\n`;
await mkdir(".backups", { recursive: true });
const target = path.resolve(".backups/local-export.sql");
await writeFile(target, sql);
await pg.close();
console.log(
  "Export saved to .backups/local-export.sql. Keep it private: it contains user data.",
);
