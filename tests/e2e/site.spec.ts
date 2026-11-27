import { test, expect } from "@playwright/test";
test("home, navigation, 30 people, profile and restricted admin", async ({
  page,
}) => {
  await page.goto("/");
  await expect(
    page.getByRole("heading", { name: "Университет в лицах", exact: true }),
  ).toBeVisible();
  await page
    .getByRole("link", { name: "Начать обучение", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "Путь знакомства" }),
  ).toBeVisible();
  await page.goto("/people");
  await expect(page.locator(".person-card")).toHaveCount(30);
  await page.locator(".person-card").first().click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.getByRole("button", { name: "Закрыть", exact: true }).click();
  await page.goto("/leaderboard");
  await expect(
    page.getByRole("heading", { name: "Рейтинг активистов" }),
  ).toBeVisible();
  await page.goto("/profile");
  await expect(
    page.getByRole("heading", { name: "Твой гостевой профиль" }),
  ).toBeVisible();
  await page.goto("/admin/people");
  await expect(page).toHaveURL(/\/login$/);
  await expect(
    page.getByRole("button", { name: "Изменить", exact: true }),
  ).toHaveCount(0);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
});
test("guest lesson survives refresh and records one completion", async ({
  page,
}) => {
  await page.goto("/learn/leadership/lesson-1");
  await expect(page.locator(".option").first()).toBeVisible();
  const answer = async () => {
    const correct = await page.evaluate(() => {
      const key = Object.keys(localStorage).find((k) =>
        k.startsWith("faces-game:"),
      )!;
      const state = JSON.parse(localStorage.getItem(key)!);
      return state.questions[state.session.index].answer;
    });
    const ids = await page
      .locator(".option")
      .evaluateAll((buttons) => buttons.map((b) => b.textContent));
    void ids;
    const label = await page.evaluate((id) => {
      const key = Object.keys(localStorage).find((k) =>
        k.startsWith("faces-game:"),
      )!;
      const s = JSON.parse(localStorage.getItem(key)!);
      return s.questions[s.session.index].options.find(
        (o: { id: string }) => o.id === id,
      ).label;
    }, correct);
    await page.getByRole("button", { name: label, exact: false }).click();
    await page.getByRole("button", { name: "Проверить", exact: true }).click();
    await expect(page.getByText("Верно! Так держать.")).toBeVisible();
    await page.getByRole("button", { name: "Продолжить", exact: true }).click();
  };
  await answer();
  await page.reload();
  await expect(page.getByText("2 из 10", { exact: true })).toBeVisible();
  for (let i = 1; i < 10; i++) await answer();
  await expect(
    page.getByRole("heading", { name: "Идеальное прохождение!" }),
  ).toBeVisible();
  await page.reload();
  const progress = await page.evaluate(() =>
    JSON.parse(localStorage.getItem("faces-progress-v1")!),
  );
  expect(progress.lessons.length).toBe(1);
  expect(progress.total).toBe(10);
});
