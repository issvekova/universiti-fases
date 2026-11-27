"use client";
import { useState } from "react";
import Link from "next/link";
import { useApp } from "@/components/provider";
import { Game } from "./game";
import { Empty } from "@/components/ui";
import { Mascot } from "@/components/mascot";
import { questionLabels } from "@/lib/config";
import type { QuestionType } from "@/types";
export type GameConfig = {
  mode: "lesson" | "practice" | "mistakes" | "exam";
  lesson_id?: string;
  section_id?: string;
  types: QuestionType[];
  count: number;
};
export function GameSetup({
  mode,
}: {
  mode: "practice" | "mistakes" | "exam";
}) {
  const { content, progress } = useApp();
  const [section, setSection] = useState("");
  const [type, setType] = useState("mixed");
  const [count, setCount] = useState(10);
  const [start, setStart] = useState<GameConfig | null>(null);
  if (start) return <Game config={start} onExit={() => setStart(null)} />;
  const mistakes = Object.keys(progress.mistakes);
  const exam = mode === "exam";
  return (
    <>
      <div className="page-heading">
        <span className="eyebrow">
          {exam ? "СОБЕРИ ЗНАНИЯ ВОЕДИНО" : "УЧИСЬ В СВОЁМ ТЕМПЕ"}
        </span>
        <h1>
          {exam
            ? "Проверка знаний"
            : mode === "mistakes"
              ? "Повторить сложное"
              : "Тренировка без ограничений"}
        </h1>
        <p>
          {exam
            ? "Смешанные задания из всех разделов. Ответы и разбор — после завершения."
            : mode === "mistakes"
              ? "Повторим то, что пока не запомнилось. Два верных ответа подряд — и вопрос освоен."
              : "Выбери формат и потренируй память. Ошибки помогают учиться."}
        </p>
      </div>
      {content.people.length < 2 ? (
        <Empty title="Нужно немного больше материала">
          Для тренировки нужны хотя бы два опубликованных персонажа.
        </Empty>
      ) : mode === "mistakes" && !mistakes.length ? (
        <Empty title="Здесь пока всё спокойно">
          <p>Сложные вопросы появятся после тренировок.</p>
          <Link href="/practice" className="button primary">
            Перейти к тренировке
          </Link>
        </Empty>
      ) : (
        <div className="card panel" style={{ maxWidth: 740, margin: "auto" }}>
          {exam ? (
            <>
              <div className="exam-intro">
                <Mascot mood="explain" className="exam-mascot" />
                <h2>Готов проверить себя?</h2>
                <p>
                  До 20 уникальных заданий · {content.sections.length} раздела ·
                  Без таймера. Результат сохранится после последнего ответа.
                  Повторять можно сколько угодно.
                </p>
              </div>
              <p className="notice">
                Награда за экзамен: 50–64% → {content.settings.xp_exam_50} XP;
                65–79% → {content.settings.xp_exam_65} XP; 80–89% →{" "}
                {content.settings.xp_exam} XP; 90–99% →{" "}
                {content.settings.xp_exam_90} XP; 100% →{" "}
                {content.settings.xp_exam_perfect} XP. Ниже 50% — без XP.
              </p>
            </>
          ) : (
            <div className="form-grid">
              <label>
                Раздел
                <select
                  value={section}
                  onChange={(e) => setSection(e.target.value)}
                >
                  <option value="">Все разделы</option>
                  {content.sections.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.title}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Тип задания
                <select value={type} onChange={(e) => setType(e.target.value)}>
                  <option value="mixed">Смешанный формат</option>
                  {content.settings.enabled_types.map((t) => (
                    <option key={t} value={t}>
                      {questionLabels[t]}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Количество вопросов
                <select
                  value={count}
                  onChange={(e) => setCount(Number(e.target.value))}
                >
                  {[5, 10, 20, 500].map((n) => (
                    <option key={n} value={n}>
                      {n === 500 ? "Все доступные" : n}
                    </option>
                  ))}
                </select>
              </label>
            </div>
          )}
          {!exam && (
            <div className="notice" style={{ marginTop: 25 }}>
              {mode === "mistakes" && (
                <>
                  Верный ответ с первой попытки в этой отработке позволяет
                  добрать награду за вопрос до {content.settings.xp_first} XP.
                  Повторно полная награда не начисляется.{" "}
                </>
              )}
              Вопросы не повторяются в одной тренировке.
            </div>
          )}
          <button
            className="button primary"
            onClick={() =>
              setStart({
                mode,
                ...(section ? { section_id: section } : {}),
                types:
                  type === "mixed"
                    ? content.settings.enabled_types
                    : [type as QuestionType],
                count: exam ? 20 : count,
              })
            }
          >
            {exam ? "Начать экзамен" : "Начать тренировку"}
          </button>
        </div>
      )}
    </>
  );
}
