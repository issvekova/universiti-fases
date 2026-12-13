"use client";
import Link from "next/link";
import {
  Play,
  Users,
  BookOpen,
  Target,
  Trophy,
  GraduationCap,
  Layers,
  RotateCcw,
  Landmark,
  Sparkles,
  Medal,
  Check,
  Lock,
} from "lucide-react";
import { useApp } from "@/components/provider";
import { Mascot } from "@/components/mascot";
import { Portrait, ProgressBar, Empty } from "@/components/ui";
import { achievements } from "@/lib/config";
export function Dashboard() {
  const { content, progress, profile } = useApp();
  const next =
    content.lessons.find((l) => !progress.lessons.includes(l.id)) ||
    content.lessons[0];
  const section = content.sections.find((s) => s.id === next?.section_id);
  const learned = progress.lessons.length;
  return (
    <>
      <section className="hero">
        <div className="hero-copy">
          <span className="eyebrow">
            <span /> ЗНАКОМСТВО НАЧИНАЕТСЯ ЗДЕСЬ
          </span>
          <h1>{content.settings.title}</h1>
          <h2>Знай тех, кто создаёт Бауманку.</h2>
          <p>
            Лица становятся знакомыми, имена — близкими.
            <br className="desktop" /> Исследуй университет в своём темпе.
          </p>
          <div className="button-row">
            <Link href="/learn" className="button white">
              <Play size={18} fill="currentColor" />
              {learned ? "Продолжить обучение" : "Начать обучение"}
            </Link>
            <Link className="button hero-secondary" href="/practice">
              Быстрая тренировка
            </Link>
          </div>
          <div className="hero-foot">
            <span>
              <Check size={15} />
              Короткие уроки
            </span>
            <span>
              <Check size={15} />
              Без ограничений
            </span>
            <span>
              <Check size={15} />В твоём темпе
            </span>
          </div>
        </div>
        <div className="hero-art">
          <div className="orbit orbit-one" />
          <div className="orbit orbit-two" />
          <div className="floating-chip chip-top">
            <Sparkles size={18} />
            Рад знакомству!
          </div>
          <Mascot />
          <div className="floating-chip chip-bottom">
            <Landmark size={20} />
            Вместе делаем университет лучше
          </div>
          <span className="spark s1">✦</span>
          <span className="spark s2">✧</span>
          <span className="spark s3">+</span>
        </div>
      </section>
      <div className="stats-grid">
        {[
          {
            icon: Users,
            value: progress.studied.length,
            label: "людей изучено",
            suffix: `/ ${content.people.length}`,
            className: "blue",
          },
          {
            icon: BookOpen,
            value: learned,
            label: "уроков пройдено",
            suffix: `/ ${content.lessons.length}`,
            className: "violet",
          },
          {
            icon: Target,
            value: progress.total
              ? `${Math.round((progress.correct / progress.total) * 100)}%`
              : "—",
            label: "точность ответов",
            suffix: "",
            className: "teal",
          },
          {
            icon: Trophy,
            value: profile ? profile.xp : "—",
            label: profile ? "заработано XP" : "рейтинг после входа",
            suffix: "",
            className: "gold",
          },
        ].map(({ icon: Icon, ...s }) => (
          <div className="stat card" key={s.label}>
            <div className={`icon-tile ${s.className}`}>
              <Icon size={23} />
            </div>
            <div>
              <div className="stat-value">
                {s.value} <small>{s.suffix}</small>
              </div>
              <span>{s.label}</span>
            </div>
          </div>
        ))}
      </div>
      <div className="dashboard-columns">
        <div>
          <div className="section-heading">
            <h2>Твой путь знакомства</h2>
            <Link href="/learn">Все разделы</Link>
          </div>
          {next && section ? (
            <div className="continue-card card">
              <div className="continue-top">
                <span className="icon-tile blue">
                  <Landmark size={25} />
                </span>
                <span className="pill">
                  {learned ? "Продолжаем" : "Начнём с главного"}
                </span>
              </div>
              <h3>{section.title}</h3>
              <p>
                {next.title} · {next.question_count} заданий
              </p>
              <div className="progress-label">
                <span>Прогресс раздела</span>
                <strong>
                  {
                    progress.lessons.filter((id) =>
                      content.lessons.some(
                        (l) => l.id === id && l.section_id === section.id,
                      ),
                    ).length
                  }{" "}
                  /{" "}
                  {
                    content.lessons.filter((l) => l.section_id === section.id)
                      .length
                  }{" "}
                  урока
                </strong>
              </div>
              <ProgressBar
                value={
                  (progress.lessons.filter((id) =>
                    content.lessons.some(
                      (l) => l.id === id && l.section_id === section.id,
                    ),
                  ).length /
                    Math.max(
                      1,
                      content.lessons.filter((l) => l.section_id === section.id)
                        .length,
                    )) *
                  100
                }
              />
              <Link
                className="button primary"
                href={`/learn/${section.slug}/${next.slug}`}
              >
                <Play size={17} fill="currentColor" />
                {learned ? "Продолжить" : "Открыть первый урок"}
              </Link>
              <div className="mini-path">
                <span className="node done">
                  <Check />
                </span>
                <i />
                <span className="node current">
                  <BookOpen />
                </span>
                <i />
                <span className="node">
                  <Lock size={18} />
                </span>
              </div>
            </div>
          ) : (
            <Empty title="Готовим новые знакомства">
              Здесь появятся первые учебные материалы.
            </Empty>
          )}
          <div className="section-heading spaced">
            <h2>Можно начать с малого</h2>
            <span className="muted">Выбери свой формат</span>
          </div>
          <div className="quick-grid">
            {[
              {
                href: "/practice",
                icon: Layers,
                title: "Разминка для памяти",
                text: "Знакомые лица, новые задания",
                color: "blue",
              },
              {
                href: "/practice/mistakes",
                icon: RotateCcw,
                title: "Повторить сложное",
                text: "Ошибаться — часть обучения",
                color: "violet",
              },
              {
                href: "/exam",
                icon: GraduationCap,
                title: "Проверить себя",
                text: "Собери знания воедино",
                color: "teal",
              },
              {
                href: "/leaderboard",
                icon: Trophy,
                title: "Рейтинг активистов",
                text: "Учиться интереснее вместе",
                color: "gold",
              },
            ].map(({ icon: Icon, ...x }) => (
              <Link key={x.href} className="quick-card card" href={x.href}>
                <span className={`icon-tile ${x.color}`}>
                  <Icon size={23} />
                </span>
                <h3>{x.title}</h3>
                <p>{x.text}</p>
              </Link>
            ))}
          </div>
        </div>
        <aside className="right-column">
          <div className="section-heading">
            <h2>Твои открытия</h2>
            <Link href="/achievements">Все</Link>
          </div>
          <div className="card awards-preview">
            <div className="award-icons">
              {achievements.slice(0, 3).map((a, i) => (
                <div
                  className={`award-badge ${progress.achievement_dates[a.id] ? "earned" : ""}`}
                  key={a.id}
                >
                  {i === 0 ? <Medal /> : i === 1 ? <Landmark /> : <Sparkles />}
                </div>
              ))}
            </div>
            <h3>
              {learned
                ? "Каждый урок — новое открытие"
                : "Большой путь с первого шага"}
            </h3>
            <p>Пройди первый урок и получи свою первую награду.</p>
            <div className="progress-label">
              <span>Открыто достижений</span>
              <strong>
                {
                  achievements.filter((a) => progress.achievement_dates[a.id])
                    .length
                }{" "}
                / {achievements.length}
              </strong>
            </div>
            <ProgressBar
              value={
                (achievements.filter((a) => progress.achievement_dates[a.id])
                  .length /
                  achievements.length) *
                100
              }
            />
          </div>
          <div className="tip-card">
            <Mascot mood="explain" />
            <div>
              <span className="eyebrow">СОВЕТ БАЙТА</span>
              <h3>Не спеши запоминать всех</h3>
              <p>
                Пять новых лиц за раз — уже отличное начало. А я помогу
                закрепить!
              </p>
            </div>
          </div>
          <div className="section-heading spaced">
            <h2>Познакомимся?</h2>
            <Link href="/people">Все лица</Link>
          </div>
          <div className="card people-preview">
            {content.people.slice(0, 3).map((p) => (
              <Link href={`/people?person=${p.id}`} key={p.id}>
                <Portrait person={p} />
                <div>
                  <strong>
                    {p.first_name} {p.last_name}
                  </strong>
                  <span>{p.role}</span>
                </div>
              </Link>
            ))}
            {!content.people.length && <p>Персоны скоро появятся.</p>}
          </div>
        </aside>
      </div>
      {!profile && (
        <div className="join-banner">
          <div className="icon-tile blue">
            <Users />
          </div>
          <div>
            <h3>Твой прогресс заслуживает сохранения</h3>
            <p>
              Войди, чтобы продолжать с любого устройства и участвовать в
              рейтинге.
            </p>
          </div>
          <Link href="/login" className="button secondary">
            Создать профиль
          </Link>
        </div>
      )}
    </>
  );
}
