import { test, expect } from "@playwright/test";

test("guest feedback stays on the answered question until Continue", async ({ page }) => {
  await page.goto("/practice");
  await page.getByLabel("Тип задания").selectOption("role");
  await page.getByLabel("Количество вопросов").selectOption("5");
  await page.getByRole("button", { name: "Начать тренировку", exact: true }).click();
  const card = page.locator(".game-card");
  await expect(card).toBeVisible();
  const before = await card.innerText();
  const index = await page.evaluate(() => {
    const key = Object.keys(localStorage).find((k) => k.startsWith("faces-game:"))!;
    const state = JSON.parse(localStorage.getItem(key)!);
    const q = state.questions[state.session.index];
    return q.options.findIndex((option: { id: string }) => option.id === q.answer);
  });
  expect(index).toBeGreaterThanOrEqual(0);
  await card.locator(".option").nth(index).click();
  await page.getByRole("button", { name: "Проверить", exact: true }).click();
  await expect(page.getByText("Верно! Так держать.")).toBeVisible();
  await expect(page.locator(".game-top")).toContainText("1 из 5");
  await expect(card).toHaveText(before, { useInnerText: true });
  await page.getByRole("button", { name: "Продолжить", exact: true }).click();
  await expect(page.locator(".game-top")).toContainText("2 из 5");
  await expect(page.locator(".feedback")).toHaveCount(0);
});

test("incorrect credentials have a clear login message", async ({ page }) => {
  await page.goto("/login");
  await page.getByLabel("Логин", { exact: true }).fill("missing_" + Date.now());
  await page.getByLabel("Пароль", { exact: true }).fill("Wrong-password-123");
  await page.getByRole("button", { name: "Войти", exact: true }).click();
  await expect(page.getByRole("alert")).toContainText("Неправильный логин или пароль.");
});
