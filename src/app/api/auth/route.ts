import { NextResponse } from "next/server";
import { z } from "zod";
import { createHash } from "node:crypto";
import {
  checkOrigin,
  failure,
  HttpError,
  authenticated,
} from "@/lib/server/http";
import { database, query } from "@/lib/db/database";
import { authLimit, createSession, destroySession } from "@/lib/auth/session";
import { hashPassword, verifyPassword } from "@/lib/auth/password";
import { nicknameSchema } from "@/lib/validation";
import { readOwnerHash, writeOwnerHash } from "@/lib/auth/owner";
const schema = z.object({
  action: z.enum(["login", "register", "logout", "password"]),
  login: z
    .string()
    .trim()
    .toLowerCase()
    .regex(
      /^[a-z0-9_.-]{3,32}$/,
      "Логин: 3–32 латинские буквы, цифры, точка, дефис или подчёркивание",
    )
    .optional(),
  password: z.string().min(1).max(128).optional(),
  nickname: nicknameSchema.optional(),
  newPassword: z
    .string()
    .min(8, "Новый пароль: не менее 8 символов")
    .max(128)
    .optional(),
});
const dummy =
  "scrypt:00000000000000000000000000000000:0000000000000000000000000000000000000000000000000000000000000000";
export async function POST(request: Request) {
  try {
    checkOrigin(request);
    if (Number(request.headers.get("content-length") || 0) > 8192)
      throw new HttpError("Слишком большой запрос", 413);
    const body = schema.parse(await request.json());
    if (body.action === "logout") {
      await destroySession();
      return NextResponse.json({ ok: true });
    }
    const ip =
      process.env.TRUST_PROXY === "true"
        ? request.headers.get("x-forwarded-for")?.split(",").at(-1)?.trim() ||
          "unknown"
        : "local";
    const ipKey = createHash("sha256").update(ip).digest("hex");
    if (!(await authLimit(`ip:${ipKey}`, 30, 60)))
      throw new HttpError("Слишком много попыток. Подождите минуту.", 429);
    if (body.action === "password") {
      const { user, profile } = await authenticated();
      if (!body.password || !body.newPassword)
        throw new HttpError("Введите текущий и новый пароль");
      if (!(await authLimit(`password:${user.id}`, 8, 600)))
        throw new HttpError("Подождите 10 минут перед следующей попыткой", 429);
      const oldPassword = body.password;
      const newPassword = body.newPassword;
      const managedOwner = profile.login === "admin" && Boolean(process.env.ADMIN_PASSWORD_FILE);
      const hash = await (await database()).transaction(async (tx) => {
        const { rows } = await tx.query<{ password_hash: string }>(
          "select password_hash from accounts where id=$1 for update", [user.id],
        );
        const row = rows[0];
        if (!row) throw new HttpError("Войдите в аккаунт", 401);
        if (managedOwner && (await readOwnerHash()) !== row.password_hash)
          throw new HttpError("Конфигурация пароля изменена. Требуется перезапуск приложения.", 409);
        if (!(await verifyPassword(oldPassword, row.password_hash)))
          throw new HttpError("Текущий пароль неверен");
        const next = await hashPassword(newPassword);
        await tx.query("update accounts set password_hash=$1 where id=$2", [next, user.id]);
        await tx.query("delete from auth_sessions where user_id=$1", [user.id]);
        await tx.query("delete from auth_limits where key=$1", [`password:${user.id}`]);
        if (managedOwner) {
          await tx.query("delete from auth_limits where key like $1", ["login:%:admin"]);
          await writeOwnerHash(next);
        }
        return next;
      });
      if (!(await createSession(user.id, hash)))
        throw new HttpError("Пароль изменился. Войдите заново.", 409);
      return NextResponse.json({ ok: true });
    }
    if (!body.login || !body.password)
      throw new HttpError("Введите логин и пароль");
    if (body.action === "register" && body.login === "admin")
      throw new HttpError("Этот логин недоступен", 409);
    const loginLimitKey = `${body.action}:${ipKey}:${body.login}`;
    if (!(await authLimit(loginLimitKey, 10, 600)))
      throw new HttpError("Слишком много попыток. Подождите 10 минут.", 429);
    if (body.action === "register") {
      if (body.password.length < 8)
        throw new HttpError("Пароль должен содержать не менее 8 символов");
      const hash = await hashPassword(body.password);
      const id = crypto.randomUUID();
      try {
        await (
          await database()
        ).transaction(async (tx) => {
          await tx.query(
            "insert into accounts(id,login,password_hash) values($1,$2,$3)",
            [id, body.login, hash],
          );
          await tx.query("update profiles set nickname=$1 where id=$2", [
            body.nickname || body.login,
            id,
          ]);
        });
      } catch (error) {
        if ((error as { code?: string }).code === "23505")
          throw new HttpError("Этот логин уже занят", 409);
        throw error;
      }
      if (!(await createSession(id, hash)))
        throw new HttpError("Аккаунт создан. Войдите заново.", 409);
      return NextResponse.json({ ok: true }, { status: 201 });
    }
    const { rows } = await query<{
      id: string;
      password_hash: string;
      blocked: boolean;
    }>(
      "select a.id,a.password_hash,p.blocked from accounts a join profiles p on p.id=a.id where a.login=$1",
      [body.login],
    );
    const row = rows[0];
    if (body.login === "admin" && row && process.env.ADMIN_PASSWORD_FILE && row.password_hash !== await readOwnerHash()) {
      console.error("Administrator password configuration mismatch");
      throw new HttpError("Требуется синхронизация конфигурации администратора", 503);
    }
    const valid = await verifyPassword(
      body.password,
      row?.password_hash || dummy,
    );
    if (!row || !valid || row.blocked)
      throw new HttpError("Неверный логин или пароль", 401);
    if (!(await createSession(row.id, row.password_hash)))
      throw new HttpError("Неверный логин или пароль", 401);
    await query("delete from auth_limits where key=$1", [loginLimitKey]);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return failure(error);
  }
}
