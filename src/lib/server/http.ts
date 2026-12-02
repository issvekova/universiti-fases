import "server-only";
import { NextResponse } from "next/server";
import { ZodError } from "zod";
import { currentAccount } from "@/lib/auth/session";
import { databaseClient } from "@/lib/db/client";
import { PublicError, TECHNICAL_ERROR } from "@/lib/errors";
export class HttpError extends PublicError {
  constructor(
    message: string,
    public status = 400,
  ) {
    super(message);
  }
}
export async function authenticated(admin = false) {
  const profile = await currentAccount();
  if (!profile) throw new HttpError("Войдите в аккаунт", 401);
  if (admin && !profile.admin)
    throw new HttpError("Редактирование доступно только владельцу", 403);
  return { db: databaseClient(), user: { id: profile.id }, profile };
}
export function checkOrigin(request: Request) {
  const origin = request.headers.get("origin");
  const site = process.env.SITE_URL || process.env.NEXT_PUBLIC_SITE_URL;
  const expected = site ? new URL(site).origin : new URL(request.url).origin;
  const local =
    process.env.NODE_ENV !== "production" &&
    origin &&
    ["http://localhost:3000", "http://127.0.0.1:3000"].includes(origin);
  if (
    (origin && origin !== expected && !local) ||
    request.headers.get("sec-fetch-site") === "cross-site"
  )
    throw new HttpError(TECHNICAL_ERROR, 403);
}
export async function limit(user: string, action: string, count = 60) {
  const { data, error } = await databaseClient().rpc("consume_rate_limit", {
    p_user: user,
    p_action: action,
    p_limit: count,
  });
  if (error) throw error;
  if (!data)
    throw new HttpError("Слишком много запросов. Подождите минуту.", 429);
}
export function failure(error: unknown) {
  if (error instanceof HttpError)
    return NextResponse.json(
      {
        error: error.status < 500 ? error.message : TECHNICAL_ERROR,
        userFacing: error.status < 500,
      },
      { status: error.status },
    );
  if (error instanceof ZodError)
    return NextResponse.json(
      {
        error: "Проверьте заполненные поля и формат данных.",
        userFacing: true,
      },
      { status: 400 },
    );
  console.error(
    error instanceof Error ? error.message : "Server operation failed",
  );
  return NextResponse.json(
    { error: TECHNICAL_ERROR, userFacing: false },
    { status: 500 },
  );
}
