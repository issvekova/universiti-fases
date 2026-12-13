import { test, expect } from "@playwright/test";
import sharp from "sharp";
import { demoPeople } from "../../src/lib/data/demo";
import type { PublicQuestion } from "../../src/types";
const password = "TestAccount-123!";
test("owner adds a person beyond the initial dataset with a persistent photo", async ({
  page,
}) => {
  await page.request.post("/api/auth", {
    data: { action: "login", login: "admin", password: "OwnerFixture-123!" },
  });
  const before = await (await page.request.get("/api/admin")).json();
  const section = before.sections[0];
  await page.goto("/admin/people");
  await page.getByLabel("Фильтр по разделу").selectOption(section.id);
  await page
    .getByRole("button", { name: "Добавить человека", exact: true })
    .click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Фамилия", { exact: true }).fill("Тестовая");
  await dialog.getByLabel("Имя", { exact: true }).fill("Марина");
  await dialog.getByRole("combobox", { name: /^Пол\s/ }).selectOption("female");
  await dialog
    .getByLabel("Полная должность", { exact: true })
    .fill("Координатор нового направления");
  await expect(
    dialog.getByRole("combobox", { name: "Раздел", exact: true }),
  ).toHaveValue(section.id);
  await dialog.locator('input[type="file"]').setInputFiles({
    name: "new-person.png",
    mimeType: "image/png",
    buffer: await sharp({
      create: { width: 4, height: 4, channels: 3, background: "#ffffff" },
    })
      .png()
      .toBuffer(),
  });
  await expect(dialog.getByLabel("URL фотографии (HTTPS)")).toHaveValue(
    /^\/api\/uploads\//,
  );
  await dialog.getByLabel("Опубликовано", { exact: true }).check();
  await dialog.getByRole("button", { name: "Сохранить", exact: true }).click();
  await expect(dialog).toHaveCount(0);
  await page.reload();
  const after = await (await page.request.get("/api/admin")).json();
  expect(after.people.length).toBe(before.people.length + 1);
  expect(after.people.length).toBeGreaterThan(30);
  const created = after.people.find(
    (p: { id: string }) =>
      !before.people.some((old: { id: string }) => old.id === p.id),
  );
  expect(created).toMatchObject({
    first_name: "Марина",
    gender: "female",
    last_name: "Тестовая",
    section_id: section.id,
    published: true,
  });
  expect(
    after.people.filter(
      (p: { section_id: string }) => p.section_id === section.id,
    ).length,
  ).toBeGreaterThan(10);
  for (const old of before.people)
    expect(after.people.find((p: { id: string }) => p.id === old.id)).toEqual(
      old,
    );
  expect((await page.request.get(created.photo_url)).status()).toBe(200);
  await page.goto("/people");
  await expect(page.locator(".person-card")).toHaveCount(
    after.people.filter(
      (p: { published: boolean; archived: boolean }) =>
        p.published && !p.archived,
    ).length,
  );
  const archived = await page.request.post("/api/admin", {
    data: { entity: "people", data: { ...created, archived: true } },
  });
  expect(archived.status()).toBe(200);
});
test("registration, server progress, another browser and access denial", async ({
  page,
  browser,
}) => {
  const login = "test_" + crypto.randomUUID().slice(0, 8);
  expect((await page.request.get("/api/admin")).status()).toBe(401);
  await page.goto("/login");
  await page.getByRole("button", { name: "Регистрация", exact: true }).click();
  await page.getByLabel("Логин", { exact: true }).fill(login);
  await page.getByLabel("Пароль", { exact: true }).fill(password);
  await page
    .getByRole("button", { name: "Создать аккаунт", exact: true })
    .click();
  await expect(page).toHaveURL(/\/profile$/);
  expect((await page.request.get("/api/admin")).status()).toBe(403);
  expect(
    (
      await page.request.post("/api/admin", {
        data: { entity: "people", data: {} },
      })
    ).status(),
  ).toBe(403);
  await page.goto("/admin/people");
  await expect(
    page.getByRole("heading", { name: "Доступ закрыт" }),
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Управление", exact: true }),
  ).toHaveCount(0);
  const start = await page.request.post("/api/game", {
    data: { mode: "practice", types: ["role"], count: 5 },
  });
  expect(start.status()).toBe(200);
  const game = await start.json();
  for (let i = 0; i < game.questions.length; i++) {
    const q = game.questions[i] as PublicQuestion;
    expect(q).not.toHaveProperty("answer");
    const p = demoPeople.find((p) => p.id === q.person?.id)!;
    const answer = q.options.find(
      (o) => o.label === `${p.role} · ${p.department}`,
    )!.id;
    const payload = {
      session_id: game.id,
      index: i,
      answer,
      request_id: crypto.randomUUID(),
    };
    const response = await page.request.post("/api/game/answer", {
      data: payload,
    });
    expect(response.status()).toBe(200);
    if (i === 0) {
      const replay = await page.request.post("/api/game/answer", {
        data: payload,
      });
      expect(await replay.json()).toEqual(await response.json());
    }
  }
  const before = await (await page.request.get("/api/profile")).json();
  expect(before.profile.progress.total).toBe(5);
  expect(before.profile.xp).toBe(50);
  const other = await browser.newContext({ baseURL: "http://127.0.0.1:3010" });
  expect(
    (
      await other.request.post("/api/auth", {
        data: { action: "login", login, password },
      })
    ).status(),
  ).toBe(200);
  const after = await (await other.request.get("/api/profile")).json();
  expect(after.profile.progress).toEqual(before.profile.progress);
  expect(after.profile.xp).toBe(50);
  await other.close();
  await page.request.post("/api/auth", { data: { action: "logout" } });
  expect(
    (await (await page.request.get("/api/profile")).json()).profile,
  ).toBeNull();
});
test("owner exclusively edits people, including persistent photos", async ({
  page,
}) => {
  await page.goto("/login");
  await page.getByLabel("Логин", { exact: true }).fill("admin");
  await page.getByLabel("Пароль", { exact: true }).fill("OwnerFixture-123!");
  await page.getByRole("button", { name: "Войти", exact: true }).click();
  await expect(page).toHaveURL(/\/profile$/);
  await page.goto("/admin/people");
  await page
    .getByRole("button", { name: "Изменить", exact: true })
    .first()
    .click();
  await expect(page.getByLabel("Фамилия", { exact: true })).toHaveValue(
    "Ветров",
  );
  const before = await (await page.request.get("/api/admin")).json();
  const person = before.people[0];
  const response = await page.request.post("/api/admin", {
    data: {
      entity: "people",
      data: { ...person, bio: "Сохранено владельцем" },
    },
  });
  expect(response.status()).toBe(200);
  expect(
    (await (await page.request.get("/api/admin")).json()).people[0].bio,
  ).toBe("Сохранено владельцем");
  await page.request.post("/api/admin", {
    data: { entity: "people", data: person },
  });
  const image = await page.request.post("/api/admin", {
    multipart: {
      file: {
        name: "portrait.png",
        mimeType: "image/png",
        buffer: await sharp({
          create: { width: 4, height: 4, channels: 3, background: "#ffffff" },
        })
          .png()
          .toBuffer(),
      },
    },
  });
  expect(image.status()).toBe(200);
  expect((await page.request.get((await image.json()).url)).status()).toBe(200);
});
