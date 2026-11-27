import { test, expect } from "@playwright/test";
import { demoLessons, demoSections } from "../../src/lib/data/demo";

test("compact laptop exam and server-controlled exam configuration", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.goto("/exam");
  const mascot = page.locator(".exam-mascot");
  await expect(mascot).toBeVisible();
  const box = (await mascot.boundingBox())!;
  expect(box.width).toBeLessThanOrEqual(160);
  expect(box.height).toBeLessThan(180);
  await expect(
    page.getByRole("button", { name: "Начать экзамен" }),
  ).toBeInViewport();
  await page.screenshot({ path: "test-results/exam-laptop.png" });
  const registered = await page.request.post("/api/auth", {
    data: {
      action: "register",
      login: "exam_" + crypto.randomUUID().slice(0, 12),
      password: "ExamFixture-123!",
    },
  });
  expect(registered.status()).toBe(201);
  const response = await page.request.post("/api/game", {
    data: {
      mode: "exam",
      count: 1,
      types: ["role"],
      lesson_id: demoLessons[0].id,
      section_id: demoSections[0].id,
    },
  });
  expect(response.status()).toBe(200);
  const session = await response.json();
  expect(session.lesson_id).toBeNull();
  expect(session.questions).toHaveLength(20);
  expect(session.questions.every((q: object) => !("answer" in q))).toBe(true);
  expect(
    new Set(session.questions.map((q: { type: string }) => q.type)).size,
  ).toBe(6);
  await page.goto("/leaderboard");
  await expect(page.getByText(/Твой профиль скрыт/)).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: "Показать меня в рейтинге" }),
  ).toHaveCount(0);
  const ranking = await (await page.request.get("/api/leaderboard")).json();
  expect(ranking.mine).toMatchObject({
    xp: 0,
    exam_accuracy: null,
    exam_count: 0,
  });
  expect(
    ranking.entries.some(
      (entry: { id: string }) => entry.id === ranking.mine.id,
    ),
  ).toBe(true);
  await page.request.patch("/api/profile", {
    data: { nickname: ranking.mine.nickname, public_ranking: false },
  });
  const hidden = await (await page.request.get("/api/leaderboard")).json();
  expect(hidden.mine.id).toBe(ranking.mine.id);
  expect(
    hidden.entries.some(
      (entry: { id: string }) => entry.id === ranking.mine.id,
    ),
  ).toBe(true);
  await page.goto("/profile");
  await expect(page.getByLabel("Показывать меня в рейтинге")).toHaveCount(0);
  const login = await page.request.post("/api/auth", {
    data: { action: "login", login: "admin", password: "OwnerFixture-123!" },
  });
  expect(login.status()).toBe(200);
  const owner = await (await page.request.get("/api/profile")).json();
  const ownerRanking = await (
    await page.request.get("/api/leaderboard")
  ).json();
  expect(ownerRanking.mine).toBeNull();
  expect(
    ownerRanking.entries.some(
      (entry: { id: string }) => entry.id === owner.profile.id,
    ),
  ).toBe(false);
});
