"use client";
import Link from "next/link";
import {
  Landmark,
  GraduationCap,
  Users,
  Lock,
  Check,
  BookOpen,
  Star,
} from "lucide-react";
import { useApp } from "@/components/provider";
import { ProgressBar, Empty } from "@/components/ui";
import { lessonPeople } from "@/lib/game/lesson-scope";
const peoplePlural = new Intl.PluralRules("ru");
function formatPeople(count: number) {
  return `${count} ${peoplePlural.select(count) === "few" ? "человека" : "человек"}`;
}
export function Learn({ slug }: { slug?: string }) {
  const { content, progress } = useApp();
  const sections = slug
    ? content.sections.filter((s) => s.slug === slug)
    : content.sections;
  return (
    <>
      <div className="page-heading">
        <span className="eyebrow">ШАГ ЗА ШАГОМ</span>
        <h1>
          {slug ? sections[0]?.title || "Раздел не найден" : "Путь знакомства"}
        </h1>
        <p>Каждое новое лицо — ещё одна точка на карте твоего университета.</p>
      </div>
      {!sections.length ? (
        <Empty title="Материалы скоро появятся">
          Администратор ещё не опубликовал разделы.
        </Empty>
      ) : !slug ? (
        <div className="section-grid">
          {sections.map((s, i) => {
            const lessons = content.lessons.filter(
              (l) => l.section_id === s.id,
            );
            const done = lessons.filter((l) =>
              progress.lessons.includes(l.id),
            ).length;
            const Icon = [Landmark, GraduationCap, Users][i % 3];
            return (
              <div className="card section-card" key={s.id}>
                <span
                  className="icon-tile"
                  style={{ background: s.color + "15", color: s.color }}
                >
                  <Icon />
                </span>
                <h2>{s.title}</h2>
                <p>{s.description}</p>
                <div className="progress-label">
                  <span>
                    {formatPeople(
                      content.people.filter((p) => p.section_id === s.id)
                        .length,
                    )}
                  </span>
                  <strong>
                    {done} / {lessons.length} урока
                  </strong>
                </div>
                <ProgressBar
                  value={(done / Math.max(1, lessons.length)) * 100}
                />
                <Link href={`/learn/${s.slug}`} className="button secondary">
                  {done ? "Продолжить" : "Открыть раздел"}
                </Link>
              </div>
            );
          })}
        </div>
      ) : (
        <>
          {sections.map((s) => (
            <div key={s.id}>
              <div className="button-row">
                <Link
                  href={`/people?section=${s.id}`}
                  className="button secondary"
                >
                  <Users size={18} />
                  Изучить карточки
                </Link>
                <Link href="/learn" className="button secondary">
                  Все разделы
                </Link>
              </div>
              <div className="lesson-map">
                {content.lessons
                  .filter((l) => l.section_id === s.id)
                  .map((l, i, lessons) => {
                    const peopleCount = lessonPeople(
                      content.people,
                      l,
                      content.lessons,
                    ).length;
                    const done = progress.lessons.includes(l.id);
                    const unlocked =
                      l.unlocked ||
                      i === 0 ||
                      progress.lessons.includes(lessons[i - 1].id);
                    return (
                      <div className="lesson-row" key={l.id}>
                        <div
                          className={`lesson-node ${done ? "complete" : unlocked ? "available" : ""}`}
                        >
                          {progress.perfect.includes(l.id) ? (
                            <Star />
                          ) : done ? (
                            <Check />
                          ) : unlocked ? (
                            <BookOpen />
                          ) : (
                            <Lock />
                          )}
                        </div>
                        <div className="lesson-content card">
                          <h3>{l.title}</h3>
                          <p>{l.description}</p>
                          <span className="muted">
                            {formatPeople(peopleCount)} · до{" "}
                            {Math.max(l.question_count, peopleCount)} заданий
                          </span>
                          <div style={{ marginTop: 14 }}>
                            {unlocked || done ? (
                              <Link
                                href={`/learn/${s.slug}/${l.slug}`}
                                className="button primary"
                              >
                                {done ? "Повторить урок" : "Начать урок"}
                              </Link>
                            ) : (
                              <span className="pill">
                                После предыдущего урока
                              </span>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}
              </div>
            </div>
          ))}
        </>
      )}
    </>
  );
}
