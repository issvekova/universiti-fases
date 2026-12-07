"use client";
import { apiError, errorMessage } from "@/lib/errors";
import { ErrorText } from "@/components/error-text";
import { useState } from "react";
import Link from "next/link";
import { useApp } from "@/components/provider";
import { Mascot } from "@/components/mascot";
export function Login() {
  const { profile } = useApp();
  const [mode, setMode] = useState<"login" | "register">("login");
  const [login, setLogin] = useState("");
  const [password, setPassword] = useState("");
  const [nickname, setNickname] = useState("");

  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setMessage("");
    try {
      const response = await fetch("/api/auth", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: mode,
          login,
          password,
          ...(mode === "register" ? { nickname: nickname || login } : {}),
        }),
      });
      const data = await response.json();
      if (!response.ok) {
        if (mode === "login" && response.status === 401) {
          setMessage("Неправильный логин или пароль.");
          return;
        }
        throw apiError(data, response.status);
      }
      window.location.assign(new URL("/profile", window.location.origin).href);
    } catch (error) {
      setMessage(errorMessage(error));
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="card login-card">
      <Mascot />
      <h1>
        {profile
          ? "Ты уже с нами"
          : mode === "login"
            ? "С возвращением!"
            : "Давай знакомиться"}
      </h1>
      <p>
        Войди по логину и паролю.
        <br />
        Уроки, достижения и прогресс сохраняются в аккаунте.
      </p>
      {profile ? (
        <Link className="button primary" href="/profile">
          Открыть профиль
        </Link>
      ) : (
        <>
          <div className="segmented" style={{ marginBottom: 24 }}>
            <button
              className={mode === "login" ? "selected" : ""}
              onClick={() => {
                setMode("login");
                setMessage("");
              }}
            >
              Вход
            </button>
            <button
              className={mode === "register" ? "selected" : ""}
              onClick={() => {
                setMode("register");
                setMessage("");
              }}
            >
              Регистрация
            </button>
          </div>
          <form className="stack" onSubmit={submit}>
            <label>
              Логин
              <input
                required
                autoComplete="username"
                autoCapitalize="none"
                minLength={3}
                maxLength={32}
                pattern="[A-Za-z0-9_.\-]+"
                placeholder="Ваш логин"
                value={login}
                onChange={(e) => setLogin(e.target.value)}
              />
            </label>
            {mode === "register" && (
              <label>
                Имя в профиле
                <input
                  autoComplete="nickname"
                  maxLength={30}
                  value={nickname}
                  onChange={(e) => setNickname(e.target.value)}
                  placeholder="Как к вам обращаться"
                />
              </label>
            )}
            <label>
              Пароль
              <input
                required
                type="password"
                autoComplete={
                  mode === "login" ? "current-password" : "new-password"
                }
                minLength={mode === "register" ? 8 : 1}
                maxLength={128}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </label>
            {mode === "register" && (
              <p style={{ fontSize: 13 }}>
                Ваш никнейм, XP и результаты экзаменов будут видны в общем
                рейтинге.
              </p>
            )}
            {mode === "register" && (
              <p style={{ fontSize: 13 }}>
                Логин — латинские буквы и цифры. Пароль — не менее 8 символов.
              </p>
            )}
            <button disabled={busy} className="button primary">
              {busy
                ? "Подождите…"
                : mode === "login"
                  ? "Войти"
                  : "Создать аккаунт"}
            </button>
          </form>
        </>
      )}
      {message && (
        <div role="alert" className="notice error" style={{ marginTop: 20 }}>
          <ErrorText message={message} />
        </div>
      )}
      <p style={{ fontSize: 13, marginTop: 25 }}>
        Продолжая, вы принимаете{" "}
        <Link href="/about">правила использования</Link> и{" "}
        <Link href="/privacy">условия конфиденциальности</Link>.
      </p>
    </div>
  );
}
export function PasswordForm() {
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  return (
    <form
      className="stack"
      style={{ marginTop: 28 }}
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        try {
          const response = await fetch("/api/auth", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              action: "password",
              password: current,
              newPassword: next,
            }),
          });
          const data = await response.json();
          if (!response.ok) throw apiError(data, response.status);
          setCurrent("");
          setNext("");
          setMessage("Пароль изменён. Сессии на других устройствах завершены.");
        } catch (error) {
          setMessage(errorMessage(error));
        } finally {
          setBusy(false);
        }
      }}
    >
      <h3>Сменить пароль</h3>
      <label>
        Текущий пароль
        <input
          required
          type="password"
          autoComplete="current-password"
          value={current}
          onChange={(e) => setCurrent(e.target.value)}
        />
      </label>
      <label>
        Новый пароль
        <input
          required
          type="password"
          autoComplete="new-password"
          minLength={8}
          maxLength={128}
          value={next}
          onChange={(e) => setNext(e.target.value)}
        />
      </label>
      <button className="button secondary" disabled={busy}>
        Обновить пароль
      </button>
      {message && (
        <p role="status">
          <ErrorText message={message} />
        </p>
      )}
    </form>
  );
}
