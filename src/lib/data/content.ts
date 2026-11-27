import "server-only";
import { databaseClient } from "@/lib/db/client";
import { defaultSettings } from "@/lib/config";
import type { Content } from "@/types";
export async function getContent(): Promise<Content> {
  const db = databaseClient();
  const [people, sections, lessons, settings] = await Promise.all([
    db
      .from("people")
      .select()
      .eq("published", true)
      .eq("archived", false)
      .order("sort_order"),
    db.from("sections").select().eq("published", true).order("sort_order"),
    db.from("lessons").select().eq("published", true).order("sort_order"),
    db.from("app_settings").select().eq("id", 1).single(),
  ]);
  const error =
    people.error || sections.error || lessons.error || settings.error;
  const publicPeople = people.data.filter((p) =>
    sections.data.some((s) => s.id === p.section_id),
  );
  return {
    people: publicPeople,
    sections: sections.data,
    lessons: lessons.data.filter((l) =>
      sections.data.some((s) => s.id === l.section_id),
    ),
    settings: { ...defaultSettings, ...settings.data?.value },
    demo: publicPeople.some((p) => p.demo),
    connected: !error,
    ...(error
      ? { error: "База данных недоступна. Проверьте настройки сервера." }
      : {}),
  };
}
