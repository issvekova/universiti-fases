// Stop the application first. Never open the same PGlite directory twice.
import { PGlite } from "@electric-sql/pglite";
import {
  readFile,
  mkdir,
  writeFile,
  stat,
  open,
  unlink,
} from "node:fs/promises";
import path from "node:path";
import { createLocalExport } from "./lib/local-export.mjs";

try {
  process.loadEnvFile(".env.local");
} catch (error) {
  if (error.code !== "ENOENT") throw error;
}
if (process.env.DATABASE_URL)
  throw new Error(
    "This script exports local PGlite only. Use pg_dump for PostgreSQL.",
  );
const dir = path.resolve(process.env.LOCAL_DATABASE_DIR || ".data/postgres");
// Fail on a wrong path instead of creating an empty database.
await stat(path.join(dir, "PG_VERSION"));
const lock = dir + ".owner";
try {
  const pid = Number(await readFile(lock, "utf8"));
  if (!Number.isSafeInteger(pid) || pid <= 0)
    throw new Error("Invalid database lock; export cancelled.");
  try {
    process.kill(pid, 0);
    throw new Error(
      "Stop the application before exporting the local database.",
    );
  } catch (error) {
    if (error.code !== "ESRCH") throw error;
  }
  await unlink(lock);
} catch (error) {
  if (error.code !== "ENOENT") throw error;
}
const handle = await open(lock, "wx");
await handle.writeFile(String(process.pid));
await handle.close();
let pg;
try {
  pg = new PGlite(dir);
  await pg.waitReady;
  const result = await createLocalExport(
    pg,
    path.resolve("database/migrations"),
  );
  const stamp = new Date().toISOString().replaceAll(/[:.]/g, "-");
  const target = path.resolve(".backups", `transfer-${stamp}`);
  await mkdir(target, { recursive: true });
  await writeFile(path.join(target, "local-export.sql"), result.sql, {
    flag: "wx",
  });
  await writeFile(path.join(target, "verify-export.sql"), result.verification, {
    flag: "wx",
  });
  await writeFile(
    path.join(target, "manifest.json"),
    JSON.stringify(result.manifest, null, 2),
    { flag: "wx" },
  );
  console.log(`Export saved to ${target}`);
  console.log(
    `People: ${result.manifest.tables.people.count}; photos: ${result.manifest.tables.uploads.count}; accounts: ${result.manifest.tables.accounts.count}.`,
  );
  console.log(
    `External photo URLs: ${result.manifest.external_photos.length}. Their image files are not included; upload them through the admin panel before the final export.`,
  );
  console.log(
    "Keep this folder private: it contains account hashes and personal data. Restore the SQL into an EMPTY database; it includes the schema and verifies all exported rows.",
  );
} finally {
  if (pg) await pg.close();
  await unlink(lock);
}
