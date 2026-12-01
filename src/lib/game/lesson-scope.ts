import type { Lesson, Person } from "@/types";

export function lessonPeople(
  people: Person[],
  lesson: Lesson,
  lessons: Lesson[] = [],
): Person[] {
  const sectionLessons = lessons
    .filter((l) => l.published && l.section_id === lesson.section_id)
    .sort((a, b) => a.sort_order - b.sort_order || a.id.localeCompare(b.id));
  const sectionPeople = people
    .filter(
      (p) => p.published && !p.archived && p.section_id === lesson.section_id,
    )
    .sort((a, b) => a.sort_order - b.sort_order || a.id.localeCompare(b.id));
  const index = sectionLessons.findIndex((l) => l.id === lesson.id);
  // The introduction and the next lesson partition the current section.
  // Use stable ordering so new sessions cannot randomly change these groups.
  if (index >= 0) {
    if (index === sectionLessons.length - 1) return sectionPeople;
    if (index === 0) return sectionPeople.slice(0, 5);
    if (index === 1) return sectionPeople.slice(5);
  }
  const ids = new Set(lesson.person_ids);
  return sectionPeople.filter((p) => ids.has(p.id));
}

// Saved questions contain answer options too. Rebuild the whole session when
// membership changes, rather than trying to filter individual questions.
export function lessonScope(
  people: Person[],
  lesson: Lesson,
  lessons: Lesson[] = [],
): string {
  return JSON.stringify([
    "coverage-v2",
    lesson.section_id,
    lesson.types,
    lesson.question_count,
    lessonPeople(people, lesson, lessons)
      .map((p) => p.id)
      .sort(),
  ]);
}
