"use client";
import { ErrorText } from "@/components/error-text";
import { TECHNICAL_ERROR } from "@/lib/errors";

export default function GlobalError({ retry }: { retry: () => void }) {
  return (
    <html lang="ru">
      <body
        style={{
          fontFamily: "sans-serif",
          padding: 32,
          maxWidth: 650,
          margin: "auto",
        }}
      >
        <h1>Не удалось загрузить страницу</h1>
        <p>
          <ErrorText message={TECHNICAL_ERROR} />
        </p>
        <button onClick={retry}>Повторить</button>
      </body>
    </html>
  );
}
