import { test, expect } from "@playwright/test";
import { fullName, roleLabel } from "../../src/lib/config";
import type { Person, Lesson, Question } from "../../src/types";

test("moved people are excluded and stale lessons restart for accounts and guests", async ({
  page,
  browser,
  baseURL,
}) => {
  await page.request.post("/api/auth", {
    data: { action: "login", login: "admin", password: "OwnerFixture-123!" },
  });
  const before = await (await page.request.get("/api/admin")).json();
  const lesson: Lesson = before.lessons.find((l: Lesson) => l.unlocked);
  const person: Person = before.people.find(
    (p: Person) => p.id === lesson.person_ids[0],
  );
  const section = before.sections.find(
    (s: { id: string }) => s.id === lesson.section_id,
  );
  const other = before.sections.find(
    (s: { id: string }) => s.id !== lesson.section_id,
  );
  const start = () =>
    page.request.post("/api/game", {
      data: {
        mode: "lesson",
        lesson_id: lesson.id,
        types: lesson.types,
        count: 10,
      },
    });
  const original = await (await start()).json();
  const guestContext = await browser.newContext({ baseURL });
  const guest = await guestContext.newPage();
  await guest.goto(`/learn/${section.slug}/${lesson.slug}`);
  await expect(guest.locator(".game-card")).toBeVisible();
  try {
    expect(
      (
        await page.request.post("/api/admin", {
          data: { entity: "people", data: { ...person, section_id: other.id } },
        })
      ).status(),
    ).toBe(200);
    expect(
      (await page.request.get(`/api/game?session=${original.id}`)).status(),
    ).toBe(409);
    expect(
      (
        await page.request.post("/api/game/answer", {
          data: {
            session_id: original.id,
            index: 0,
            answer: original.questions[0].options[0].id,
            request_id: crypto.randomUUID(),
          },
        })
      ).status(),
    ).toBe(409);
    const fresh = await start();
    expect(fresh.status()).toBe(200);
    const game = await fresh.json();
    const allowed: Person[] = before.people
      .filter(
        (p: Person) =>
          p.id !== person.id &&
          p.section_id === lesson.section_id &&
          p.published &&
          !p.archived,
      )
      .sort(
        (a: Person, b: Person) =>
          a.sort_order - b.sort_order || a.id.localeCompare(b.id),
      )
      .slice(0, 5);
    for (const q of game.questions) {
      const labels =
        q.type === "name" ? allowed.map(fullName) : allowed.map(roleLabel);
      expect(
        q.options.every((o: { label: string }) => labels.includes(o.label)),
      ).toBe(true);
    }
    await guest.reload();
    await expect(guest.locator(".game-card")).toBeVisible();
    const questions: Question[] = await guest.evaluate(() => {
      const key = Object.keys(localStorage).find((k) =>
        k.startsWith("faces-game:"),
      )!;
      return JSON.parse(localStorage.getItem(key)!).questions;
    });
    expect(
      questions.every((q) =>
        q.person_ids.every((id) => allowed.some((p) => p.id === id)),
      ),
    ).toBe(true);
  } finally {
    await page.request.post("/api/admin", {
      data: { entity: "people", data: person },
    });
    await guestContext.close();
  }
});
