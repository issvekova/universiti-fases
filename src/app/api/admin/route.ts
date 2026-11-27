import { NextResponse } from "next/server";
import sharp from "sharp";
import {
  authenticated,
  checkOrigin,
  failure,
  HttpError,
  limit,
} from "@/lib/server/http";
import {
  personSchema,
  sectionSchema,
  lessonSchema,
  settingsSchema,
} from "@/lib/validation";
import { generateQuestions } from "@/lib/game/engine";
import type { Person } from "@/types";
import { query } from "@/lib/db/database";
export async function GET() {
  try {
    const { db } = await authenticated(true);
    const [p, s, l, profiles, ledger, audit, sessions] = await Promise.all([
      db.from("people").select("*").order("sort_order"),
      db.from("sections").select("*").order("sort_order"),
      db.from("lessons").select("*").order("sort_order"),
      db
        .from("profiles")
        .select("id,nickname,xp,blocked,created_at")
        .order("created_at", { ascending: false })
        .limit(100),
      db
        .from("xp_ledger")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(100),
      db
        .from("audit_log")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(30),
      db
        .from("game_sessions")
        .select("id", { count: "exact", head: true })
        .eq("complete", true),
    ]);
    if (
      p.error ||
      s.error ||
      l.error ||
      profiles.error ||
      ledger.error ||
      audit.error ||
      sessions.error
    )
      throw new Error("Database read failed");
    return NextResponse.json({
      people: p.data,
      sections: s.data,
      lessons: l.data,
      profiles: profiles.data,
      ledger: ledger.data,
      audit: audit.data,
      completions: sessions.count,
    });
  } catch (e) {
    return failure(e);
  }
}
export async function POST(request: Request) {
  try {
    checkOrigin(request);
    const { db, user } = await authenticated(true);
    await limit(user.id, "admin", 60);
    if (request.headers.get("content-type")?.includes("multipart/form-data")) {
      const form = await request.formData();
      const file = form.get("file");
      if (
        !(file instanceof File) ||
        file.size > 5 * 1024 * 1024 ||
        !["image/jpeg", "image/png", "image/webp"].includes(file.type)
      )
        throw new HttpError("Выберите JPG, PNG или WebP до 5 МБ");
      const bytes = Buffer.from(await file.arrayBuffer());
      const metadata = await sharp(bytes, {
        limitInputPixels: 25_000_000,
      }).metadata();
      if (!["jpeg", "png", "webp"].includes(metadata.format || ""))
        throw new HttpError("Неподдерживаемое изображение");
      const output = await sharp(bytes, { limitInputPixels: 25_000_000 })
        .rotate()
        .resize(1000, 1200, { fit: "inside", withoutEnlargement: true })
        .webp({ quality: 85 })
        .toBuffer();
      const id = crypto.randomUUID();
      await query("insert into uploads(id,content) values($1,$2)", [
        id,
        output,
      ]);
      return NextResponse.json({ url: `/api/uploads/${id}` });
    }
    const body = await request.json();
    let result;
    if (body.entity === "people") {
      const input = personSchema.parse(body.data);
      const { data, error } = await db
        .from("people")
        .upsert(input)
        .select()
        .single();
      if (error) throw error;
      result = data;
    } else if (body.entity === "sections") {
      const input = sectionSchema.parse(body.data);
      const { data, error } = await db
        .from("sections")
        .upsert(input)
        .select()
        .single();
      if (error) throw error;
      result = data;
    } else if (body.entity === "lessons") {
      const input = lessonSchema.parse(body.data);
      const { data: people, error: pe } = await db
        .from("people")
        .select("*")
        .in("id", input.person_ids)
        .eq("section_id", input.section_id);
      if (pe || people?.length !== input.person_ids.length)
        throw new HttpError("Выберите людей из этого раздела");
      const generated = generateQuestions(
        people as Person[],
        input.types,
        input.question_count,
      );
      if (input.published && generated.length < input.question_count)
        throw new HttpError(
          `Доступно ${generated.length} вопросов. Уменьшите количество или добавьте людей.`,
        );
      const { data, error } = await db
        .from("lessons")
        .upsert(input)
        .select()
        .single();
      if (error) throw error;
      result = data;
    } else if (body.entity === "settings") {
      const input = settingsSchema.parse(body.data);
      const { error } = await db
        .from("app_settings")
        .upsert({ id: 1, value: input });
      if (error) throw error;
      result = input;
    } else if (body.entity === "profiles") {
      if (typeof body.data.blocked !== "boolean" || body.data.id === user.id)
        throw new HttpError("Нельзя изменить этот профиль");
      const { error } = await db
        .from("profiles")
        .update({ blocked: body.data.blocked })
        .eq("id", body.data.id);
      if (error) throw error;
      result = { id: body.data.id, blocked: body.data.blocked };
    } else if (body.entity === "import") {
      if (!Array.isArray(body.data) || body.data.length > 500)
        throw new HttpError("Не более 500 записей за раз");
      const inputs = body.data.map((v: unknown) =>
        personSchema.omit({ id: true }).parse(v),
      );
      const { data: existing, error: readError } = await db
        .from("people")
        .select("first_name,last_name,patronymic,role");
      if (readError) throw readError;
      const keys = new Set(
        (existing || []).map((v) =>
          `${v.first_name}|${v.last_name}|${v.patronymic}|${v.role}`.toLowerCase(),
        ),
      );
      for (const p of inputs) {
        const key =
          `${p.first_name}|${p.last_name}|${p.patronymic}|${p.role}`.toLowerCase();
        if (keys.has(key))
          throw new HttpError(
            `Дубликат: ${p.last_name} ${p.first_name}. Импорт отменён, записи не изменены.`,
          );
        keys.add(key);
      }
      const { data, error } = await db
        .from("people")
        .insert(inputs)
        .select("id");
      if (error) throw error;
      result = { imported: data.length };
    } else throw new HttpError("Неизвестная операция");
    const { error: auditError } = await db.from("audit_log").insert({
      actor: user.id,
      action: "save",
      entity: body.entity,
      payload: {
        id: "id" in result ? result.id : null,
        count: "imported" in result ? result.imported : null,
      },
    });
    if (auditError)
      throw new HttpError(
        "Изменение сохранено, но журнал недоступен. Проверьте базу.",
        503,
      );
    return NextResponse.json({ ok: true, data: result });
  } catch (e) {
    return failure(e);
  }
}
