import { test, expect } from "@playwright/test";

test("technical failures show Telegram support without internal details", async ({
  page,
}) => {
  await page.addInitScript(() => {
    Object.defineProperty(globalThis.crypto, "randomUUID", {
      value: () => {
        throw new TypeError("PRIVATE_INTERNAL_FAILURE");
      },
      configurable: true,
    });
  });
  await page.goto("/practice");
  await page
    .getByRole("button", { name: "Начать тренировку", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "Не удалось начать тренировку" }),
  ).toBeVisible();
  await expect(page.getByRole("link", { name: "@issvekova" })).toHaveAttribute(
    "href",
    "https://t.me/issvekova",
  );
  await expect(page.locator("body")).not.toContainText(
    "PRIVATE_INTERNAL_FAILURE",
  );
  await page.route("**/api/auth", (route) =>
    route.fulfill({
      status: 500,
      contentType: "application/json",
      body: JSON.stringify({ error: "PRIVATE_DATABASE_PASSWORD" }),
    }),
  );
  await page.goto("/login");
  await page.getByLabel("Логин", { exact: true }).fill("tester");
  await page.getByLabel("Пароль", { exact: true }).fill("wrong-password");
  await page.getByRole("button", { name: "Войти", exact: true }).click();
  await expect(
    page.getByRole("alert").getByRole("link", { name: "@issvekova" }),
  ).toBeVisible();
  await expect(page.locator("body")).not.toContainText(
    "PRIVATE_DATABASE_PASSWORD",
  );
  await page.unroute("**/api/auth");
  await page.route("**/api/auth", (route) =>
    route.fulfill({
      status: 401,
      contentType: "application/json",
      body: JSON.stringify({
        error: "Неверный логин или пароль",
        userFacing: true,
      }),
    }),
  );
  await page.getByRole("button", { name: "Войти", exact: true }).click();
  await expect(page.locator('.notice.error[role="alert"]')).toHaveText("Неверный логин или пароль");
});
