import { expect, test } from "@playwright/test";
import { demoPeople, demoSections, demoLessons } from "../../src/lib/data/demo";
import type { Question } from "../../src/types";
import { fullName } from "../../src/lib/config";

test("three lessons cover five, the remaining twelve, and all seventeen for accounts and guests", async ({
  page,
  browser,
  baseURL,
}) => {
  test.setTimeout(120000);
  await page.request.post("/api/auth", {
    data: { action: "login", login: "admin", password: "OwnerFixture-123!" },
  });
  const section = {
    ...demoSections[2],
    id: crypto.randomUUID(),
    slug: `coverage-${crypto.randomUUID()}`,
  };
  const people = demoPeople
    .slice(0, 17)
    .map((p) => ({ ...p, id: crypto.randomUUID(), section_id: section.id }));
  // An unfamiliar name must not block publication or either kind of session.
  people[0].first_name = "Саша";
  people[0].patronymic = "";
  const lessons = demoLessons.slice(6).map((l) => ({
    ...l,
    id: crypto.randomUUID(),
    section_id: section.id,
    unlocked: true,
    person_ids: people.slice(0, 10).map((p) => p.id),
    types: ["name"] as const,
  }));
  const save = async (entity: string, data: unknown) => {
    const response = await page.request.post("/api/admin", {
      data: { entity, data },
    });
    expect(response.status(), await response.text()).toBe(200);
  };
  await save("sections", section);
  const guestContext = await browser.newContext({ baseURL });
  try {
    for (const person of people) await save("people", person);
    for (const lesson of lessons) await save("lessons", lesson);
    const guest = await guestContext.newPage();
    for (const [lessonIndex, lesson] of lessons.entries()) {
      const expected =
        lessonIndex === 0
          ? people.slice(0, 5)
          : lessonIndex === 1
            ? people.slice(5)
            : people;
      const started = await page.request.post("/api/game", {
        data: {
          mode: "lesson",
          lesson_id: lesson.id,
          types: ["name"],
          count: 10,
        },
      });
      expect(started.status()).toBe(200);
      const session = await started.json();
      expect(session.questions).toHaveLength(expected.length);
      if (expected.includes(people[0]))
        expect(session.questions).toContainEqual(
          expect.objectContaining({
            prompt: "С какой буквы начинается фамилия?",
          }),
        );
      for (let index = 0; index < session.questions.length; index++) {
        const response = await page.request.post("/api/game/answer", {
          data: {
            session_id: session.id,
            index,
            answer: session.questions[index].options[0].id,
            request_id: crypto.randomUUID(),
          },
        });
        expect(response.status(), await response.text()).toBe(200);
        const feedback = await response.json();
        if (feedback.retry) {
          const retry = await page.request.post("/api/game/answer", {
            data: {
              session_id: session.id,
              index,
              answer: feedback.answer,
              request_id: crypto.randomUUID(),
            },
          });
          expect(retry.status(), await retry.text()).toBe(200);
        }
      }
      const completed = await (
        await page.request.get(`/api/game?session=${session.id}`)
      ).json();
      expect(completed.complete).toBe(true);
      expect(completed.result.people).toBe(expected.length);
      expect(
        new Set(
          completed.result.review.map(
            (q: { explanation: string }) => q.explanation,
          ),
        ),
      ).toEqual(
        new Set(
          expected.map((p) => `${fullName(p)} — ${p.role} · ${p.department}`),
        ),
      );
      await guest.goto(`/learn/${section.slug}/${lesson.slug}`);
      await expect(guest.locator(".game-card")).toBeVisible();
      const ids = await guest.evaluate((lessonId) => {
        const key = Object.keys(localStorage).find(
          (key) => key.startsWith("faces-game:") && key.includes(lessonId),
        )!;
        const questions: Question[] = JSON.parse(
          localStorage.getItem(key)!,
        ).questions;
        return questions.flatMap((q) => q.person_ids);
      }, lesson.id);
      expect(new Set(ids)).toEqual(new Set(expected.map((p) => p.id)));
    }
    await guest.goto(`/learn/${section.slug}`);
    await expect(guest.locator(".lesson-content").nth(0)).toContainText(
      "5 человек · до 10 заданий",
    );
    await expect(guest.locator(".lesson-content").nth(1)).toContainText(
      "12 человек · до 12 заданий",
    );
    await expect(guest.locator(".lesson-content").last()).toContainText(
      "17 человек · до 17 заданий",
    );
  } finally {
    await save("sections", { ...section, published: false });
    await guestContext.close();
  }
});
