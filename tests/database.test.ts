import { beforeAll, afterAll, it, expect } from "vitest";
import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import { demoPeople, demoSections, demoLessons } from "@/lib/data/demo";
import { defaultSettings } from "@/lib/config";
import { generateQuestions, publicQuestion } from "@/lib/game/engine";
import type { Question } from "@/types";
const db = new PGlite();
const uid = "40000000-0000-4000-8000-000000000001";
const other = "40000000-0000-4000-8000-000000000002";
beforeAll(async () => {
  await db.exec(
    "create role authenticated; grant usage on schema public to authenticated;",
  );
  await db.exec(readFileSync("database/migrations/001_initial.sql", "utf8"));
  await db.exec(readFileSync("database/migrations/002_scoring.sql", "utf8"));
  await db.exec(
    readFileSync("database/migrations/003_rewards_ranking.sql", "utf8"),
  );
  await db.exec(
    readFileSync("database/migrations/004_public_ranking.sql", "utf8"),
  );
  await db.exec(
    readFileSync("database/migrations/005_lesson_description.sql", "utf8"),
  );
  await db.exec(
    readFileSync("database/migrations/006_gender_achievements.sql", "utf8"),
  );
  await db.query(
    "insert into accounts(id,login,password_hash) values($1,'user1','test'),($2,'user2','test')",
    [uid, other],
  );
  await db.query(
    "insert into sections(id,slug,title,published) values($1,$2,$3,true)",
    [demoSections[0].id, "test", "Test"],
  );
  await db.query(
    "insert into lessons(id,slug,section_id,title,published) values($1,$2,$3,$4,true)",
    [demoLessons[0].id, "lesson", demoSections[0].id, "Lesson"],
  );
}, 30000);
afterAll(async () => {
  await db.close();
});
async function start(
  mode = "lesson",
  count = 2,
  user = uid,
  fixed?: Question[],
) {
  const questions =
    fixed ?? generateQuestions(demoPeople.slice(0, 10), ["name"], count);
  const id = crypto.randomUUID();
  await db.query(
    "insert into game_sessions(id,user_id,mode,lesson_id,questions,public_questions,settings,total_lessons) values($1,$2,$3,$4,$5,$6,$7,1)",
    [
      id,
      user,
      mode,
      mode === "lesson" ? demoLessons[0].id : null,
      JSON.stringify(questions),
      JSON.stringify(questions.map(publicQuestion)),
      JSON.stringify(defaultSettings),
    ],
  );
  return { id, questions };
}
async function answer(
  session: string,
  index: number,
  value: string,
  request = crypto.randomUUID(),
  user = uid,
  skip = false,
) {
  return (
    await db.query<{
      response: {
        xp: number;
        finished: boolean;
        retry: boolean;
        answer?: string;
      };
    }>("select submit_game_answer($1,$2,$3,$4,$5,$6) response", [
      user,
      session,
      index,
      value,
      request,
      skip,
    ])
  ).rows[0].response;
}
it("executes migration and atomically completes a lesson without duplicate XP", async () => {
  const s = await start();
  const request = crypto.randomUUID();
  const first = await answer(s.id, 0, s.questions[0].answer, request);
  expect(first.xp).toBe(10);
  expect(await answer(s.id, 0, s.questions[0].answer, request)).toEqual(first);
  await answer(s.id, 1, s.questions[1].answer);
  const profile = (
    await db.query<{
      xp: number;
      progress: { lessons: string[]; total: number };
    }>("select xp,progress from profiles where id=$1", [uid])
  ).rows[0];
  expect(profile.xp).toBe(70);
  expect(profile.progress.lessons).toHaveLength(1);
  expect(profile.progress.total).toBe(2);
  await expect(answer(s.id, 1, s.questions[1].answer)).rejects.toThrow();
});
it("blocks another account and out-of-order requests", async () => {
  const s = await start("practice");
  await expect(answer(s.id, 1, s.questions[1].answer)).rejects.toThrow();
  await expect(
    answer(s.id, 0, s.questions[0].answer, crypto.randomUUID(), other),
  ).rejects.toThrow();
});
it("withholds exam answers and rewards every perfect exam exactly once", async () => {
  for (let n = 0; n < 2; n++) {
    const s = await start("exam", 1, other);
    const request = crypto.randomUUID();
    const r = await answer(s.id, 0, s.questions[0].answer, request, other);
    expect(r).not.toHaveProperty("answer");
    expect(r.finished).toBe(true);
    expect(
      await answer(s.id, 0, s.questions[0].answer, request, other),
    ).toEqual(r);
  }
  expect(
    (
      await db.query<{ xp: number }>("select xp from profiles where id=$1", [
        other,
      ])
    ).rows[0].xp,
  ).toBe(300);
});

async function newUser() {
  const id = crypto.randomUUID();
  await db.query(
    "insert into accounts(id,login,password_hash) values($1,$2,'test')",
    [id, id.slice(0, 30)],
  );
  return id;
}
async function xp(user: string) {
  return (
    await db.query<{ xp: number }>("select xp from profiles where id=$1", [
      user,
    ])
  ).rows[0].xp;
}
it("awards every exam reward tier at exact thresholds", async () => {
  const user = await newUser();
  for (const [correct, reward] of [
    [9, 0],
    [10, 20],
    [12, 20],
    [13, 50],
    [15, 50],
    [16, 100],
    [17, 100],
    [18, 120],
    [19, 120],
    [20, 150],
  ]) {
    const before = await xp(user);
    const questions = generateQuestions(demoPeople, ["name"], 20);
    const s = await start("exam", 20, user, questions);
    for (const [i, q] of s.questions.entries()) {
      await answer(
        s.id,
        i,
        i < correct ? q.answer : q.options.find((o) => o.id !== q.answer)!.id,
        crypto.randomUUID(),
        user,
      );
    }
    expect((await xp(user)) - before).toBe(reward);
  }
});
it("tops up 5 to 10 only in mistakes mode, and never pays the same recovery twice", async () => {
  const user = await newUser();
  const s = await start("practice", 1, user);
  const q = s.questions[0];
  await answer(
    s.id,
    0,
    q.options.find((o) => o.id !== q.answer)!.id,
    crypto.randomUUID(),
    user,
  );
  expect((await answer(s.id, 0, q.answer, crypto.randomUUID(), user)).xp).toBe(
    5,
  );
  // Two simultaneous recovery sessions must share one lifetime question cap.
  const a = await start("mistakes", 1, user, [q]);
  const b = await start("mistakes", 1, user, [q]);
  const responses = await Promise.all([
    answer(a.id, 0, q.answer, crypto.randomUUID(), user),
    answer(b.id, 0, q.answer, crypto.randomUUID(), user),
  ]);
  expect(responses.map((r) => r.xp).sort()).toEqual([0, 5]);
  const repeat = await start("practice", 1, user, [q]);
  expect(
    (await answer(repeat.id, 0, q.answer, crypto.randomUUID(), user)).xp,
  ).toBe(0);
  expect(await xp(user)).toBe(10);
});
it("ordinary repeats cannot top up; failed recovery can be tried again later", async () => {
  const user = await newUser();
  const s = await start("practice", 1, user);
  const q = s.questions[0];
  const wrong = q.options.find((o) => o.id !== q.answer)!.id;
  await answer(s.id, 0, wrong, crypto.randomUUID(), user);
  await answer(s.id, 0, q.answer, crypto.randomUUID(), user);
  const repeat = await start("practice", 1, user, [q]);
  expect(
    (await answer(repeat.id, 0, q.answer, crypto.randomUUID(), user)).xp,
  ).toBe(0);
  const recovery = await start("mistakes", 1, user, [q]);
  await answer(recovery.id, 0, wrong, crypto.randomUUID(), user);
  expect(
    (await answer(recovery.id, 0, q.answer, crypto.randomUUID(), user)).xp,
  ).toBe(0);
  const next = await start("mistakes", 1, user, [q]);
  expect(
    (await answer(next.id, 0, q.answer, crypto.randomUUID(), user)).xp,
  ).toBe(5);
  expect(await xp(user)).toBe(10);
});
it("recovers a zero-point question and excludes exam attempts from initial learning XP", async () => {
  const user = await newUser();
  const s = await start("exam", 1, user);
  const q = s.questions[0];
  const wrong = q.options.find((o) => o.id !== q.answer)!.id;
  await answer(s.id, 0, wrong, crypto.randomUUID(), user);
  const practice = await start("practice", 1, user, [q]);
  expect(
    (await answer(practice.id, 0, q.answer, crypto.randomUUID(), user)).xp,
  ).toBe(10);
  const zeroUser = await newUser();
  const zero = await start("practice", 1, zeroUser, [q]);
  await answer(zero.id, 0, wrong, crypto.randomUUID(), zeroUser);
  await answer(zero.id, 0, wrong, crypto.randomUUID(), zeroUser);
  expect(
    (await answer(zero.id, 0, q.answer, crypto.randomUUID(), zeroUser)).xp,
  ).toBe(0);
  const recovery = await start("mistakes", 1, zeroUser, [q]);
  expect(
    (await answer(recovery.id, 0, q.answer, crypto.randomUUID(), zeroUser)).xp,
  ).toBe(10);
  expect(await xp(zeroUser)).toBe(10);
});
it("prevents client role from modifying XP, roles or reading answer keys", async () => {
  await db.exec(`set role authenticated;`);
  await expect(db.exec("update profiles set xp=99999")).rejects.toThrow();
  await expect(
    db.exec("select questions from game_sessions"),
  ).rejects.toThrow();
  await expect(
    db.query("insert into admin_members values($1)", [uid]),
  ).rejects.toThrow();
  await expect(
    db.query("select award_xp($1,$2,100,null)", [uid, "fraud"]),
  ).rejects.toThrow();
  await db.exec("reset role");
});
it("keeps credentials out of ranking and includes legacy hidden accounts", async () => {
  await db.query("update profiles set public_ranking=false where id=$1", [uid]);
  const rows = (
    await db.query<Record<string, unknown>>(
      "select * from get_leaderboard(0,20)",
    )
  ).rows;
  expect(rows.some((row) => row.id === uid)).toBe(true);
  expect(Object.keys(rows[0]).sort()).toEqual([
    "accuracy",
    "exam_accuracy",
    "exam_count",
    "id",
    "nickname",
    "rank",
    "xp",
  ]);
  expect(rows.find((row) => row.id === uid)?.exam_accuracy).toBeNull();
  expect(rows.find((row) => row.id === uid)?.exam_count).toBe(0);
});

it("ranks all accounts with existing XP and averages only the five latest completed exams", async () => {
  const user = await newUser();
  await db.query("update profiles set xp=65 where id=$1", [user]);
  expect(
    (await db.query("select * from my_rank($1)", [user])).rows,
  ).toHaveLength(1);
  for (let i = 0; i < 6; i++) {
    const s = await start("exam", 1, user);
    await db.query(
      "update game_sessions set complete=true,result=$2,completed_at=$3 where id=$1",
      [
        s.id,
        JSON.stringify({ accuracy: i * 20 }),
        new Date(2026, 0, i + 1).toISOString(),
      ],
    );
  }
  await start("exam", 1, user); // Unfinished exams do not count.
  await db.query("update profiles set public_ranking=true where id=$1", [user]);
  const row = (
    await db.query<{ xp: number; exam_accuracy: number; exam_count: number }>(
      "select * from my_rank($1)",
      [user],
    )
  ).rows[0];
  expect(row).toMatchObject({ xp: 65, exam_accuracy: 60, exam_count: 5 });
  await db.query("update profiles set public_ranking=false where id=$1", [
    user,
  ]);
  expect(
    (await db.query("select * from my_rank($1)", [user])).rows,
  ).toHaveLength(1);
  expect(await xp(user)).toBe(65);
});

it("excludes the administrator even with the most XP and leaves no gaps in ranks", async () => {
  const admin = await newUser();
  await db.query("insert into admin_members(user_id) values($1)", [admin]);
  await db.query(
    "update profiles set xp=99999,public_ranking=true where id=$1",
    [admin],
  );
  expect(
    (await db.query("select * from my_rank($1)", [admin])).rows,
  ).toHaveLength(0);
  const { rows } = await db.query<{ id: string; rank: number }>(
    "select * from get_leaderboard(0,50)",
  );
  expect(rows.some((row) => row.id === admin)).toBe(false);
  expect(rows.map((row) => Number(row.rank))).toEqual(
    rows.map((_, i) => i + 1),
  );
});
