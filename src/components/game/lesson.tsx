"use client";
import { useApp } from "@/components/provider";
import { Game } from "./game";
import { Empty } from "@/components/ui";
export function LessonGame({
  sectionSlug,
  lessonSlug,
}: {
  sectionSlug: string;
  lessonSlug: string;
}) {
  const { content, progress } = useApp();
  const section = content.sections.find((s) => s.slug === sectionSlug);
  const lessons = content.lessons.filter((l) => l.section_id === section?.id);
  const index = lessons.findIndex((l) => l.slug === lessonSlug);
  const lesson = lessons[index];
  const config = {
    mode: "lesson" as const,
    lesson_id: lesson?.id,
    types: lesson?.types || [],
    count: lesson?.question_count || 10,
  };
  if (!lesson) return <Empty title="Урок не найден" />;
  if (
    !lesson.unlocked &&
    index > 0 &&
    !progress.lessons.includes(lessons[index - 1].id) &&
    !progress.lessons.includes(lesson.id)
  )
    return (
      <Empty title="Сначала пройдите предыдущий урок">
        Свободная тренировка всегда доступна.
      </Empty>
    );
  return <Game config={config} />;
}
