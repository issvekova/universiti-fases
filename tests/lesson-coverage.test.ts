import { describe, expect, it } from "vitest";
import { demoLessons, demoPeople } from "@/lib/data/demo";
import { generateLessonQuestions } from "@/lib/game/engine";
import {
  lessonPeople,
  lessonScope,
  QUESTION_RULES_VERSION,
} from "@/lib/game/lesson-scope";
import { questionLabels } from "@/lib/config";
import type { QuestionType } from "@/types";

const lessons = demoLessons.slice(6);
const sectionId = lessons[0].section_id;
const people = demoPeople
  .slice(0, 17)
  .map((p) => ({ ...p, section_id: sectionId }));
const types = Object.keys(questionLabels) as QuestionType[];

describe("lesson coverage", () => {
  it("includes all 17 current section members in the final lesson despite stale saved membership", () => {
    expect(lessonPeople(people, lessons[2], lessons)).toEqual(people);
    expect(lessonPeople(people, lessons[0], lessons)).toEqual(
      people.slice(0, 5),
    );
    expect(lessonPeople(people, lessons[1], lessons)).toEqual(people.slice(5));
    const excluded = [
      { ...demoPeople[17], section_id: sectionId, archived: true },
      { ...demoPeople[18], section_id: sectionId, published: false },
      demoPeople[19],
    ];
    expect(lessonPeople([...people, ...excluded], lessons[2], lessons)).toEqual(
      people,
    );
    expect(lessonPeople(people, lessons[0], [lessons[0]])).toEqual(people);
  });

  it("covers every person as a subject across random runs even with mistake priorities", () => {
    for (let run = 0; run < 30; run++) {
      const questions = generateLessonQuestions(
        people,
        types,
        10,
        types.map((t) => `${t}:${people[0].id}`),
      );
      expect(new Set(questions.flatMap((q) => q.person_ids))).toEqual(
        new Set(people.map((p) => p.id)),
      );
      expect(new Set(questions.map((q) => q.key)).size).toBe(questions.length);
      expect(questions.length).toBeLessThanOrEqual(17);
    }
  });

  it("extends a ten-question lesson to 17 questions when each question covers one person", () => {
    const questions = generateLessonQuestions(people, ["name"], 10);
    expect(questions).toHaveLength(17);
    expect(new Set(questions.flatMap((q) => q.person_ids)).size).toBe(17);
  });

  it("fills the requested length when coverage is shorter and handles matching groups", () => {
    expect(
      generateLessonQuestions(people.slice(0, 5), ["name", "role"], 10),
    ).toHaveLength(10);
    const questions = generateLessonQuestions(people, ["matching"], 1);
    expect(new Set(questions.flatMap((q) => q.person_ids)).size).toBe(17);
  });

  it("does not silently omit people with no usable questions", () => {
    const ambiguous = people.map((p) => ({
      ...p,
      role: "Одна роль",
      department: "Один отдел",
    }));
    const questions = generateLessonQuestions(ambiguous, ["role"], 10);
    expect(new Set(questions.flatMap((q) => q.person_ids))).toEqual(
      new Set(ambiguous.map((p) => p.id)),
    );
    expect(
      questions.every((q) => q.options.every((o) => o.label.length === 1)),
    ).toBe(true);
    expect(generateLessonQuestions([], types, 10)).toEqual([]);
  });

  it("invalidates saved final lessons when new people arrive or lesson formats change", () => {
    const scope = lessonScope(people, lessons[2], lessons);
    expect(lessonScope(people.slice(1), lessons[2], lessons)).not.toBe(scope);
    expect(lessonScope([...people].reverse(), lessons[2], lessons)).toBe(scope);
    expect(
      lessonScope(people, { ...lessons[2], types: ["name"] }, lessons),
    ).not.toBe(scope);
    expect(JSON.parse(scope)[0]).toBe(QUESTION_RULES_VERSION);
  });

  it.each([8, 9, 15, 17])(
    "splits %i people into five, the rest, and everyone with full question coverage",
    (count) => {
      const members = people.slice(0, count);
      const groups = lessons.map((lesson) =>
        lessonPeople(members, lesson, lessons),
      );
      expect(groups.map((group) => group.length)).toEqual([
        5,
        count - 5,
        count,
      ]);
      expect(new Set([...groups[0], ...groups[1]].map((p) => p.id)).size).toBe(
        count,
      );
      expect(
        groups[0].some((p) => groups[1].some((other) => other.id === p.id)),
      ).toBe(false);
      for (let i = 0; i < lessons.length; i++) {
        const questions = generateLessonQuestions(
          groups[i],
          lessons[i].types,
          10,
          [],
          people,
        );
        expect(new Set(questions.flatMap((q) => q.person_ids))).toEqual(
          new Set(groups[i].map((p) => p.id)),
        );
      }
    },
  );

  it("keeps groups stable across input order and fills the introduction after a person moves", () => {
    for (const lesson of lessons) {
      expect(
        lessonPeople([...people].reverse(), lesson, [...lessons].reverse()),
      ).toEqual(lessonPeople(people, lesson, lessons));
    }
    const moved = people.map((p, i) =>
      i === 0 ? { ...p, section_id: "elsewhere" } : p,
    );
    expect(lessonPeople(moved, lessons[0], lessons)).toEqual(
      people.slice(1, 6),
    );
    expect(lessonPeople(moved, lessons[1], lessons)).toEqual(people.slice(6));
    expect(lessonScope(moved, lessons[0], lessons)).not.toBe(
      lessonScope(people, lessons[0], lessons),
    );
  });
});
