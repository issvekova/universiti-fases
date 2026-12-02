import { it, expect } from "vitest";
import { PGlite } from "@electric-sql/pglite";
import { readFile, readdir } from "node:fs/promises";
import path from "node:path";
import { createHash } from "node:crypto";
import { createLocalExport } from "../scripts/lib/local-export.mjs";

it("restores 300 accounts, exact people, uploaded bytes, settings and progress into an empty database", async () => {
  const source = new PGlite();
  const restored = new PGlite();
  const migrations = path.resolve("database/migrations");
  try {
    await source.exec(
      "create table schema_migrations(version integer primary key,applied_at timestamptz not null default now());",
    );
    for (const file of (await readdir(migrations))
      .filter((file) => file.endsWith(".sql"))
      .sort()) {
      await source.exec(await readFile(path.join(migrations, file), "utf8"));
      await source.query("insert into schema_migrations(version) values($1)", [
        Number(file.split("_")[0]),
      ]);
    }
    await source.exec(
      "insert into accounts(login,password_hash) select 'user' || n, 'test-hash' from generate_series(1,300) n; update profiles set nickname='Иван О''Брайен',xp=123,progress=jsonb_set(progress,'{total}','17'); update app_settings set value='{\"title\":\"Мой университет\",\"xp_first\":42}'::jsonb;",
    );
    const section = crypto.randomUUID();
    const upload = crypto.randomUUID();
    const person = crypto.randomUUID();
    await source.query(
      "insert into sections(id,slug,title) values($1,'test','Тест')",
      [section],
    );
    const bytes = new Uint8Array([0, 1, 39, 92, 127, 128, 255]);
    await source.query("insert into uploads(id,content) values($1,$2)", [
      upload,
      bytes,
    ]);
    await source.query(
      "insert into people(id,section_id,first_name,last_name,role,photo_url,bio,focus_x,focus_y,published) values($1,$2,'Мария','О''Брайен','Руководитель',$3,$4,19,83,true)",
      [
        person,
        section,
        `/api/uploads/${upload}`,
        "Кириллица\nАпостроф ' и слеш \\",
      ],
    );
    await source.query(
      "insert into lessons(section_id,slug,title,person_ids,types) values($1,'lesson','Урок',$2,$3)",
      [section, [person], ["name", "role"]],
    );
    await source.exec(
      "insert into xp_ledger(user_id,event_key,amount) select id,'test',123 from accounts; insert into auth_sessions(token_hash,user_id,expires_at) select 'token',id,now()+interval '1 day' from accounts limit 1;",
    );
    const exported = await createLocalExport(source, migrations);
    expect(exported.manifest.tables.accounts.count).toBe(300);
    expect(exported.manifest.sql_sha256).toBe(
      createHash("sha256").update(exported.sql).digest("hex"),
    );
    await restored.exec(exported.sql);
    await restored.exec(exported.verification);
    expect((await restored.query("select content from uploads")).rows).toEqual([
      { content: bytes },
    ]);
    expect((await restored.query("select * from people")).rows).toEqual(
      (await source.query("select * from people")).rows,
    );
    expect(
      (
        await restored.query(
          "select count(*)::int as n from profiles where xp=123 and progress->>'total'='17'",
        )
      ).rows,
    ).toEqual([{ n: 300 }]);
    expect(
      (await restored.query("select count(*)::int as n from auth_sessions"))
        .rows,
    ).toEqual([{ n: 0 }]);
    // Future registrations still create profiles, and identity sequences advance.
    await restored.exec(
      "insert into accounts(login,password_hash) values('newuser','test'); insert into xp_ledger(user_id,event_key,amount) select id,'new',1 from accounts where login='newuser';",
    );
    expect(
      (await restored.query("select max(id)::int as n from xp_ledger")).rows,
    ).toEqual([{ n: 301 }]);
    await expect(restored.exec(exported.sql)).rejects.toThrow(
      "Restore requires an empty database",
    );
    await restored.exec("ROLLBACK");
    await restored.exec("update people set focus_x=20");
    await expect(restored.exec(exported.verification)).rejects.toThrow(
      "Verification failed",
    );
  } finally {
    await source.close();
    await restored.close();
  }
}, 60000);
