import { describe, it, expect } from "vitest";
import { demoPeople, demoLessons } from "@/lib/data/demo";
import {
  generateQuestions,
  generateExamQuestions,
  publicQuestion,
  scoreAnswer,
  applyProgress,
  rankCompare,
  validateAnswer,
} from "@/lib/game/engine";
import { emptyProgress, questionLabels } from "@/lib/config";
import { personSchema, nicknameSchema } from "@/lib/validation";
import type { QuestionType } from "@/types";
describe("question engine", () => {
  it("balances exam formats with stable quotas and no duplicate questions", () => {
    for (let i = 0; i < 5; i++) {
      const questions = generateExamQuestions(
        demoPeople,
        Object.keys(questionLabels) as QuestionType[],
      );
      expect(questions).toHaveLength(20);
      expect(new Set(questions.map((q) => q.key)).size).toBe(20);
      expect(
        Object.keys(questionLabels).map(
          (t) => questions.filter((q) => q.type === t).length,
        ),
      ).toEqual([4, 4, 3, 3, 3, 3]);
    }
    expect(generateExamQuestions([], ["name"])).toEqual([]);
    expect(
      generateExamQuestions(demoPeople.slice(0, 2), ["name"]),
    ).toHaveLength(2);
  });
  it("does not reveal answer IDs through public keys or matching columns", () => {
    const qs = generateQuestions(demoPeople, ["name", "matching"], 20);
    for (const q of qs) {
      const pub = publicQuestion(q);
      expect(pub.key).not.toBe(q.key);
      expect(pub.person?.id || "").toBe("");
      if (pub.left)
        expect(
          pub.left.some((l) => pub.options.some((o) => o.id === l.id)),
        ).toBe(false);
    }
  });
  it("has 30 replaceable fictional people and all six question types", () => {
    expect(demoPeople).toHaveLength(30);
    expect(demoPeople.every((p) => p.demo)).toBe(true);
    const questions = generateQuestions(
      demoPeople,
      Object.keys(questionLabels) as QuestionType[],
      500,
    );
    expect(new Set(questions.map((q) => q.type)).size).toBe(6);
    expect(new Set(questions.map((q) => q.key)).size).toBe(questions.length);
    for (const q of questions) {
      expect(new Set(q.options.map((o) => o.id)).size).toBe(q.options.length);
      expect(validateAnswer(q, q.answer)).toBe(true);
      expect(publicQuestion(q)).not.toHaveProperty("answer");
    }
  });
  it("excludes archives, drafts, ambiguous names and roles", () => {
    const people = demoPeople.slice(0, 4).map((p) => ({
      ...p,
      role: "Одинаковая роль",
      department: "Один отдел",
    }));
    expect(
      generateQuestions(people, ["role", "photo-role", "boolean"], 20),
    ).toHaveLength(0);
    expect(
      generateQuestions(
        [{ ...demoPeople[0], published: false }, demoPeople[1]],
        ["name"],
        10,
      ),
    ).toHaveLength(0);
    expect(generateQuestions([], ["matching"], 10)).toHaveLength(0);
  });
  it("does not leak the name or role with a portrait", () => {
    const q = publicQuestion(generateQuestions(demoPeople, ["name"], 1)[0]);
    expect(q.person?.first_name).toBe("");
    expect(q.person?.role).toBe("");
  });
  it("does not exceed available questions", () => {
    expect(
      generateQuestions(demoPeople.slice(0, 2), ["name"], 20),
    ).toHaveLength(2);
  });
  it("calculates first, second and duplicate rewards", () => {
    expect(scoreAnswer(1, false)).toBe(10);
    expect(scoreAnswer(2, false)).toBe(5);
    expect(scoreAnswer(3, false)).toBe(0);
    expect(scoreAnswer(1, true)).toBe(0);
  });
  it("completes lessons, grants achievements and clears mistakes after two correct repetitions", () => {
    const q = generateQuestions(demoPeople, ["name"], 1);
    let p = applyProgress(
      emptyProgress(),
      q,
      [false],
      demoLessons[0].id,
      "lesson",
      9,
    );
    expect(p.lessons).toHaveLength(1);
    expect(p.mistakes[q[0].key]).toBe(0);
    p = applyProgress(p, q, [true], null, "mistakes", 9);
    expect(p.mistakes[q[0].key]).toBe(1);
    p = applyProgress(p, q, [true], null, "mistakes", 9);
    expect(p.mistakes).not.toHaveProperty(q[0].key);
    expect(p.achievement_dates.first).toBeTruthy();
    expect(p.total).toBe(3);
  });
  it("breaks ranking ties with accuracy and rejects markup", () => {
    expect(
      [
        { xp: 10, accuracy: 20 },
        { xp: 10, accuracy: 90 },
        { xp: 20, accuracy: 0 },
      ].sort(rankCompare)[0].xp,
    ).toBe(20);
    expect(nicknameSchema.safeParse("<b>Admin</b>").success).toBe(false);
    expect(
      personSchema.safeParse({
        ...demoPeople[0],
        photo_url: "javascript:alert(1)",
      }).success,
    ).toBe(false);
  });
});
