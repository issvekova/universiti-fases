"use client";
export default function ErrorPage({ reset }: { reset: () => void }) {
  return (
    <div className="error-page">
      <h1>Что-то пошло не так</h1>
      <p>Попробуйте загрузить страницу ещё раз.</p>
      <button className="button primary" onClick={reset}>
        Повторить
      </button>
    </div>
  );
}
