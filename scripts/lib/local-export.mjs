import { readFile, readdir } from "node:fs/promises";
import path from "node:path";
import { createHash } from "node:crypto";

export const exportTables = [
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
const identifier = (value) => '"' + value.replaceAll('"', '""') + '"';
const literal = (value) => "'" + value.replaceAll("'", "''") + "'";
const fingerprint = (table) =>
  `select count(*)::integer as count, md5(coalesce(string_agg(row_to_json(t)::text, E'\\n' order by row_to_json(t)::text collate "C"), '')) as checksum from ${identifier(table)} t`;

export async function createLocalExport(db, migrationsDir) {
  return db.transaction(async (tx) => {
    await tx.exec(
      "SET LOCAL TIME ZONE 'UTC'; SET LOCAL standard_conforming_strings = on;",
    );
    const { rows: applied } = await tx.query(
      "select version from schema_migrations order by version",
    );
    const files = await readdir(migrationsDir);
    let sql =
      "-- Full University Faces export. Restore ONLY into an empty database.\nBEGIN;\nSET LOCAL TIME ZONE 'UTC';\nSET LOCAL standard_conforming_strings = on;\n";
    sql +=
      "DO $$ BEGIN IF EXISTS (SELECT 1 FROM pg_tables WHERE schemaname='public') THEN RAISE EXCEPTION 'Restore requires an empty database'; END IF; END $$;\n";
    for (const { version } of applied) {
      const file = files.find(
        (name) =>
          Number(name.split("_")[0]) === version && name.endsWith(".sql"),
      );
      if (!file)
        throw new Error(`Missing migration ${version}; export cancelled.`);
      sql += (await readFile(path.join(migrationsDir, file), "utf8")) + "\n";
    }
    sql +=
      "CREATE TABLE schema_migrations(version integer primary key,applied_at timestamptz not null default now());\n";
    // Account inserts normally create blank profiles; restore the actual profiles instead.
    sql +=
      "ALTER TABLE accounts DISABLE TRIGGER USER;\nDELETE FROM app_settings;\n";
    let verification = "SET TIME ZONE 'UTC';\n";
    const manifest = {
      format: 2,
      created_at: new Date().toISOString(),
      tables: {},
      external_photos: [],
    };
    for (const table of exportTables) {
      const { rows: columns } = await tx.query(
        "select column_name from information_schema.columns where table_schema='public' and table_name=$1 order by ordinal_position",
        [table],
      );
      const names = columns.map((c) => identifier(c.column_name));
      const override = ["xp_ledger", "audit_log"].includes(table)
        ? " OVERRIDING SYSTEM VALUE"
        : "";
      const prefix = `INSERT INTO ${identifier(table)} (${names.join(",")})${override} VALUES (`;
      // PostgreSQL quotes its own values, preserving bytea, arrays, JSON and bigint exactly.
      const { rows } = await tx.query(
        `select ${literal(prefix)} || concat_ws(',', ${names.map((name) => `quote_nullable(${name})`).join(",")}) || ');' as statement from ${identifier(table)}`,
      );
      sql += rows.map((row) => row.statement).join("\n") + "\n";
      const {
        rows: [summary],
      } = await tx.query(fingerprint(table));
      manifest.tables[table] = summary;
      verification += `DO $$ DECLARE n integer; h text; BEGIN SELECT count, checksum INTO n, h FROM (${fingerprint(table)}) summary; IF n <> ${summary.count} OR h <> ${literal(summary.checksum)} THEN RAISE EXCEPTION 'Verification failed: ${table}'; END IF; END $$;\n`;
    }
    sql += "ALTER TABLE accounts ENABLE TRIGGER USER;\n";
    for (const table of ["xp_ledger", "audit_log"])
      sql += `SELECT setval(pg_get_serial_sequence('${table}','id'),greatest(coalesce((select max(id) from ${table}),0),1),exists(select 1 from ${table}));\n`;
    sql += verification + "COMMIT;\n";
    manifest.external_photos = (
      await tx.query(
        "select id, photo_url from people where photo_url ~ '^https?://' order by id",
      )
    ).rows;
    manifest.sql_sha256 = createHash("sha256").update(sql).digest("hex");
    return { sql, verification, manifest };
  });
}
