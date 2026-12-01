import { getContent } from "@/lib/data/content";
import { lessonScope } from "@/lib/game/lesson-scope";
import { HttpError } from "./http";

export async function checkLessonSession(session: {
  mode: string;
  complete: boolean;
  lesson_id: string | null;
  settings: { lesson_scope?: string };
}) {
  if (session.mode !== "lesson" || session.complete) return;
  const content = await getContent();
  if (!content.connected)
    throw new HttpError("Не удалось проверить материалы урока", 503);
  const lesson = content.lessons.find((l) => l.id === session.lesson_id);
  if (
    !lesson ||
    session.settings.lesson_scope !==
      lessonScope(content.people, lesson, content.lessons)
  )
    throw new HttpError(
      "Состав урока обновлён. Обновите страницу, чтобы начать урок с актуальными вопросами.",
      409,
    );
}
