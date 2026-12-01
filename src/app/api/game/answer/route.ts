import { NextResponse } from "next/server";
import {
  authenticated,
  checkOrigin,
  failure,
  HttpError,
  limit,
} from "@/lib/server/http";
import { answerSchema } from "@/lib/validation";
import { checkLessonSession } from "@/lib/server/lesson-session";
export async function POST(request: Request) {
  try {
    checkOrigin(request);
    const { db, user } = await authenticated();
    await limit(user.id, "answer", 100);
    const body = answerSchema.parse(await request.json());
    const session = await db
      .from("game_sessions")
      .select()
      .eq("id", body.session_id)
      .eq("user_id", user.id)
      .single();
    if (session.error || !session.data)
      throw new HttpError("Тренировка не найдена", 404);
    await checkLessonSession(session.data);
    const { data, error } = await db.rpc("submit_game_answer", {
      p_user: user.id,
      p_session: body.session_id,
      p_index: body.index,
      p_answer: body.answer,
      p_request: body.request_id,
      p_skip: body.skip,
    });
    if (error)
      throw new HttpError(
        "Ответ не принят. Обновите страницу и попробуйте снова.",
        409,
      );
    return NextResponse.json(data);
  } catch (e) {
    return failure(e);
  }
}
