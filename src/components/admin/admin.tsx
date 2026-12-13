"use client";
import {
  apiError,
  errorMessage,
  PublicError,
  TECHNICAL_ERROR,
} from "@/lib/errors";
import { ErrorText } from "@/components/error-text";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import Papa from "papaparse";
import { Plus, Settings, Users, BookOpen, ShieldCheck } from "lucide-react";
import { useApp } from "@/components/provider";
import { Empty, Modal, Portrait } from "@/components/ui";
import { fullName, questionLabels } from "@/lib/config";
import { personGender } from "@/lib/game/gender";
import { personSchema } from "@/lib/validation";
import type { Person, Section, Lesson } from "@/types";
type Row = Record<string, unknown>;
type AdminData = {
  people: Person[];
  sections: Section[];
  lessons: Lesson[];
  profiles: Row[];
  ledger: Row[];
  audit: Row[];
  completions: number;
};
const tabs = [
  ["overview", "Обзор"],
  ["people", "Люди"],
  ["sections", "Разделы"],
  ["lessons", "Уроки"],
  ["import", "Импорт"],
  ["ranking", "Рейтинг"],
  ["settings", "Настройки"],
];
export function Admin({ tab }: { tab: string }) {
  const { content, admin, ready, setNotice } = useApp();
  const router = useRouter();
  const [data, setData] = useState<AdminData>({
    people: content.people,
    sections: content.sections,
    lessons: content.lessons,
    profiles: [],
    ledger: [],
    audit: [],
    completions: 0,
  });
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("all");
  const [sectionFilter, setSectionFilter] = useState("");
  const [edit, setEdit] = useState<Row | null>(null);
  const [entity, setEntity] = useState("people");
  const [busy, setBusy] = useState(false);
  const [imports, setImports] = useState<Row[]>([]);
  const [importError, setImportError] = useState("");
  const [settings, setSettings] = useState<Row>({ ...content.settings });
  const missingGender =
    tab === "people"
      ? data.people.filter((p) => p.published && !p.archived && !personGender(p))
      : [];
  const load = async () => {
    const r = await fetch("/api/admin");
    const d = await r.json();
    if (!r.ok) throw apiError(d, r.status);
    setData(d);
  };
  useEffect(() => {
    if (!admin) return;
    let alive = true;
    fetch("/api/admin")
      .then(async (r) => {
        const d = await r.json();
        if (!r.ok) throw apiError(d, r.status);
        if (alive) setData(d);
      })
      .catch((e) => {
        if (alive) setError(errorMessage(e));
      });
    return () => {
      alive = false;
    };
  }, [admin]);
  const save = async (kind: string, value: Row | Row[]) => {
    if (!content.connected) {
      setNotice(TECHNICAL_ERROR);
      return;
    }
    setBusy(true);
    setError("");
    try {
      const r = await fetch("/api/admin", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ entity: kind, data: value }),
      });
      const d = await r.json();
      if (!r.ok) throw apiError(d, r.status);
      setEdit(null);
      if (kind === "import") setImports([]);
      await load();
      router.refresh();
      setNotice(
        kind === "import"
          ? `Импортировано ${d.data.imported} записей`
          : "Изменения сохранены",
      );
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };
  const open = (kind: string, row?: Row) => {
    setEntity(kind);
    setError("");
    setEdit(
      row ||
        (kind === "people"
          ? {
              first_name: "",
              last_name: "",
              patronymic: "",
              role: "",
              department: "",
              section_id: sectionFilter || data.sections[0]?.id || "",
              photo_url: "",
              focus_x: 50,
              focus_y: 50,
              bio: "",
              source: "",
              published: false,
              archived: false,
              demo: false,
              sort_order: data.people.length,
            }
          : kind === "sections"
            ? {
                slug: "",
                title: "",
                description: "",
                icon: "landmark",
                color: "#1456cc",
                sort_order: data.sections.length,
                published: false,
              }
            : {
                slug: "",
                title: "",
                description: "",
                section_id: data.sections[0]?.id || "",
                person_ids: [],
                types: ["name", "role"],
                question_count: 10,
                sort_order: data.lessons.length,
                published: false,
                unlocked: false,
              }),
    );
  };
  const upload = async (file: File, set: (url: string) => void) => {
    if (!content.connected) {
      setNotice(TECHNICAL_ERROR);
      return;
    }
    setBusy(true);
    try {
      const form = new FormData();
      form.append("file", file);
      const r = await fetch("/api/admin", { method: "POST", body: form });
      const d = await r.json();
      if (!r.ok) throw apiError(d, r.status);
      set(d.url);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };
  const readImport = async (file: File) => {
    setImports([]);
    setImportError("");
    try {
      if (file.size > 2 * 1024 * 1024)
        throw new PublicError("Файл должен быть меньше 2 МБ");
      const text = await file.text();
      let rows: unknown;
      if (file.name.endsWith(".json")) rows = JSON.parse(text);
      else {
        const parsed = Papa.parse<Row>(text, {
          header: true,
          skipEmptyLines: true,
        });
        if (parsed.errors.length)
          throw new PublicError(
            "Не удалось прочитать CSV. Проверьте формат файла по шаблону импорта.",
          );
        rows = parsed.data;
      }
      if (!Array.isArray(rows) || !rows.length || rows.length > 500)
        throw new PublicError("Нужно от 1 до 500 записей");
      const parsed = rows.map((r, i) => {
        const row = { ...r };
        for (const key of ["published", "archived", "demo"])
          if (typeof row[key] === "string") row[key] = row[key] === "true";
        for (const key of ["focus_x", "focus_y", "sort_order"])
          if (typeof row[key] === "string") row[key] = Number(row[key]);
        const result = personSchema.omit({ id: true }).safeParse(row);
        if (!result.success)
          throw new PublicError(
            `Строка ${i + 1}: проверьте обязательные поля и формат данных по шаблону импорта.`,
          );
        return result.data;
      });
      const keys = new Set(
        data.people.map((p) => `${fullName(p)}|${p.role}`.toLowerCase()),
      );
      for (const p of parsed) {
        const key = `${fullName(p)}|${p.role}`.toLowerCase();
        if (keys.has(key)) throw new PublicError(`Дубликат: ${fullName(p)}`);
        keys.add(key);
      }
      setImports(parsed);
    } catch (e) {
      setImportError(errorMessage(e));
    }
  };
  if (!ready || !admin)
    return (
      <Empty title="Доступ для администратора">
        <p>Управление материалами доступно только аккаунту владельца.</p>
        <Link className="button primary" href="/login">
          Войти
        </Link>
      </Empty>
    );
  const field = (key: string, title: string, kind = "text") => (
    <label key={key}>
      {title}
      {kind === "textarea" ? (
        <textarea
          value={String(edit?.[key] ?? "")}
          onChange={(e) => setEdit({ ...edit, [key]: e.target.value })}
        />
      ) : (
        <input
          type={kind}
          required={[
            "first_name",
            "last_name",
            "role",
            "title",
            "slug",
          ].includes(key)}
          value={String(edit?.[key] ?? "")}
          onChange={(e) =>
            setEdit({
              ...edit,
              [key]:
                kind === "number" || kind === "range"
                  ? Number(e.target.value)
                  : e.target.value,
            })
          }
          {...(kind === "range" ? { min: 0, max: 100 } : {})}
        />
      )}
    </label>
  );
  const check = (key: string, title: string) => (
    <label key={key} className="checkbox-label">
      <input
        type="checkbox"
        checked={Boolean(edit?.[key])}
        onChange={(e) => setEdit({ ...edit, [key]: e.target.checked })}
      />
      {title}
    </label>
  );
  const sectionSelect = (
    <label>
      Раздел
      <select
        value={String(edit?.section_id || "")}
        onChange={(e) =>
          setEdit({
            ...edit,
            section_id: e.target.value,
            ...(entity === "lessons" ? { person_ids: [] } : {}),
          })
        }
      >
        {data.sections.map((s) => (
          <option key={s.id} value={s.id}>
            {s.title}
          </option>
        ))}
      </select>
    </label>
  );
  return (
    <>
      <div className="page-heading">
        <span className="eyebrow">МАСТЕРСКАЯ УНИВЕРСИТЕТА</span>
        <h1>Управление материалами</h1>
        <p>Люди, разделы и знания, которые их связывают.</p>
      </div>
      {!content.connected && (
        <div className="notice">
          Нет подключения к базе. Сохранение временно недоступно.
        </div>
      )}
      <nav className="admin-tabs">
        {tabs.map(([id, title]) => (
          <Link
            key={id}
            href={`/admin/${id === "overview" ? "" : id}`}
            className={tab === id ? "active" : ""}
          >
            {title}
          </Link>
        ))}
      </nav>
      {error && (
        <div role="alert" className="notice error">
          <ErrorText message={error} />
        </div>
      )}
      {tab === "overview" && (
        <>
          <div className="stats-grid">
            {[
              [Users, data.people.length, "персон"],
              [Settings, data.sections.length, "разделов"],
              [
                BookOpen,
                data.lessons.filter((l) => l.published).length,
                "уроков",
              ],
              [ShieldCheck, data.profiles.length, "участников (до 300)"],
            ].map(([Icon, value, label]) => {
              const I = Icon as typeof Users;
              return (
                <div className="card stat" key={String(label)}>
                  <span className="icon-tile blue">
                    <I />
                  </span>
                  <div>
                    <strong className="stat-value">{String(value)}</strong>
                    <p>{String(label)}</p>
                  </div>
                </div>
              );
            })}
          </div>
          <div className="card panel">
            <h2>Начните с людей</h2>
            <p style={{ margin: "15px 0" }}>
              Создайте раздел, добавьте проверенные имена и фотографии, затем
              соберите урок. В базе нет демонстрационных записей: они
              используются только в локальном режиме.
            </p>
            <div className="button-row">
              <Link className="button primary" href="/admin/people">
                Управление людьми
              </Link>
              <Link className="button secondary" href="/admin/import">
                Импорт списка
              </Link>
            </div>
            <h3 style={{ marginTop: 25 }}>
              Завершено занятий: {data.completions}
            </h3>
            <h3 style={{ marginTop: 25 }}>Последние изменения</h3>
            {data.audit.length ? (
              data.audit.map((a) => (
                <p key={String(a.id)}>
                  {new Date(String(a.created_at)).toLocaleString("ru-RU")} ·{" "}
                  {String(a.entity)} · {String(a.action)}
                </p>
              ))
            ) : (
              <p>Изменений пока нет.</p>
            )}
          </div>
        </>
      )}
      {["people", "sections", "lessons"].includes(tab) && (
        <>
          {tab === "people" && (
            <div className="card panel" style={{ marginBottom: 20 }}>
              <h2>Люди университета</h2>
              {missingGender.length > 0 && (
                <p className="notice">
                  <strong>Укажите пол вручную</strong>
                  <br />
                  {missingGender.map(fullName).join(", ")}
                  <br />
                  Пока пол не указан, в уроках будет вопрос о фамилии без
                  сравнения с другими людьми.
                </p>
              )}
              <p>
                Всего карточек: {data.people.length}. В каждом разделе может
                быть любое количество людей.
              </p>
              <button
                className="button primary"
                onClick={() => open("people")}
                disabled={!data.sections.length}
              >
                <Plus size={18} /> Добавить человека
              </button>
              {!data.sections.length && (
                <p>Сначала создайте раздел во вкладке «Разделы».</p>
              )}
            </div>
          )}
          <div className="toolbar">
            <input
              placeholder="Поиск"
              aria-label="Поиск в таблице"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
            <select
              aria-label="Статус"
              value={status}
              onChange={(e) => setStatus(e.target.value)}
            >
              <option value="all">Все статусы</option>
              <option value="published">Опубликованные</option>
              <option value="draft">Черновики</option>
              {tab === "people" && <option value="archived">Архив</option>}
            </select>
            {tab === "people" && (
              <select
                aria-label="Фильтр по разделу"
                value={sectionFilter}
                onChange={(e) => setSectionFilter(e.target.value)}
              >
                <option value="">Все разделы ({data.people.length})</option>
                {data.sections.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.title} (
                    {data.people.filter((p) => p.section_id === s.id).length})
                  </option>
                ))}
              </select>
            )}
            {tab !== "people" && (
              <button className="button primary" onClick={() => open(tab)}>
                <Plus size={18} />
                Добавить
              </button>
            )}
          </div>
          <div className="card table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Название / имя</th>
                  <th>{tab === "people" ? "Должность" : "Описание"}</th>
                  <th>Статус</th>
                  <th>Действия</th>
                </tr>
              </thead>
              <tbody>
                {(
                  data[
                    tab as "people" | "sections" | "lessons"
                  ] as unknown as Row[]
                )
                  .filter(
                    (r) =>
                      (tab !== "people" ||
                        !sectionFilter ||
                        r.section_id === sectionFilter) &&
                      JSON.stringify(r)
                        .toLowerCase()
                        .includes(query.toLowerCase()) &&
                      (status === "all" ||
                        (status === "archived" && r.archived) ||
                        (status === "published" &&
                          r.published &&
                          !r.archived) ||
                        (status === "draft" && !r.published && !r.archived)),
                  )
                  .map((r) => (
                    <tr key={String(r.id)}>
                      <td>
                        {tab === "people"
                          ? `${r.last_name} ${r.first_name}`
                          : String(r.title)}
                      </td>
                      <td>{String(r.role || r.description || "")}</td>
                      <td>
                        <span className="pill">
                          {r.archived
                            ? "Архив"
                            : r.published
                              ? "Опубликовано"
                              : "Черновик"}
                        </span>
                      </td>
                      <td>
                        <button
                          className="button secondary"
                          onClick={() => open(tab, r)}
                        >
                          Изменить
                        </button>
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
        </>
      )}
      {tab === "import" && (
        <div className="card panel stack">
          <h2>Импорт людей из CSV или JSON</h2>
          <p>
            Записи добавляются без перезаписи. Укажите UUID существующего
            раздела в section_id. Все поля проверяются перед сохранением.
          </p>
          <div className="button-row">
            <a
              download
              href="/templates/people.csv"
              className="button secondary"
            >
              Шаблон CSV
            </a>
            <a
              download
              href="/templates/people.json"
              className="button secondary"
            >
              Шаблон JSON
            </a>
          </div>
          <label>
            Файл с данными
            <input
              type="file"
              accept=".csv,.json"
              onChange={(e) => {
                if (e.target.files?.[0]) void readImport(e.target.files[0]);
              }}
            />
          </label>
          {importError && (
            <div className="notice error">
              <ErrorText message={importError} />
            </div>
          )}
          {imports.length > 0 && (
            <>
              <h3>Готово к добавлению: {imports.length}</h3>
              <div className="table-wrap">
                <table>
                  <tbody>
                    {imports.slice(0, 15).map((r, i) => (
                      <tr key={i}>
                        <td>
                          {String(r.last_name)} {String(r.first_name)}
                        </td>
                        <td>{String(r.role)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <button
                disabled={busy || !content.connected}
                className="button primary"
                onClick={() => save("import", imports)}
              >
                Подтвердить импорт {imports.length} записей
              </button>
            </>
          )}
        </div>
      )}
      {tab === "ranking" && (
        <div className="stack">
          <div className="card panel">
            <h2>Участники</h2>
            <p>
              Последние 100 профилей. Ограниченный профиль скрывается из
              рейтинга и не может отправлять результаты.
            </p>
            <div className="table-wrap">
              <table>
                <tbody>
                  {data.profiles.map((p) => (
                    <tr key={String(p.id)}>
                      <td>{String(p.nickname)}</td>
                      <td>{String(p.xp)} XP</td>
                      <td>
                        <button
                          disabled={busy}
                          className="button secondary"
                          onClick={() =>
                            save("profiles", { id: p.id, blocked: !p.blocked })
                          }
                        >
                          {p.blocked ? "Восстановить" : "Ограничить"}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
          <div className="card panel">
            <h2>Последние 100 начислений</h2>
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Событие</th>
                    <th>XP</th>
                    <th>Дата</th>
                  </tr>
                </thead>
                <tbody>
                  {data.ledger.map((l) => (
                    <tr key={String(l.id)}>
                      <td>{String(l.event_key)}</td>
                      <td>{String(l.amount)}</td>
                      <td>
                        {new Date(String(l.created_at)).toLocaleString("ru-RU")}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
      {tab === "settings" && (
        <form
          className="card panel stack"
          onSubmit={(e) => {
            e.preventDefault();
            void save("settings", settings);
          }}
        >
          <div className="form-grid">
            {[
              ["title", "Название"],
              ["subtitle", "Подзаголовок"],
              ["primary", "Основной цвет"],
              ["logo_url", "URL утверждённого логотипа"],
              ["xp_first", "XP за первый ответ"],
              ["xp_second", "XP за второй ответ"],
              ["xp_lesson", "XP за урок"],
              ["xp_perfect", "XP за идеальный урок"],
              ["xp_exam", "XP за экзамен от 80%"],
              ["xp_exam_50", "XP за экзамен от 50%"],
              ["xp_exam_65", "XP за экзамен от 65%"],
              ["xp_exam_90", "XP за экзамен от 90%"],
              ["xp_exam_perfect", "XP за экзамен на 100%"],
            ].map(([key, title]) => (
              <label key={key}>
                {title}
                <input
                  type={
                    key === "primary"
                      ? "color"
                      : key.startsWith("xp_")
                        ? "number"
                        : "text"
                  }
                  value={String(settings[key] ?? "")}
                  onChange={(e) =>
                    setSettings({
                      ...settings,
                      [key]: key.startsWith("xp_")
                        ? Number(e.target.value)
                        : e.target.value,
                    })
                  }
                />
              </label>
            ))}
          </div>
          <label>
            Загрузить логотип (PNG / WebP)
            <input
              type="file"
              accept="image/png,image/webp"
              onChange={(e) => {
                if (e.target.files?.[0])
                  void upload(e.target.files[0], (url) =>
                    setSettings({ ...settings, logo_url: url }),
                  );
              }}
            />
          </label>
          <h3>Доступные задания</h3>
          <div className="checks">
            {Object.entries(questionLabels).map(([id, title]) => (
              <label className="checkbox-label" key={id}>
                <input
                  type="checkbox"
                  checked={(settings.enabled_types as string[]).includes(id)}
                  onChange={(e) =>
                    setSettings({
                      ...settings,
                      enabled_types: e.target.checked
                        ? [...(settings.enabled_types as string[]), id]
                        : (settings.enabled_types as string[]).filter(
                            (t) => t !== id,
                          ),
                    })
                  }
                />
                {title}
              </label>
            ))}
          </div>
          <button
            disabled={busy || !content.connected}
            className="button primary"
          >
            Сохранить настройки
          </button>
        </form>
      )}
      <Modal
        open={Boolean(edit)}
        onOpenChange={(v) => !v && setEdit(null)}
        title={`${edit?.id ? "Редактирование" : "Создание"}: ${entity === "people" ? "персона" : entity === "sections" ? "раздел" : "урок"}`}
      >
        {edit && (
          <form
            className="stack"
            onSubmit={(e) => {
              e.preventDefault();
              void save(entity, edit);
            }}
          >
            {error && (
              <div className="notice error">
                <ErrorText message={error} />
              </div>
            )}
            {entity === "people" && !edit.id && (
              <p className="notice">
                Заполните имя и должность, выберите раздел и загрузите
                фотографию. Включите «Опубликовано», чтобы карточка появилась в
                обучении, тренировке и экзамене. Для включения в конкретный урок
                выберите человека во вкладке «Уроки».
              </p>
            )}
            <div className="form-grid">
              {entity === "people" ? (
                <>
                  {field("last_name", "Фамилия")}
                  {field("first_name", "Имя")}
                  {field("patronymic", "Отчество")}
                  <label>
                    Пол
                    <select
                      value={String(edit.gender || "auto")}
                      onChange={(e) =>
                        setEdit({ ...edit, gender: e.target.value })
                      }
                    >
                      <option value="auto">
                        Определять по имени и отчеству
                      </option>
                      <option value="male">Мужской</option>
                      <option value="female">Женский</option>
                    </select>
                    <small>
                      Если имя неоднозначное, выберите пол вручную для подбора
                      вариантов ответа.
                    </small>
                  </label>
                  {field("role", "Полная должность")}
                  {field("department", "Подразделение")}
                  {sectionSelect}
                  {field("source", "Источник сведений")}
                  {field("photo_url", "URL фотографии (HTTPS)")}
                  <label className="wide">
                    Фотография до 5 МБ
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      onChange={(e) => {
                        if (e.target.files?.[0])
                          void upload(e.target.files[0], (url) =>
                            setEdit({ ...edit, photo_url: url }),
                          );
                      }}
                    />
                  </label>
                  {edit.photo_url ? (
                    <div
                      className="wide"
                      style={{ width: 170, margin: "auto" }}
                    >
                      <Portrait person={edit as unknown as Person} />
                    </div>
                  ) : null}
                  {field("focus_x", "Фокус по горизонтали", "range")}
                  {field("focus_y", "Фокус по вертикали", "range")}
                  {field("bio", "Дополнительная информация", "textarea")}
                  {check("archived", "В архиве")}
                  {check("demo", "Вымышленный персонаж")}
                </>
              ) : (
                <>
                  {field("title", "Название")}
                  {field("slug", "Адрес (латиницей)")}
                  {field("description", "Описание", "textarea")}
                  {entity === "sections" ? (
                    <>
                      {field("color", "Цвет", "color")}
                      <label>
                        Иконка
                        <select
                          value={String(edit.icon)}
                          onChange={(e) =>
                            setEdit({ ...edit, icon: e.target.value })
                          }
                        >
                          <option value="landmark">Здание</option>
                          <option value="graduation">Обучение</option>
                          <option value="users">Люди</option>
                        </select>
                      </label>
                    </>
                  ) : (
                    <>
                      {sectionSelect}
                      {field("question_count", "Количество вопросов", "number")}
                      {check("unlocked", "Доступен без предыдущего урока")}
                      <div className="wide">
                        <h3>Люди в уроке</h3>
                        <div className="checks">
                          {data.people
                            .filter((p) => p.section_id === edit.section_id)
                            .map((p) => (
                              <label key={p.id} className="checkbox-label">
                                <input
                                  type="checkbox"
                                  checked={(
                                    edit.person_ids as string[]
                                  ).includes(p.id)}
                                  onChange={(e) =>
                                    setEdit({
                                      ...edit,
                                      person_ids: e.target.checked
                                        ? [
                                            ...(edit.person_ids as string[]),
                                            p.id,
                                          ]
                                        : (edit.person_ids as string[]).filter(
                                            (id) => id !== p.id,
                                          ),
                                    })
                                  }
                                />
                                {fullName(p)}
                              </label>
                            ))}
                        </div>
                      </div>
                      <div className="wide checks">
                        {Object.entries(questionLabels).map(([id, title]) => (
                          <label key={id} className="checkbox-label">
                            <input
                              type="checkbox"
                              checked={(edit.types as string[]).includes(id)}
                              onChange={(e) =>
                                setEdit({
                                  ...edit,
                                  types: e.target.checked
                                    ? [...(edit.types as string[]), id]
                                    : (edit.types as string[]).filter(
                                        (t) => t !== id,
                                      ),
                                })
                              }
                            />
                            {title}
                          </label>
                        ))}
                      </div>
                    </>
                  )}
                </>
              )}
              {field("sort_order", "Порядок", "number")}
              {check("published", "Опубликовано")}
            </div>
            <button
              disabled={busy || !content.connected}
              className="button primary"
            >
              {busy ? "Сохраняем…" : "Сохранить"}
            </button>
          </form>
        )}
      </Modal>
    </>
  );
}
