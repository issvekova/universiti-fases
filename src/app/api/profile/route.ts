import { NextResponse } from "next/server";
import { authenticated, checkOrigin, failure } from "@/lib/server/http";
import { nicknameSchema } from "@/lib/validation";
import { currentAccount, destroySession } from "@/lib/auth/session";
import { query } from "@/lib/db/database";
export async function GET() {
  try {
    const profile = await currentAccount();
    return NextResponse.json(
      { profile, admin: profile?.admin || false },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (e) {
    return failure(e);
  }
}
export async function PATCH(request: Request) {
  try {
    checkOrigin(request);
    const { db, user } = await authenticated();
    const body = await request.json();
    const nickname = nicknameSchema.parse(body.nickname);
    const { error } = await db
      .from("profiles")
      .update({ nickname })
      .eq("id", user.id);
    if (error) throw error;
    return NextResponse.json({ ok: true });
  } catch (e) {
    return failure(e);
  }
}
export async function DELETE(request: Request) {
  try {
    checkOrigin(request);
    const { user, profile } = await authenticated();
    if (profile.admin)
      return NextResponse.json(
        { error: "Аккаунт владельца нельзя удалить из приложения" },
        { status: 403 },
      );
    const body = await request.json();
    if (body.confirm !== "УДАЛИТЬ")
      return NextResponse.json({ error: "Введите УДАЛИТЬ" }, { status: 400 });
    await destroySession();
    await query("delete from accounts where id=$1", [user.id]);
    return NextResponse.json({ ok: true });
  } catch (e) {
    return failure(e);
  }
}
