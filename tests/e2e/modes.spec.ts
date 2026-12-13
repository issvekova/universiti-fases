import { test, expect } from "@playwright/test";
test("six question modes, exam secrecy and error review", async ({ page }) => {
  // Reproduce HTTP / older mobile browser behavior before application code loads.
  await page.addInitScript(() => {
    Object.defineProperty(globalThis.crypto, "randomUUID", {
      value: undefined,
      configurable: true,
    });
  });
  for (const type of [
    "name",
    "role",
    "photo-name",
    "photo-role",
    "matching",
    "boolean",
  ]) {
    await page.goto("/practice");
    await page.getByLabel("Тип задания").selectOption(type);
    await page.getByLabel("Количество вопросов").selectOption("5");
    await page
      .getByRole("button", { name: "Начать тренировку", exact: true })
      .click();
    await expect(page.locator(".game-card")).toBeVisible();
    if (type === "matching") {
      const pairs = await page.evaluate(() => {
        const key = Object.keys(localStorage).find((k) =>
          k.includes('"types":["matching"]'),
        )!;
        return JSON.parse(localStorage.getItem(key)!)
          .questions[0].answer.split("|")
          .map((pair: string) => pair.split("="));
      });
      for (const id of pairs) {
        const indexes = await page.evaluate((id) => {
          const key = Object.keys(localStorage).find((k) =>
            k.includes('"types":["matching"]'),
          )!;
          const q = JSON.parse(localStorage.getItem(key)!).questions[0];
          return [
            q.left.findIndex((o: { id: string }) => o.id === id[0]),
            q.options.findIndex((o: { id: string }) => o.id === id[1]),
          ];
        }, id);
        await page
          .locator(".matching-col")
          .nth(0)
          .getByRole("button")
          .nth(indexes[0])
          .click();
        await page
          .locator(".matching-col")
          .nth(1)
          .getByRole("button")
          .nth(indexes[1])
          .click();
      }
    } else {
      await page.locator(".option").first().click();
    }
    await page.getByRole("button", { name: "Проверить", exact: true }).click();
    await expect(page.locator(".feedback")).toBeVisible();
  }
  await page.goto("/exam");
  await page.getByRole("button", { name: "Начать экзамен" }).click();
  const q = page.locator(".option");
  if (await page.locator(".matching-grid").count()) {
    const key = await page.evaluate(() =>
      Object.keys(localStorage).find((k) => k.includes('"mode":"exam"'))!,
    );
    await page.evaluate((key) => localStorage.removeItem(key), key);
    await page.reload();
    await page.getByRole("button", { name: "Начать экзамен" }).click();
  }
  // Exam may start with matching; verify no feedback panel before any disclosure.
  await expect(page.locator(".feedback")).toHaveCount(0);
  await expect(page.getByText("Разбор ответов будет в конце")).toBeVisible();
  void q;
});
test("responsive screenshots and no horizontal overflow", async ({
  page,
}, info) => {
  await page.goto("/");
  await page.screenshot({
    path: `test-results/home-${info.project.name}.png`,
    fullPage: true,
  });
  if (info.project.name === "mobile")
    await page.setViewportSize({ width: 320, height: 760 });
  for (const route of [
    "/",
    "/learn",
    "/practice",
    "/exam",
    "/achievements",
    "/admin/settings",
  ]) {
    await page.goto(route);
    if (route === "/achievements") {
      await expect(page.locator(".achievement")).toHaveCount(10);
      await expect(
        page.getByRole("heading", { name: "Блестящий результат" }),
      ).toBeVisible();
      await page.screenshot({
        path: `test-results/achievements-${info.project.name}.png`,
        fullPage: true,
      });
    }
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth,
      ),
    ).toBe(true);
  }
});
