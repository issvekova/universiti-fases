import { it, expect, vi } from "vitest";
import { PGlite } from "@electric-sql/pglite";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { hashPassword, verifyPassword } from "@/lib/auth/password";
import { readOwnerHash, writeOwnerHash, syncOwnerPassword } from "@/lib/auth/owner";
import type { Database } from "@/lib/db/database";

it("persists and rotates only the administrator hash and revokes sessions only when needed", async () => {
  const dir = await mkdtemp(path.join(tmpdir(), "faces-owner-"));
  const file = path.join(dir, ".env");
  vi.stubEnv("ADMIN_PASSWORD_FILE", file);
  const db = new PGlite();
  try {
    await db.exec("create role authenticated; grant usage on schema public to authenticated;");
    await db.exec(readFileSync("database/migrations/001_initial.sql", "utf8"));
    const old = await hashPassword("OwnerFixture-Old");
    const next = await hashPassword("OwnerFixture-New");
    const sync = () => db.transaction(async (client) => {
      const tx: Pick<Database, "query"> = {
        query: async <T extends object>(sql: string, values?: unknown[]) => ({ rows: (await client.query<T>(sql, values)).rows }),
      };
      await syncOwnerPassword(tx);
    });
    const getOwner = async () => (await db.query<{ id: string; password_hash: string }>("select id,password_hash from accounts where login='admin'")).rows[0];
    const sessions = async () => (await db.query<{ token_hash: string }>("select token_hash from auth_sessions order by token_hash")).rows.map((r) => r.token_hash);
    await writeOwnerHash(old);
    expect(await readOwnerHash()).toBe(old);
    await sync();
    const owner = await getOwner();
    const student = (await db.query<{ id: string }>("insert into accounts(login,password_hash) values('student',$1) returning id", [old])).rows[0];
    await db.query("insert into auth_sessions(token_hash,user_id,expires_at) values('owner',$1,now()+interval '1 day'),('student',$2,now()+interval '1 day')", [owner.id, student.id]);
    await db.query("update profiles set nickname='Owner name' where id=$1", [owner.id]);
    await sync();
    expect(await sessions()).toEqual(["owner", "student"]);
    await expect(writeOwnerHash("invalid")).rejects.toThrow();
    expect(await readOwnerHash()).toBe(old);
    await writeOwnerHash(next);
    expect(await readFile(file, "utf8")).toBe(`ADMIN_PASSWORD_HASH=${next}\n`);
    await sync();
    const changed = await getOwner();
    expect(changed.id).toBe(owner.id);
    expect(await verifyPassword("OwnerFixture-New", changed.password_hash)).toBe(true);
    expect(await verifyPassword("OwnerFixture-Old", changed.password_hash)).toBe(false);
    expect(await sessions()).toEqual(["student"]);
    expect((await db.query("select password_hash from accounts where id=$1", [student.id])).rows).toEqual([{ password_hash: old }]);
    expect((await db.query("select nickname from profiles where id=$1", [owner.id])).rows).toEqual([{ nickname: "Owner name" }]);
    expect((await db.query("select user_id from admin_members")).rows).toEqual([{ user_id: owner.id }]);
    await db.query("insert into auth_sessions(token_hash,user_id,expires_at) values('new-owner',$1,now()+interval '1 day')", [owner.id]);
    await sync();
    expect(await sessions()).toEqual(["new-owner", "student"]);
  } finally {
    vi.unstubAllEnvs();
    await db.close();
    await rm(dir, { recursive: true, force: true });
  }
}, 30000);
