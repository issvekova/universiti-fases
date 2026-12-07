"use client";
import {
  apiError,
  errorMessage,
  PublicError,
  TECHNICAL_ERROR,
} from "@/lib/errors";
import { ErrorText } from "@/components/error-text";
import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { X, Check, RotateCcw, BookOpen } from "lucide-react";
import { useApp } from "@/components/provider";
import { Portrait, ProgressBar, Empty, Modal } from "@/components/ui";
import { Mascot } from "@/components/mascot";
import {
  generateQuestions,
  generateLessonQuestions,
  generateExamQuestions,
  publicQuestion,
  applyProgress,
  gameResult,
} from "@/lib/game/engine";
import { fullName } from "@/lib/config";
import { randomId } from "@/lib/random-id";
import { lessonPeople, lessonScope } from "@/lib/game/lesson-scope";
import type { GameConfig } from "./setup";
import type { GameSession, Question, AnswerResult, GameResult } from "@/types";
type LocalState = {
  session: GameSession;
  questions: Question[];
  correct: boolean[];
  attempts: Record<number, number>;
  settled: boolean;
  lessonScope?: string;
};
async function api(path: string, body?: unknown) {
  const r = await fetch(
    path,
    body
      ? {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        }
      : undefined,
  );
  const d = await r.json();
  if (!r.ok) throw apiError(d, r.status);
  return d;
}
export function Game({
  config,
  onExit,
}: {
  config: GameConfig;
  onExit?: () => void;
}) {
  const {
    content,
    progress,
    profile,
    saveProgress,
    refresh,
    ready,
    setNotice,
  } = useApp();
  const [session, setSession] = useState<GameSession | null>(null);
  const [selected, setSelected] = useState("");
  const [feedback, setFeedback] = useState<AnswerResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const pendingRequest = useRef<{ signature: string; id: string } | null>(null);
  const [result, setResult] = useState<GameResult | null>(null);
  const [pairs, setPairs] = useState<Record<string, string>>({});
  const [left, setLeft] = useState("");
  const [exit, setExit] = useState(false);
  const local = useRef<LocalState | null>(null);
  const locked = useRef(false);
  const initialized = useRef(false);
  const key = `faces-game:${profile?.id || "guest"}:${JSON.stringify(config)}`;
  const persist = useCallback(
    (state: LocalState) => {
      local.current = state;
      try {
        localStorage.setItem(key, JSON.stringify(state));
      } catch {
        setNotice(TECHNICAL_ERROR);
      }
    },
    [key, setNotice],
  );
  const finishLocal = useCallback(
    (state: LocalState) => {
      if (state.settled) return;
      const p = applyProgress(
        progress,
        state.questions,
        state.correct,
        config.lesson_id || null,
        config.mode,
        content.lessons.length,
      );
      const newAwards = Object.keys(p.achievement_dates).filter(
        (id) => !progress.achievement_dates[id],
      );
      saveProgress(p);
      state.settled = true;
      const completed = gameResult(state.questions, state.correct);
      state.session = { ...state.session, complete: true, result: completed };
      persist(state);
      setResult(completed);
      if (newAwards.length)
        setNotice("Новое достижение! Загляните в свою коллекцию наград.");
    },
    [
      progress,
      config.lesson_id,
      config.mode,
      content.lessons.length,
      saveProgress,
      persist,
      setNotice,
    ],
  );
  useEffect(() => {
    if (!ready || initialized.current) return;
    initialized.current = true;
    async function start() {
      try {
        if (profile) {
          const saved = sessionStorage.getItem(key);
          if (saved) {
            try {
              const s = await api(`/api/game?session=${saved}`);
              setSession(s);
              if (s.result) setResult(s.result);
              return;
            } catch {
              sessionStorage.removeItem(key);
            }
          }
          const s = await api("/api/game", { ...config });
          sessionStorage.setItem(key, s.id);
          setSession(s);
        } else {
          const lesson =
            config.mode === "lesson"
              ? content.lessons.find((l) => l.id === config.lesson_id)
              : undefined;
          if (config.mode === "lesson" && !lesson)
            throw new PublicError("Урок не найден");
          const currentScope = lesson
            ? lessonScope(content.people, lesson, content.lessons)
            : undefined;
          const saved = localStorage.getItem(key);
          if (saved) {
            try {
              const state = JSON.parse(saved) as LocalState;
              if (
                state.session &&
                Array.isArray(state.questions) &&
                state.questions.length &&
                !state.settled &&
                state.lessonScope === currentScope
              ) {
                local.current = state;
                setSession({ ...state.session });
                if (state.session.index >= state.questions.length)
                  queueMicrotask(() => finishLocal(state));
                return;
              }
            } catch {
              /* Start a clean session if browser storage is damaged. */
            }
          }
          const people = lesson
            ? lessonPeople(content.people, lesson, content.lessons)
            : content.people.filter(
                (p) => !config.section_id || p.section_id === config.section_id,
              );
          let questions = lesson
            ? generateLessonQuestions(
                people,
                lesson.types.filter((t) =>
                  content.settings.enabled_types.includes(t),
                ),
                lesson.question_count,
                Object.keys(progress.mistakes),
              )
            : config.mode === "exam"
              ? generateExamQuestions(
                  content.people,
                  content.settings.enabled_types,
                )
              : generateQuestions(
                  people,
                  config.types,
                  500,
                  Object.keys(progress.mistakes),
                );
          if (config.mode === "mistakes")
            questions = questions.filter((q) => q.key in progress.mistakes);
          if (!lesson) questions = questions.slice(0, config.count);
          if (!questions.length)
            throw new PublicError(
              "Для выбранного режима пока недостаточно подходящих данных. Выберите другой раздел или формат.",
            );
          const s: GameSession = {
            id: randomId(),
            mode: config.mode,
            lesson_id: config.lesson_id || null,
            questions: questions.map(publicQuestion),
            index: 0,
            answers: {},
          };
          const state = {
            session: s,
            questions,
            correct: [],
            attempts: {},
            settled: false,
            lessonScope: currentScope,
          };
          local.current = state;
          localStorage.setItem(key, JSON.stringify(state));
          setSession({ ...s });
        }
      } catch (e) {
        setError(errorMessage(e));
      }
    }
    void start();
  }, [ready, profile, config, content, key, progress.mistakes, finishLocal]);

  const submit = async (skip = false) => {
    if (!session || locked.current || (feedback && !skip) || (!selected && !skip)) return;
    locked.current = true;
    setBusy(true);
    setError("");
    try {
      let response: AnswerResult;
      if (profile) {
        const signature = JSON.stringify([
          session.id,
          session.index,
          selected,
          skip,
        ]);
        if (pendingRequest.current?.signature !== signature)
          pendingRequest.current = { signature, id: randomId() };
        response = await api("/api/game/answer", {
          session_id: session.id,
          index: session.index,
          answer: selected,
          request_id: pendingRequest.current.id,
          skip,
        });
        pendingRequest.current = null;
      } else {
        const state = local.current!;
        const index = state.session.index;
        const q = state.questions[index];
        const attempts = state.attempts[index] || 0;
        const correct = selected === q.answer && !skip;
        state.attempts[index] = attempts + (skip ? 0 : 1);
        state.correct[index] = correct && attempts === 0;
        const retry = !correct && !skip && config.mode !== "exam";
        const next = retry ? index : index + 1;
        response = {
          ...(config.mode === "exam"
            ? {}
            : { correct, answer: q.answer, explanation: q.explanation }),
          xp: 0,
          next,
          finished: next === state.questions.length,
          retry,
        };
        // The persisted guest cursor may advance before feedback is dismissed.
        // Never mutate the session object currently rendered by React.
        state.session = {
          ...state.session,
          answers: { ...state.session.answers, [index]: response },
          index: retry ? index : next,
        };
        persist(state);
      }
      setFeedback(response);
      if (skip || config.mode === "exam") {
        await advance(response);
      }
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      locked.current = false;
      setBusy(false);
    }
  };
  const advance = async (response = feedback) => {
    if (!response || !session) return;
    if (response.finished) {
      if (profile) {
        const s = await api(`/api/game?session=${session.id}`);
        setSession(s);
        setResult(s.result);
        sessionStorage.removeItem(key);
        await refresh();
      } else finishLocal(local.current!);
      return;
    }
    setSession((current) => current ? { ...current, index: response.next } : current);
    setSelected("");
    setPairs({});
    setLeft("");
    setFeedback(null);
  };
  const continueGame = async () => {
    if (locked.current || !feedback) return;
    locked.current = true;
    setBusy(true);
    setError("");
    try {
      await advance();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      locked.current = false;
      setBusy(false);
    }
  };
  const restart = () => {
    localStorage.removeItem(key);
    sessionStorage.removeItem(key);
    window.location.reload();
  };
  if (result)
    return (
      <div className="game result">
        <Mascot mood={result.accuracy === 100 ? "award" : "complete"} />
        <span
          className="eyebrow"
          style={{ justifyContent: "center", color: "#6996cf" }}
        >
          ЕЩЁ ОДНО ОТКРЫТИЕ
        </span>
        <h1>
          {result.accuracy === 100
            ? "Идеальное прохождение!"
            : config.mode === "exam"
              ? "Проверка завершена!"
              : "Отличная работа!"}
        </h1>
        <p>Ты сделал университет немного лучше.</p>
        <div
          className="result-stats"
          style={{ gridTemplateColumns: `repeat(${profile ? 3 : 2},1fr)` }}
        >
          {[
            [`${result.correct}/${result.total}`, "верных с первой попытки"],
            [`${result.accuracy}%`, "точность"],
            ...(profile ? [[`+${result.xp} XP`, "заработано"]] : []),
          ].map(([v, t]) => (
            <div className="card" key={t}>
              <strong>{v}</strong>
              <span>{t}</span>
            </div>
          ))}
        </div>
        {!profile && (
          <p style={{ marginBottom: 20, fontSize: 14 }}>
            Гостевой прогресс сохранён в этом браузере. Рейтинговые XP доступны
            после входа.
          </p>
        )}
        <div className="button-row" style={{ justifyContent: "center" }}>
          <Link href="/learn" className="button primary">
            <BookOpen size={18} />
            Вернуться к карте
          </Link>
          <button className="button secondary" onClick={restart}>
            <RotateCcw size={18} />
            Повторить
          </button>
          <Link href="/practice/mistakes" className="button secondary">
            Разобрать сложное
          </Link>
        </div>
        <div className="card review">
          <h2 style={{ padding: 20 }}>Разбор ответов</h2>
          {result.review.map((r, i) => (
            <details key={i}>
              <summary>
                {r.correct ? "✓" : "○"} {r.prompt}
              </summary>
              <p>{r.explanation}</p>
            </details>
          ))}
        </div>
      </div>
    );
  if (!session)
    return error ? (
      <Empty title="Не удалось начать тренировку">
        <p>
          <ErrorText message={error} />
        </p>
        <Link className="button primary" href="/practice">
          Выбрать другой режим
        </Link>
      </Empty>
    ) : (
      <div className="empty">Подготавливаем задания…</div>
    );
  const q = session.questions[session.index];
  if (!q)
    return (
      <Empty title="Завершаем тренировку">
        <button className="button primary" onClick={restart}>
          Новая тренировка
        </button>
      </Empty>
    );
  const selectPair = (right: string) => {
    if (!left || feedback) return;
    const next = { ...pairs };
    for (const k of Object.keys(next)) if (next[k] === right) delete next[k];
    next[left] = right;
    setPairs(next);
    setLeft("");
    setSelected(
      Object.keys(next).length === q.left?.length
        ? Object.entries(next)
            .map(([l, r]) => `${l}=${r}`)
            .sort()
            .join("|")
        : "",
    );
  };
  return (
    <div className="game">
      <div className="game-top">
        <button
          className="icon-button"
          aria-label="Выйти из урока"
          onClick={() => setExit(true)}
        >
          <X size={20} />
        </button>
        <ProgressBar value={(session.index / session.questions.length) * 100} />
        <span>
          {session.index + 1} из {session.questions.length}
        </span>
      </div>
      {error && (
        <div role="alert" className="notice error">
          <ErrorText message={error} />
        </div>
      )}
      <div className="card game-card">
        <span
          className="eyebrow"
          style={{ justifyContent: "center", color: "#7a99c0" }}
        >
          {config.mode === "exam" ? "ПРОВЕРКА ЗНАНИЙ" : "ЗНАКОМЫЕ ЛИЦА"}
        </span>
        <h1>{q.prompt}</h1>
        {q.person && (
          <>
            <div className="game-portrait">
              <Portrait person={q.person} anonymous={q.type !== "role"} />
            </div>
            {q.type === "role" && (
              <h3 className="game-person-name">{fullName(q.person)}</h3>
            )}
          </>
        )}
        {q.statement && <h3>{q.statement}</h3>}
        {q.type === "matching" ? (
          <div className="matching-grid">
            <div className="matching-col">
              {q.left?.map((o, i) => (
                <button
                  key={o.id}
                  disabled={busy || Boolean(feedback)}
                  className={`option match-photo ${left === o.id ? "selected" : ""} ${pairs[o.id] ? "paired" : ""}`}
                  onClick={() => setLeft(o.id)}
                >
                  {o.person && <Portrait person={o.person} anonymous />}
                  <span>
                    Портрет {i + 1}
                    {pairs[o.id] && " ✓"}
                  </span>
                </button>
              ))}
            </div>
            <div className="matching-col">
              {q.options.map((o) => (
                <button
                  key={o.id}
                  disabled={busy || Boolean(feedback)}
                  className={`option ${Object.values(pairs).includes(o.id) ? "paired" : ""}`}
                  onClick={() => selectPair(o.id)}
                >
                  {o.label}
                  {Object.entries(pairs).find(([, r]) => r === o.id) && (
                    <small>
                      {" "}
                      {q.left!.findIndex(
                        (x) =>
                          x.id ===
                          Object.entries(pairs).find(([, r]) => r === o.id)![0],
                      ) + 1}
                    </small>
                  )}
                </button>
              ))}
            </div>
          </div>
        ) : (
          <div className="options">
            {q.options.map((o, i) => (
              <button
                disabled={busy || Boolean(feedback)}
                key={o.id}
                onClick={() => setSelected(o.id)}
                className={`option ${o.person ? "photo" : ""} ${selected === o.id ? "selected" : ""}`}
                aria-pressed={selected === o.id}
              >
                {o.person ? (
                  <Portrait person={o.person} anonymous />
                ) : (
                  <>
                    <span className="option-number">{i + 1}</span>
                    {o.label}
                  </>
                )}
              </button>
            ))}
          </div>
        )}
      </div>
      {feedback && config.mode !== "exam" && (
        <div
          className={`feedback ${feedback.correct ? "" : "incorrect"}`}
          role="status"
        >
          <Mascot mood={feedback.correct ? "correct" : "error"} />
          <div>
            <h3>
              {feedback.correct
                ? "Верно! Так держать."
                : "Пока не совсем. Давай запомним."}
            </h3>
            <p>{feedback.explanation}</p>
          </div>
        </div>
      )}
      <div className="game-bottom">
        <p>
          {config.mode === "exam"
            ? "Разбор ответов будет в конце"
            : "Можно ошибаться. Главное — продолжать."}
        </p>
        {feedback ? (
          feedback.retry ? (
            <div className="button-row">
              <button
                className="button secondary"
                disabled={busy}
                onClick={() => {
                  setFeedback(null);
                  setSelected("");
                  setPairs({});
                  setLeft("");
                }}
              >
                Попробовать ещё
              </button>
              <button
                disabled={busy}
                className="button primary"
                onClick={() => submit(true)}
              >
                Продолжить
              </button>
            </div>
          ) : (
            <button
              disabled={busy}
              className="button primary"
              onClick={() => void continueGame()}
            >
              Продолжить
            </button>
          )
        ) : (
          <button
            disabled={!selected || busy}
            className="button primary"
            onClick={() => submit()}
          >
            {busy ? (
              "Сохраняем…"
            ) : config.mode === "exam" ? (
              "Ответить"
            ) : (
              <>
                <Check size={18} />
                Проверить
              </>
            )}
          </button>
        )}
      </div>
      <Modal open={exit} onOpenChange={setExit} title="Продолжим позже?">
        <p>
          Текущая тренировка сохранена. Можно вернуться и продолжить с этого
          места.
        </p>
        <div className="button-row" style={{ marginTop: 22 }}>
          <button className="button primary" onClick={() => setExit(false)}>
            Остаться
          </button>
          {onExit ? (
            <button className="button secondary" onClick={onExit}>
              Выйти
            </button>
          ) : (
            <Link className="button secondary" href="/learn">
              К карте обучения
            </Link>
          )}
        </div>
      </Modal>
    </div>
  );
}
