import { NextResponse } from "next/server";
import { PublicError } from "@/lib/errors";
import {
  authenticated,
  checkOrigin,
  failure,
  HttpError,
  limit,
} from "@/lib/server/http";
import { getContent } from "@/lib/data/content";
import { startSchema } from "@/lib/validation";
import {
  generateQuestions,
  generateLessonQuestions,
  generateExamQuestions,
  publicQuestion,
  spreadQuestions,
} from "@/lib/game/engine";
import type { Question, Progress } from "@/types";
import {
  lessonPeople,
  lessonScope,
  QUESTION_RULES_VERSION,
} from "@/lib/game/lesson-scope";
import { checkLessonSession } from "@/lib/server/lesson-session";
export async function POST(request: Request) {
  try {
    checkOrigin(request);
    const { db, user, profile } = await authenticated();
    await limit(user.id, "start", 12);
    const body = startSchema.parse(await request.json());
    const content = await getContent();
    const lesson =
      body.mode === "lesson" && body.lesson_id
        ? content.lessons.find((l) => l.id === body.lesson_id)
        : null;
    if (body.mode === "lesson" && !lesson)
      throw new HttpError("Урок не найден", 404);
    const progress = profile.progress as Progress;
    if (lesson) {
      const lessons = content.lessons.filter(
        (l) => l.section_id === lesson.section_id,
      );
      const idx = lessons.findIndex((l) => l.id === lesson.id);
      if (
        !lesson.unlocked &&
        idx > 0 &&
        !progress.lessons.includes(lessons[idx - 1].id) &&
        !progress.lessons.includes(lesson.id)
      )
        throw new HttpError("Сначала пройдите предыдущий урок", 403);
    }
    const people = lesson
      ? lessonPeople(content.people, lesson, content.lessons)
      : content.people.filter(
          (p) =>
            content.sections.some((s) => s.id === p.section_id) &&
            (body.mode === "exam" ||
              !body.section_id ||
              p.section_id === body.section_id),
        );
    const types = (
      body.mode === "exam"
        ? content.settings.enabled_types
        : lesson?.types || body.types
    ).filter((t) => content.settings.enabled_types.includes(t));
    let questions;
    if (lesson) {
      try {
        questions = generateLessonQuestions(
          people,
          types,
          lesson.question_count,
          Object.keys(progress.mistakes),
          content.people,
        );
      } catch (error) {
        if (error instanceof PublicError) throw new HttpError(error.message);
        throw error;
      }
    } else {
      questions =
        body.mode === "exam"
          ? generateExamQuestions(people, types)
          : generateQuestions(
              people,
              types,
              500,
              Object.keys(progress.mistakes),
            );
      if (body.mode === "mistakes")
        questions = spreadQuestions(
          questions.filter((q) => q.key in progress.mistakes),
        );
      questions = questions.slice(0, body.mode === "exam" ? 20 : body.count);
    }
    if (!questions.length)
      throw new HttpError("Недостаточно материалов для этого режима");
    const { data, error } = await db
      .from("game_sessions")
      .insert({
        user_id: user.id,
        mode: body.mode,
        lesson_id: lesson?.id || null,
        questions,
        public_questions: questions.map(publicQuestion),
        settings: {
          ...content.settings,
          question_version: QUESTION_RULES_VERSION,
          ...(lesson
            ? {
                lesson_scope: lessonScope(
                  content.people,
                  lesson,
                  content.lessons,
                ),
              }
            : {}),
        },
        total_lessons: content.lessons.length,
      })
      .select("id,mode,lesson_id,public_questions,index,answers")
      .single();
    if (error) throw error;
    return NextResponse.json({ ...data, questions: data.public_questions });
  } catch (e) {
    return failure(e);
  }
}
export async function GET(request: Request) {
  try {
    const { db, user } = await authenticated();
    const id = new URL(request.url).searchParams.get("session");
    const { data, error } = await db
      .from("game_sessions")
      .select("*")
      .eq("id", id)
      .eq("user_id", user.id)
      .single();
    if (error || !data) throw new HttpError("Тренировка не найдена", 404);
    await checkLessonSession(data);
    if (new Date(data.expires_at).getTime() < Date.now() && !data.complete)
      throw new HttpError("Тренировка истекла. Начните новую.", 410);
    const result = data.complete ? data.result : undefined;
    return NextResponse.json({
      id: data.id,
      mode: data.mode,
      lesson_id: data.lesson_id,
      index: data.index,
      questions: (data.questions as Question[]).map(publicQuestion),
      answers: {},
      complete: data.complete,
      result,
    });
  } catch (e) {
    return failure(e);
  }
}
