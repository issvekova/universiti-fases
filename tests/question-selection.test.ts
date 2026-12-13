import { describe, expect, it } from "vitest";
import { demoPeople } from "@/lib/data/demo";
import {
  fullName,
  roleLabel,
  questionLabels,
  emptyProgress,
} from "@/lib/config";
import {
  generateQuestions,
  generateExamQuestions,
  generateLessonQuestions,
  applyProgress,
  publicQuestion,
  validateAnswer,
} from "@/lib/game/engine";
import { personGender } from "@/lib/game/gender";
import type { Question, QuestionType } from "@/types";

const types = Object.keys(questionLabels) as QuestionType[];
function checkGender(q: Question) {
  const subject = demoPeople.find((p) => p.id === q.person_ids[0])!;
  const gender = personGender(subject);
  for (const option of [...q.options, ...(q.left || [])]) {
    const person =
      option.person ||
      demoPeople.find(
        (p) => fullName(p) === option.label || roleLabel(p) === option.label,
      );
    if (person) expect(personGender(person)).toBe(gender);
  }
  if (q.statement) {
    const candidate = demoPeople.find(
      (p) => q.statement === `Этот человек — ${roleLabel(p)}`,
    )!;
    expect(personGender(candidate)).toBe(gender);
  }
  q.person_ids.forEach((id) =>
    expect(personGender(demoPeople.find((p) => p.id === id)!)).toBe(gender),
  );
}
describe("balanced questions and gender pools", () => {
  it("includes Марфа without a patronymic in a lesson with female options", () => {
    const person = { ...demoPeople[1], first_name: "Марфа", patronymic: "" };
    const other = demoPeople[3];
    const questions = generateLessonQuestions(
      [person, other, demoPeople[0], demoPeople[2]],
      ["name"],
      4,
    );
    const question = questions.find((q) => q.person?.id === person.id);
    expect(question?.options.map((o) => o.label).sort()).toEqual(
      [fullName(person), fullName(other)].sort(),
    );
  });
  it("keeps all six formats within one gender, including false statements", () => {
    const questions = generateQuestions(demoPeople, types, 500);
    expect(new Set(questions.map((q) => q.type)).size).toBe(6);
    questions.forEach(checkGender);
  });
  it("uses same-gender options for the reported names and letters for a lone participant", () => {
    const people = ["Арина", "Динар", "Николь"].map((first_name, i) => ({
      ...demoPeople[i],
      first_name,
      patronymic: "",
    }));
    expect(people.map(personGender)).toEqual(["female", "male", "female"]);
    const questions = generateLessonQuestions(people, ["name"], 10);
    expect(questions).toHaveLength(3);
    for (const q of questions) {
      if (q.person_ids[0] === people[1].id)
        expect(q.options.every((o) => o.label.length === 1)).toBe(true);
      else
        expect(q.options.map((o) => o.label).sort()).toEqual(
          [fullName(people[0]), fullName(people[2])].sort(),
        );
    }
  });
  it("uses explicit gender first and keeps unfamiliar names in a playable lesson", () => {
    expect(personGender({ first_name: "Саша", patronymic: "" })).toBe(null);
    expect(
      personGender({ first_name: "Саша", patronymic: "", gender: "female" }),
    ).toBe("female");
    expect(
      personGender({ first_name: "Alex", patronymic: "", gender: "male" }),
    ).toBe("male");
    const ambiguous = {
      ...demoPeople[0],
      first_name: "Саша",
      patronymic: "",
      photo_url: "",
    };
    const group = [ambiguous, ...demoPeople.slice(1, 5)];
    for (const formats of [types, ["matching"] as QuestionType[]]) {
      const lesson = generateLessonQuestions(group, formats, 5);
      const q = lesson.find((item) => item.person_ids.includes(ambiguous.id))!;
      expect(q.person_ids).toEqual([ambiguous.id]);
      expect(new Set(q.options.map((o) => o.label)).size).toBe(4);
      expect(q.options.find((o) => o.id === q.answer)?.label).toBe("В");
      expect(validateAnswer(publicQuestion(q), q.answer)).toBe(true);
      expect(publicQuestion(q)).not.toHaveProperty("answer");
      expect(publicQuestion(q).statement).not.toContain(ambiguous.last_name);
      expect(
        generateQuestions(group, types, 500, [q.key]).some(
          (item) => item.key === q.key,
        ),
      ).toBe(true);
    }
  });
  it("covers each person before repeating subjects and avoids consecutive repeats with mistake priorities", () => {
    for (let run = 0; run < 10; run++) {
      const questions = generateQuestions(
        demoPeople,
        ["name", "role", "photo-name"],
        60,
        types.map((t) => `${t}:${demoPeople[0].id}`),
      );
      expect(
        new Set(questions.slice(0, 30).flatMap((q) => q.person_ids)).size,
      ).toBe(30);
      for (let i = 1; i < questions.length; i++)
        expect(questions[i].person_ids[0]).not.toBe(
          questions[i - 1].person_ids[0],
        );
      const exam = generateExamQuestions(demoPeople, types);
      expect(exam).toHaveLength(20);
      exam.forEach(checkGender);
      for (let i = 1; i < exam.length; i++)
        expect(
          exam[i].person_ids.some((id) => exam[i - 1].person_ids.includes(id)),
        ).toBe(false);
    }
  });
  it("uses same-section alternatives for a minority without adding outside lesson subjects", () => {
    const members = demoPeople.slice(0, 3);
    const questions = generateLessonQuestions(
      members,
      types,
      10,
      [],
      demoPeople,
    );
    expect(new Set(questions.flatMap((q) => q.person_ids))).toEqual(
      new Set(members.map((p) => p.id)),
    );
    questions.forEach(checkGender);
    for (const q of questions)
      for (const o of q.options) {
        const p =
          o.person ||
          demoPeople.find(
            (p) => fullName(p) === o.label || roleLabel(p) === o.label,
          );
        if (p) expect(p.section_id).toBe(members[0].section_id);
      }
  });
  it("keeps distractors in the lesson when it has two suitable people of each gender", () => {
    const members = demoPeople.slice(0, 4);
    const names = members.map(fullName);
    const questions = generateLessonQuestions(
      members,
      ["name"],
      10,
      [],
      demoPeople,
    );
    expect(questions).toHaveLength(4);
    for (const q of questions)
      expect(q.options.every((o) => names.includes(o.label))).toBe(true);
  });
  it("grants four new achievements without replacing earned dates", () => {
    const previous = {
      ...emptyProgress(),
      studied: Array.from({ length: 50 }, (_, i) => String(i)),
      correct: 100,
      exam_best: 100,
      achievement_dates: { first: "2026-01-01" },
    };
    const questions = generateQuestions(demoPeople, ["name"], 1);
    const next = applyProgress(
      previous,
      questions,
      [true],
      null,
      "practice",
      9,
    );
    for (const id of ["circle25", "circle50", "correct100", "exam100"])
      expect(next.achievement_dates[id]).toBeTruthy();
    expect(next.achievement_dates.first).toBe("2026-01-01");
    const again = applyProgress(next, questions, [true], null, "practice", 9);
    expect(again.achievement_dates).toEqual(next.achievement_dates);
  });
});
