"use client";
import { useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { useApp } from "@/components/provider";
import { Portrait, Modal, Empty } from "@/components/ui";
import { fullName } from "@/lib/config";
export function People() {
  const { content } = useApp();
  const search = useSearchParams();
  const [query, setQuery] = useState("");
  const [section, setSection] = useState(search.get("section") || "");
  const [selected, setSelected] = useState<string | null>(search.get("person"));
  const [mode, setMode] = useState("open");
  const [revealed, setRevealed] = useState(false);
  const people = content.people.filter(
    (p) =>
      (!section || p.section_id === section) &&
      `${fullName(p)} ${p.role}`.toLowerCase().includes(query.toLowerCase()),
  );
  const index = people.findIndex((p) => p.id === selected);
  const person = people[index];
  const move = (n: number) => {
    setSelected(
      people[(index + n + people.length) % people.length]?.id || null,
    );
    setRevealed(false);
  };
  useEffect(() => {
    const listener = (e: KeyboardEvent) => {
      if (!selected || !people.length) return;
      if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
        const i = people.findIndex((p) => p.id === selected);
        setSelected(
          people[
            (i + (e.key === "ArrowRight" ? 1 : -1) + people.length) %
              people.length
          ].id,
        );
        setRevealed(false);
      }
    };
    window.addEventListener("keydown", listener);
    return () => window.removeEventListener("keydown", listener);
  }, [selected, people]);
  return (
    <>
      <div className="page-heading">
        <span className="eyebrow">ЛИЦА УНИВЕРСИТЕТА</span>
        <h1>Рад знакомству!</h1>
        <p>Рассмотри портрет, запомни имя, узнай роль. Начни с любопытства.</p>
      </div>
      <div className="toolbar">
        <input
          aria-label="Поиск людей"
          placeholder="Поиск по имени или должности"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        <select
          aria-label="Раздел"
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
      </div>
      {!people.length ? (
        <Empty title="Пока никого не нашли">
          Попробуйте другой запрос или раздел.
        </Empty>
      ) : (
        <div className="people-grid">
          {people.map((p) => (
            <button
              className="person-card card"
              key={p.id}
              onClick={() => {
                setSelected(p.id);
                setRevealed(false);
              }}
            >
              <Portrait person={p} />
              <h3>
                {p.first_name} {p.last_name}
              </h3>
              <p>{p.role}</p>
              {p.demo && <span className="pill">Вымышленный персонаж</span>}
            </button>
          ))}
        </div>
      )}
      <Modal
        open={Boolean(person)}
        onOpenChange={(v) => !v && setSelected(null)}
        title="Карточки знакомства"
      >
        <div className="segmented" style={{ marginBottom: 22 }}>
          {[
            ["open", "Всё открыто"],
            ["name", "Вспомнить имя"],
            ["role", "Вспомнить роль"],
            ["flip", "Переворот"],
          ].map(([id, label]) => (
            <button
              key={id}
              className={mode === id ? "selected" : ""}
              onClick={() => {
                setMode(id);
                setRevealed(false);
              }}
            >
              {label}
            </button>
          ))}
        </div>
        {person && (
          <div className="person-detail">
            <Portrait
              person={person}
              anonymous={mode === "name" || mode === "flip"}
            />
            {(mode !== "name" && mode !== "flip") || revealed ? (
              <h3>{fullName(person)}</h3>
            ) : (
              <h3>Кто это?</h3>
            )}
            {(mode !== "role" && mode !== "flip") || revealed ? (
              <p>
                {person.role}
                <br />
                {person.department}
              </p>
            ) : (
              <p>Вспомните должность</p>
            )}
            {mode === "open" || revealed ? (
              <p style={{ fontSize: 12, marginTop: 14 }}>{person.bio}</p>
            ) : (
              <button
                className="button secondary"
                onClick={() => setRevealed(true)}
              >
                Показать ответ
              </button>
            )}
          </div>
        )}
        <div className="flash-controls">
          <button className="button secondary" onClick={() => move(-1)}>
            Назад
          </button>
          <span>
            {index + 1} / {people.length}
          </span>
          <button className="button primary" onClick={() => move(1)}>
            Далее
          </button>
        </div>
      </Modal>
    </>
  );
}
