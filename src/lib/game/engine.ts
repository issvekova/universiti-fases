import { randomId } from "@/lib/random-id";
import { personGender } from "./gender";
import type {
  Person,
  Question,
  QuestionType,
  PublicQuestion,
  Progress,
  GameResult,
} from "@/types";
import {
  fullName,
  roleLabel,
  achievements,
  questionLabels,
} from "@/lib/config";
export function shuffle<T>(items: T[], rng = Math.random): T[] {
  const a = [...items];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
// Spread subjects across the session, including everyone in matching groups.
// Mistake priority never forces the same person to appear several times in a row.
export function spreadQuestions(
  questions: Question[],
  count = questions.length,
  priority: string[] = [],
  quotas?: Map<QuestionType, number>,
): Question[] {
  const remaining = shuffle(questions);
  const result: Question[] = [];
  const appearances = new Map<string, number>();
  const preferred = new Set(priority);
  const limits = quotas ? new Map(quotas) : undefined;
  while (remaining.length && result.length < count) {
    const previous = new Set(result.at(-1)?.person_ids || []);
    let best = -1;
    let bestScore: number[] = [];
    for (let i = 0; i < remaining.length; i++) {
      const q = remaining[i];
      if (limits && !limits.get(q.type)) continue;
      const score = [
        q.person_ids.filter((id) => previous.has(id)).length,
        Math.max(...q.person_ids.map((id) => appearances.get(id) || 0)),
        Number(!preferred.has(q.key)),
        q.person_ids.reduce((n, id) => n + (appearances.get(id) || 0), 0),
      ];
      const different = score.findIndex((value, j) => value !== bestScore[j]);
      if (
        best < 0 ||
        (different >= 0 && score[different] < bestScore[different])
      ) {
        best = i;
        bestScore = score;
      }
    }
    if (best < 0) break;
    const [q] = remaining.splice(best, 1);
    result.push(q);
    q.person_ids.forEach((id) =>
      appearances.set(id, (appearances.get(id) || 0) + 1),
    );
    if (limits) limits.set(q.type, limits.get(q.type)! - 1);
  }
  return result;
}
// Keep the regular name key so a different format cannot earn duplicate XP.
function surnameQuestion(p: Person): Question {
  const [initial, ...rest] = Array.from(p.last_name.trim());
  const letter = initial.toUpperCase();
  const alphabet = /^[A-Z]$/.test(letter)
    ? "ABCDEFGHIJKLMNOPQRSTUVWXYZ"
    : "АБВГДЕЖЗИКЛМНОПРСТУФХЦЧШЩЭЮЯ";
  const answer = randomId();
  const options = shuffle(
    Array.from(alphabet).filter((value) => value !== letter),
  )
    .slice(0, 3)
    .map((label) => ({ id: randomId(), label }));
  return {
    id: randomId(),
    key: `name:${p.id}`,
    type: "name",
    prompt: "С какой буквы начинается фамилия?",
    statement: `_${rest.join("")} ${p.first_name} — ${roleLabel(p)}`,
    person: p.photo_url ? p : undefined,
    options: shuffle([...options, { id: answer, label: letter }]),
    answer,
    person_ids: [p.id],
    explanation: `${fullName(p)} — ${roleLabel(p)}`,
  };
}

export function generateQuestions(
  input: Person[],
  types: QuestionType[],
  count: number,
  priority: string[] = [],
  alternatives: Person[] = input,
): Question[] {
  const people = alternatives.filter(
    (p) => p.published && !p.archived && p.first_name && p.last_name && p.role,
  );
  const uniqueRoles = people.filter(
    (p) => people.filter((x) => roleLabel(x) === roleLabel(p)).length === 1,
  );
  const uniqueNames = people.filter(
    (p) => people.filter((x) => fullName(x) === fullName(p)).length === 1,
  );
  const questions: Question[] = [];
  for (const p of shuffle(
    input.filter((p) => people.some((x) => x.id === p.id)),
  ))
    for (const type of types) {
      const gender = personGender(p);
      if (!gender) continue;
      const nameMode =
        type === "name" || type === "photo-name" || type === "matching";
      const candidatesWithLabels = (
        nameMode ? uniqueNames : uniqueRoles
      ).filter((x) => personGender(x) === gender);
      const available =
        type === "role"
          ? candidatesWithLabels
          : candidatesWithLabels.filter(
              (x) =>
                x.photo_url &&
                people.filter((other) => other.photo_url === x.photo_url)
                  .length === 1,
            );
      const members = available.filter((x) =>
        input.some((subject) => subject.id === x.id),
      );
      const pool = members.length >= 2 ? members : available;
      if (!pool.some((x) => x.id === p.id) || pool.length < 2) continue;
      const candidates = shuffle([
        p,
        ...shuffle(pool.filter((x) => x.id !== p.id)).slice(0, 3),
      ]);
      const opts = candidates.map((x) => ({
        id: x.id,
        label: nameMode ? fullName(x) : roleLabel(x),
        ...(type.startsWith("photo") ? { person: x } : {}),
      }));
      let q: Question = {
        id: randomId(),
        key: `${type}:${p.id}`,
        type,
        prompt:
          type === "name"
            ? "Кто на этом портрете?"
            : type === "role"
              ? "Какую должность занимает этот человек?"
              : type === "photo-name"
                ? `Найдите: ${fullName(p)}`
                : `Кто занимает должность «${roleLabel(p)}»?`,
        person: p,
        options: opts,
        answer: p.id,
        person_ids: [p.id],
        explanation: `${fullName(p)} — ${roleLabel(p)}`,
      };
      if (type === "matching") {
        const group = [
          p,
          ...candidates
            .filter(
              (x) =>
                x.id !== p.id && input.some((subject) => subject.id === x.id),
            )
            .slice(0, 2),
        ];
        if (group.length < 2) continue;
        q = {
          ...q,
          prompt: "Сопоставьте портреты и имена",
          person: undefined,
          left: shuffle(group).map((x) => ({
            id: x.id,
            label: "Портрет",
            person: x,
          })),
          options: shuffle(group).map((x) => ({
            id: x.id,
            label: fullName(x),
          })),
          answer: group
            .map((x) => `${x.id}=${x.id}`)
            .sort()
            .join("|"),
          person_ids: group.map((x) => x.id),
          explanation: group.map((x) => fullName(x)).join(" · "),
        };
      }
      if (type === "boolean") {
        const candidate =
          Math.random() > 0.5 ? p : candidates.find((x) => x.id !== p.id)!;
        q = {
          ...q,
          prompt: "Верно ли утверждение?",
          statement: `Этот человек — ${roleLabel(candidate)}`,
          options: [
            { id: "true", label: "Верно" },
            { id: "false", label: "Неверно" },
          ],
          answer: String(candidate.id === p.id),
        };
      }
      if (type.startsWith("photo")) q.person = undefined;
      // Tokens are session-specific: neither a person UUID nor equal IDs in
      // matching columns should disclose the correct answer to the browser.
      const optionTokens = new Map(q.options.map((o) => [o.id, randomId()]));
      const leftTokens = new Map((q.left || []).map((o) => [o.id, randomId()]));
      q.answer =
        q.type === "matching"
          ? q.answer
              .split("|")
              .map((pair) => {
                const [l, r] = pair.split("=");
                return `${leftTokens.get(l)}=${optionTokens.get(r)}`;
              })
              .sort()
              .join("|")
          : optionTokens.get(q.answer)!;
      q.options = q.options.map((o) => ({ ...o, id: optionTokens.get(o.id)! }));
      q.left = q.left?.map((o) => ({ ...o, id: leftTokens.get(o.id)! }));
      questions.push(q);
    }
  // Keep the name format playable even without a comparison group.
  if (types.includes("name")) {
    const keys = new Set(questions.map((q) => q.key));
    const subjects = new Set(input.map((p) => p.id));
    for (const p of people) {
      if (subjects.has(p.id) && p.last_name.trim() && !keys.has(`name:${p.id}`))
        questions.push(surnameQuestion(p));
    }
  }
  return spreadQuestions(questions, count, priority);
}
// Cover every lesson member as a question subject, not merely a distractor.
// The configured count is a target: coverage can require a longer lesson.
export function generateLessonQuestions(
  people: Person[],
  types: QuestionType[],
  count: number,
  priority: string[] = [],
  alternatives: Person[] = people,
): Question[] {
  const sections = new Set(people.map((p) => p.section_id));
  const pool = generateQuestions(
    people,
    types,
    Infinity,
    priority,
    alternatives.filter((p) => sections.has(p.section_id)),
  );
  const uncovered = new Set(
    people.filter((p) => p.published && !p.archived).map((p) => p.id),
  );
  const selected: Question[] = [];
  const selectedKeys = new Set<string>();
  for (const q of pool) {
    if (!q.person_ids.some((id) => uncovered.has(id))) continue;
    selected.push(q);
    selectedKeys.add(q.key);
    q.person_ids.forEach((id) => uncovered.delete(id));
    if (!uncovered.size) break;
  }
  // A single card needs no comparison group, even in matching-only lessons.
  for (const p of people) {
    if (!uncovered.delete(p.id) || !p.last_name.trim()) continue;
    const question = surnameQuestion(p);
    selected.push(question);
    selectedKeys.add(question.key);
  }
  for (const q of pool) {
    if (selected.length >= count) break;
    if (!selectedKeys.has(q.key)) {
      selected.push(q);
      selectedKeys.add(q.key);
    }
  }
  return spreadQuestions(selected, selected.length, priority);
}
// Stable format quotas make exams comparable; shuffle people and question order.
export function generateExamQuestions(
  people: Person[],
  enabled: QuestionType[],
  count = 20,
): Question[] {
  const types = (Object.keys(questionLabels) as QuestionType[]).filter((t) =>
    enabled.includes(t),
  );
  const pool = generateQuestions(people, types, 500);
  const buckets = types.map((t) => pool.filter((q) => q.type === t));
  const quotas = new Map<QuestionType, number>();
  let total = 0;
  while (total < count && buckets.some((b) => b.length)) {
    for (const bucket of buckets) {
      const q = bucket.pop();
      if (q) {
        quotas.set(q.type, (quotas.get(q.type) || 0) + 1);
        total++;
      }
      if (total === count) break;
    }
  }
  return spreadQuestions(pool, count, [], quotas);
}
export function publicQuestion(q: Question): PublicQuestion {
  const {
    answer: _answer,
    explanation: _explanation,
    person_ids: _ids,
    ...safe
  } = q;
  void _answer;
  void _explanation;
  void _ids;
  const anonymous = (p: Person): Person => ({
    ...p,
    id: "",
    first_name: "",
    last_name: "",
    patronymic: "",
    role: "",
    department: "",
    bio: "",
    source: "",
  });
  return {
    ...safe,
    key: q.id,
    person: safe.person
      ? safe.type === "role"
        ? { ...safe.person, role: "", department: "", bio: "" }
        : anonymous(safe.person)
      : undefined,
    options: safe.options.map((o) => ({
      ...o,
      person: o.person ? anonymous(o.person) : undefined,
      label: o.person ? "Портрет" : o.label,
    })),
    left: safe.left?.map((o) => ({
      ...o,
      person: o.person ? anonymous(o.person) : undefined,
    })),
  };
}
export function validateAnswer(q: PublicQuestion, answer: string): boolean {
  if (q.type === "matching") {
    const pairs = answer.split("|").map((p) => p.split("="));
    return (
      pairs.length === q.left?.length &&
      new Set(pairs.map((p) => p[0])).size === pairs.length &&
      new Set(pairs.map((p) => p[1])).size === pairs.length &&
      pairs.every(
        ([l, r]) =>
          q.left?.some((o) => o.id === l) && q.options.some((o) => o.id === r),
      )
    );
  }
  return q.options.some((o) => o.id === answer);
}
export const scoreAnswer = (
  attempt: number,
  alreadyAwarded: boolean,
  first = 10,
  second = 5,
) => (alreadyAwarded ? 0 : attempt === 1 ? first : attempt === 2 ? second : 0);
export function applyProgress(
  previous: Progress,
  questions: Question[],
  correct: boolean[],
  lesson: string | null,
  mode: string,
  totalLessons: number,
): Progress {
  const p = structuredClone(previous);
  const now = new Date().toISOString();
  questions.forEach((q, i) => {
    if (correct[i]) {
      q.person_ids.forEach((id) => {
        if (!p.studied.includes(id)) p.studied.push(id);
      });
      if (q.key in p.mistakes) {
        p.mistakes[q.key]++;
        if (p.mistakes[q.key] >= 2) delete p.mistakes[q.key];
      }
    } else p.mistakes[q.key] = 0;
  });
  p.total += questions.length;
  p.correct += correct.filter(Boolean).length;
  if (lesson && !p.lessons.includes(lesson)) p.lessons.push(lesson);
  if (lesson && correct.every(Boolean) && !p.perfect.includes(lesson))
    p.perfect.push(lesson);
  const accuracy = Math.round(
    (correct.filter(Boolean).length / Math.max(1, questions.length)) * 100,
  );
  if (mode === "exam") p.exam_best = Math.max(p.exam_best, accuracy);
  p.history = [
    {
      date: now,
      title:
        mode === "exam"
          ? "Проверка знаний"
          : lesson
            ? "Учебный урок"
            : "Свободная тренировка",
      accuracy,
      mode,
    },
    ...p.history,
  ].slice(0, 100);
  for (const a of achievements) {
    const goal = a.id === "encyclopedia" ? totalLessons : a.goal;
    if (goal > 0 && a.value(p) >= goal && !p.achievement_dates[a.id])
      p.achievement_dates[a.id] = now;
  }
  return p;
}
export function gameResult(
  questions: Question[],
  correct: boolean[],
  xp = 0,
): GameResult {
  return {
    total: questions.length,
    correct: correct.filter(Boolean).length,
    accuracy: Math.round(
      (correct.filter(Boolean).length / Math.max(questions.length, 1)) * 100,
    ),
    xp,
    people: new Set(questions.flatMap((q) => q.person_ids)).size,
    review: questions.map((q, i) => ({
      prompt: q.prompt,
      explanation: q.explanation,
      correct: correct[i],
    })),
  };
}
export const rankCompare = (
  a: { xp: number; accuracy: number },
  b: { xp: number; accuracy: number },
) => b.xp - a.xp || b.accuracy - a.accuracy;
