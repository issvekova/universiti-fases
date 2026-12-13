import { it, expect } from "vitest";
import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import { emptyProgress } from "@/lib/config";

it("adds awards to existing accounts, preserves XP and dates, and awards later progress", async () => {
  const db = new PGlite();
  try {
    await db.exec(readFileSync("database/migrations/001_initial.sql", "utf8"));
    await db.exec(
      "insert into accounts(login,password_hash) values('awardtest','fixture');",
    );
    const progress = {
      ...emptyProgress(),
      studied: Array.from({ length: 50 }, (_, i) => String(i)),
      correct: 100,
      exam_best: 99,
      achievement_dates: { first: "2026-01-01" },
    };
    await db.query("update profiles set xp=123,progress=$1", [
      JSON.stringify(progress),
    ]);
    await db.exec(
      readFileSync("database/migrations/006_gender_achievements.sql", "utf8"),
    );
    const read = async () =>
      (
        await db.query<{
          xp: number;
          progress: typeof progress & {
            achievement_dates: Record<string, string>;
          };
        }>("select xp,progress from profiles")
      ).rows[0];
    const after = await read();
    expect(after.xp).toBe(123);
    expect(after.progress.studied).toEqual(progress.studied);
    expect(after.progress.achievement_dates.first).toBe("2026-01-01");
    for (const id of ["circle25", "circle50", "correct100"])
      expect(after.progress.achievement_dates[id]).toBeTruthy();
    expect(after.progress.achievement_dates.exam100).toBeUndefined();
    await db.exec(
      "update profiles set progress=jsonb_set(progress,'{exam_best}','100');",
    );
    const completed = await read();
    expect(completed.progress.achievement_dates.exam100).toBeTruthy();
    await db.exec("update profiles set progress=progress;");
    expect(await read()).toEqual(completed);
  } finally {
    await db.close();
  }
}, 30000);
