import { readFile, open, rename, unlink } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import path from "node:path";
import type { Database } from "@/lib/db/database";

// Server-only helpers. The file is the authoritative credential in Docker.
const pattern = /^scrypt:[a-f0-9]{32}:[a-f0-9]{64}$/;
export async function readOwnerHash() {
  const file = process.env.ADMIN_PASSWORD_FILE;
  if (!file) return process.env.ADMIN_PASSWORD_HASH;
  const content = await readFile(file, "utf8");
  const entries = content.split(/\r?\n/).filter((line) => line.startsWith("ADMIN_PASSWORD_HASH="));
  const hash = entries[0]?.slice("ADMIN_PASSWORD_HASH=".length).trim();
  if (entries.length !== 1 || !hash || !pattern.test(hash))
    throw new Error("Invalid administrator password configuration");
  return hash;
}

export async function writeOwnerHash(hash: string) {
  const file = process.env.ADMIN_PASSWORD_FILE;
  if (!file || !pattern.test(hash)) throw new Error("Invalid owner password file configuration");
  const temp = `${file}.${randomUUID()}.tmp`;
  try {
    const handle = await open(temp, "wx", 0o600);
    try {
      await handle.writeFile(`ADMIN_PASSWORD_HASH=${hash}\n`);
      await handle.sync();
    } finally {
      await handle.close();
    }
    await rename(temp, file);
    // Persist the directory entry on the Linux deployment host.
    if (process.platform !== "win32") {
      const directory = await open(path.dirname(file), "r");
      try { await directory.sync(); } finally { await directory.close(); }
    }
  } finally {
    await unlink(temp).catch(() => {});
  }
}

export async function syncOwnerPassword(tx: Pick<Database, "query">) {
  const hash = await readOwnerHash();
  if (!hash) return;
  if (!pattern.test(hash)) throw new Error("Invalid ADMIN_PASSWORD_HASH format");
  await tx.query(
    "insert into accounts(login,password_hash) values('admin',$1) on conflict(login) do nothing",
    [hash],
  );
  if (process.env.ADMIN_PASSWORD_FILE) {
    const { rows } = await tx.query<{ id: string }>(
      "update accounts set password_hash=$1 where login='admin' and password_hash is distinct from $1 returning id",
      [hash],
    );
    if (rows.length) {
      await tx.query("delete from auth_sessions where user_id=$1", [rows[0].id]);
      await tx.query("delete from auth_limits where key=$1 or key like $2", ["login:admin", "login:%:admin"]);
      console.info("Administrator password synchronized");
    }
  }
  await tx.query("insert into admin_members(user_id) select id from accounts where login='admin' on conflict do nothing");
  await tx.query("update profiles set nickname='Администратор' where id=(select id from accounts where login='admin') and nickname='Новый участник'");
}
