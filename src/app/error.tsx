"use client";
import { ErrorText } from "@/components/error-text";
import { TECHNICAL_ERROR } from "@/lib/errors";
export default function ErrorPage({ retry }: { retry: () => void }) {
  return (
    <div className="error-page">
      <h1>Что-то пошло не так</h1>
      <p>
        <ErrorText message={TECHNICAL_ERROR} />
      </p>
      <button className="button primary" onClick={retry}>
        Повторить
      </button>
    </div>
  );
}
