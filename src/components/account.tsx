"use client";
import { apiError, errorMessage, TECHNICAL_ERROR } from "@/lib/errors";
import { ErrorText } from "@/components/error-text";
import { useEffect, useState } from "react";
import Link from "next/link";
import {
  Medal,
  Star,
  Landmark,
  GraduationCap,
  BookOpen,
  Sparkles,
  Trophy,
  LogOut,
} from "lucide-react";
import { useApp } from "@/components/provider";
import { Mascot } from "@/components/mascot";
import { Empty, ProgressBar, Modal } from "@/components/ui";
import { achievements } from "@/lib/config";
export { Login } from "./auth-form";
import { PasswordForm } from "./auth-form";
export function Achievements() {
  const { progress, content } = useApp();
  return (
    <>
      <div className="page-heading">
        <span className="eyebrow">ТВОЯ КОЛЛЕКЦИЯ ОТКРЫТИЙ</span>
        <h1>Маленькие победы, большой путь</h1>
        <p>
          Каждая награда — история о том, что ты узнал. Собирай их в своём
          темпе.
        </p>
      </div>
      <div className="achievements-grid">
        {achievements.map((a, i) => {
          const goal =
            a.id === "encyclopedia" ? content.lessons.length : a.goal;
          const value = a.value(progress);
          const earned = Boolean(progress.achievement_dates[a.id]);
          const Icon = [
            Medal,
            Landmark,
            Star,
            BookOpen,
            GraduationCap,
            Sparkles,
          ][i];
          return (
            <div
              className={`card achievement ${earned ? "earned" : ""}`}
              key={a.id}
            >
              <div className={`award-badge ${earned ? "earned" : ""}`}>
                <Icon />
              </div>
              <h3>{a.title}</h3>
              <p>{a.description}</p>
              <ProgressBar value={goal ? (value / goal) * 100 : 0} />
              <small>
                {earned
                  ? `Получено ${new Date(progress.achievement_dates[a.id]).toLocaleDateString("ru-RU")}`
                  : `${Math.min(value, goal)} / ${goal || "—"}`}
              </small>
            </div>
          );
        })}
      </div>
    </>
  );
}
export function Profile() {
  const { profile, progress, content, refresh, setNotice, admin } = useApp();
  const [editedName, setName] = useState<string | null>(null);

  const name = editedName ?? profile?.nickname ?? "";

  const [busy, setBusy] = useState(false);
  const [remove, setRemove] = useState(false);
  const [confirm, setConfirm] = useState("");
  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const r = await fetch("/api/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ nickname: name }),
      });
      const d = await r.json();
      if (!r.ok) throw apiError(d, r.status);
      await refresh();
      setNotice("Профиль сохранён");
    } catch (e) {
      setNotice(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };
  const logout = async () => {
    try {
      const response = await fetch("/api/auth", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "logout" }),
      });
      if (!response.ok) {
        setNotice(TECHNICAL_ERROR);
        return;
      }
      window.location.reload();
    } catch (error) {
      setNotice(errorMessage(error));
    }
  };
  const deleteAccount = async () => {
    setBusy(true);
    try {
      const r = await fetch("/api/profile", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ confirm }),
      });
      if (!r.ok) throw new Error("Не удалось удалить аккаунт");
      await logout();
    } catch (e) {
      setNotice(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <>
      <div className="profile-header">
        <div className="avatar">{profile?.nickname[0] || "Г"}</div>
        <div>
          <h1>{profile?.nickname || "Твой гостевой профиль"}</h1>
          <p>
            {profile
              ? "Все открытия в одном месте"
              : "Прогресс хранится только в этом браузере"}
          </p>
        </div>
      </div>
      {!profile && (
        <div className="notice">
          Для синхронизации между устройствами{" "}
          <Link href="/login">
            <strong>войдите в аккаунт</strong>
          </Link>
          . Гостевые результаты не переносятся в публичный рейтинг.
        </div>
      )}
      <div className="stats-grid">
        {[
          [progress.studied.length, "людей изучено"],
          [progress.lessons.length, "уроков пройдено"],
          [
            progress.total
              ? Math.round((progress.correct / progress.total) * 100) + "%"
              : "—",
            "точность",
          ],
          [profile?.xp || 0, "заработано XP"],
        ].map(([v, t]) => (
          <div className="card stat" key={t}>
            <div>
              <div className="stat-value">{v}</div>
              <span>{t}</span>
            </div>
          </div>
        ))}
      </div>
      <div className="dashboard-columns">
        <div className="stack">
          <div className="card panel">
            <h2>Мои разделы</h2>
            {content.sections.map((s) => {
              const lessons = content.lessons.filter(
                (l) => l.section_id === s.id,
              );
              const done = lessons.filter((l) =>
                progress.lessons.includes(l.id),
              ).length;
              return (
                <div key={s.id}>
                  <div className="progress-label">
                    <strong>{s.title}</strong>
                    <span>
                      {done} / {lessons.length}
                    </span>
                  </div>
                  <ProgressBar
                    value={(done / Math.max(1, lessons.length)) * 100}
                  />
                </div>
              );
            })}
          </div>
          <div className="card panel">
            <h2>История обучения</h2>
            {progress.history.length ? (
              progress.history.map((h, i) => (
                <div key={`${h.date}-${i}`} className="history-row">
                  <div>
                    <strong>{h.title}</strong>
                    <br />
                    <span>{new Date(h.date).toLocaleString("ru-RU")}</span>
                  </div>
                  <strong>{h.accuracy}%</strong>
                </div>
              ))
            ) : (
              <p style={{ marginTop: 16 }}>
                Здесь появятся завершённые занятия.
              </p>
            )}
          </div>
        </div>
        <div className="card panel">
          {profile ? (
            <form className="stack" onSubmit={save}>
              <h2>Настройки профиля</h2>
              <label>
                Никнейм
                <input
                  value={name}
                  minLength={2}
                  maxLength={30}
                  required
                  onChange={(e) => setName(e.target.value)}
                />
              </label>

              <button disabled={busy} className="button primary">
                Сохранить
              </button>
              <button
                type="button"
                className="button secondary"
                onClick={logout}
              >
                <LogOut size={18} />
                Выйти
              </button>
              <button
                hidden={admin}
                type="button"
                className="button danger"
                onClick={() => setRemove(true)}
              >
                Удалить аккаунт
              </button>
            </form>
          ) : (
            <>
              <Mascot mood="explain" />
              <h2>Знакомства продолжаются</h2>
              <p>Твои награды и изученные лица уже ждут тебя.</p>
              <Link
                href="/achievements"
                className="button secondary"
                style={{ marginTop: 20 }}
              >
                Мои достижения
              </Link>
            </>
          )}
        </div>
      </div>
      {profile && (
        <div className="card panel" style={{ maxWidth: 500, marginTop: 25 }}>
          <PasswordForm />
        </div>
      )}
      <Modal
        open={remove}
        onOpenChange={setRemove}
        title="Удалить аккаунт и прогресс?"
      >
        <p>
          Профиль, результаты, достижения и XP будут удалены без возможности
          восстановления. Введите УДАЛИТЬ.
        </p>
        <input
          aria-label="Подтверждение удаления"
          value={confirm}
          onChange={(e) => setConfirm(e.target.value)}
          style={{ margin: "20px 0" }}
        />
        <button
          disabled={confirm !== "УДАЛИТЬ" || busy}
          className="button danger"
          onClick={deleteAccount}
        >
          Удалить навсегда
        </button>
      </Modal>
    </>
  );
}
type Entry = {
  id: string;
  nickname: string;
  xp: number;
  accuracy: number;
  rank: number;
  exam_accuracy: number | null;
  exam_count: number;
};
export function Leaderboard() {
  const { content, profile } = useApp();
  const [entries, setEntries] = useState<Entry[]>([]);
  const [mine, setMine] = useState<Entry | null>(null);
  const [page, setPage] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  useEffect(() => {
    let alive = true;
    fetch(`/api/leaderboard?page=${page}`, { cache: "no-store" })
      .then(async (r) => {
        const d = await r.json();
        if (!r.ok) throw apiError(d, r.status);
        if (alive) {
          setEntries(d.entries);
          setMine(d.mine);
          setError("");
          setLoading(false);
        }
      })
      .catch((e) => {
        if (alive) {
          setError(errorMessage(e));
          setLoading(false);
        }
      });
    return () => {
      alive = false;
    };
  }, [page, profile?.id]);
  return (
    <>
      <div className="page-heading">
        <span className="eyebrow">УЧИТЬСЯ ИНТЕРЕСНЕЕ ВМЕСТЕ</span>
        <h1>Рейтинг активистов</h1>
        <p>
          Места распределяются по XP за обучение и экзамены. Рядом — средняя
          точность последних пяти завершённых экзаменов. В рейтинге участвуют
          все незаблокированные аккаунты, кроме администратора.
        </p>
      </div>

      {error ? (
        <Empty title="Рейтинг недоступен">
          <ErrorText message={error} />
        </Empty>
      ) : loading ? (
        <p>Загружаем рейтинг…</p>
      ) : !entries.length ? (
        <Empty
          title={
            content.connected
              ? "Стань первым в рейтинге"
              : "Стань первым в рейтинге"
          }
        >
          <p>
            {content.connected
              ? "Проходи уроки после входа и зарабатывай XP."
              : "База временно недоступна. Попробуйте позже."}
          </p>
          <Link href={profile ? "/learn" : "/login"} className="button primary">
            {profile ? "Начать обучение" : "Войти в аккаунт"}
          </Link>
        </Empty>
      ) : (
        <>
          {page === 0 && (
            <div className="podium">
              {entries.slice(0, 3).map((e, i) => (
                <div key={e.id}>
                  <Trophy
                    style={{
                      margin: "auto",
                      color: i === 0 ? "#c99b35" : "#8c9fba",
                    }}
                  />
                  <div className="avatar">{e.nickname[0]}</div>
                  <h3>{e.nickname}</h3>
                  <strong>{e.xp} XP</strong>
                  <p>{i + 1} место</p>
                </div>
              ))}
            </div>
          )}
          {mine && (
            <div className="notice">
              Твоё место: <strong>{mine.rank}</strong> · {mine.xp} XP ·{" "}
              {mine.exam_accuracy === null
                ? "пока нет завершённых экзаменов"
                : `${mine.exam_accuracy}% за последние экзамены (${mine.exam_count})`}
            </div>
          )}
          <div className="card table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Место</th>
                  <th>Участник</th>
                  <th>XP</th>
                  <th>Последние экзамены</th>
                </tr>
              </thead>
              <tbody>
                {entries.map((e) => (
                  <tr key={e.id}>
                    <td>{e.rank}</td>
                    <td>{e.nickname}</td>
                    <td>{e.xp}</td>
                    <td>
                      {e.exam_accuracy === null
                        ? "Пока нет"
                        : `${e.exam_accuracy}% · ${e.exam_count} экз.`}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="button-row" style={{ marginTop: 20 }}>
            <button
              disabled={!page}
              className="button secondary"
              onClick={() => setPage(page - 1)}
            >
              Назад
            </button>
            <button
              disabled={entries.length < 20}
              className="button secondary"
              onClick={() => setPage(page + 1)}
            >
              Далее
            </button>
          </div>
        </>
      )}
    </>
  );
}
