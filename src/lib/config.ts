import type { Progress, QuestionType, Settings } from "@/types";
export const questionLabels: Record<QuestionType, string> = {
  name: "Узнай по портрету",
  role: "Назови должность",
  "photo-name": "Найди по имени",
  "photo-role": "Найди по должности",
  matching: "Сопоставь пары",
  boolean: "Верно или неверно",
};
export const defaultSettings: Settings = {
  title: "Университет в лицах",
  subtitle: "Узнавай людей, которые создают Бауманку.",
  primary: "#1456cc",
  logo_url: "",
  enabled_types: Object.keys(questionLabels) as QuestionType[],
  xp_first: 10,
  xp_second: 5,
  xp_lesson: 20,
  xp_perfect: 30,
  xp_exam: 100,
  xp_exam_50: 20,
  xp_exam_65: 50,
  xp_exam_90: 120,
  xp_exam_perfect: 150,
};
export const emptyProgress = (): Progress => ({
  lessons: [],
  perfect: [],
  studied: [],
  correct: 0,
  total: 0,
  mistakes: {},
  history: [],
  exam_best: 0,
  achievement_dates: {},
});
export const fullName = (p: {
  last_name: string;
  first_name: string;
  patronymic?: string;
}) => [p.last_name, p.first_name, p.patronymic].filter(Boolean).join(" ");
export const roleLabel = (p: { role: string; department: string }) =>
  [p.role, p.department].filter(Boolean).join(" · ");
export const achievements = [
  {
    id: "first",
    title: "Первый шаг",
    description: "Завершите первый урок",
    goal: 1,
    value: (p: Progress) => p.lessons.length,
  },
  {
    id: "expert",
    title: "Знаток",
    description: "Пройдите 5 уроков",
    goal: 5,
    value: (p: Progress) => p.lessons.length,
  },
  {
    id: "perfect",
    title: "Без ошибок",
    description: "Пройдите урок идеально",
    goal: 1,
    value: (p: Progress) => p.perfect.length,
  },
  {
    id: "explorer",
    title: "Исследователь",
    description: "Познакомьтесь с 10 людьми",
    goal: 10,
    value: (p: Progress) => p.studied.length,
  },
  {
    id: "exam",
    title: "Отличник",
    description: "Наберите 90% на экзамене",
    goal: 90,
    value: (p: Progress) => p.exam_best,
  },
  {
    id: "encyclopedia",
    title: "Энциклопедия",
    description: "Пройдите все опубликованные уроки",
    goal: 0,
    value: (p: Progress) => p.lessons.length,
  },
  {
    id: "circle25",
    title: "Широкий круг",
    description: "Познакомьтесь с 25 людьми",
    goal: 25,
    value: (p: Progress) => p.studied.length,
  },
  {
    id: "circle50",
    title: "Свои повсюду",
    description: "Познакомьтесь с 50 людьми",
    goal: 50,
    value: (p: Progress) => p.studied.length,
  },
  {
    id: "correct100",
    title: "Сотня открытий",
    description: "Ответьте правильно с первой попытки на 100 вопросов",
    goal: 100,
    value: (p: Progress) => p.correct,
  },
  {
    id: "exam100",
    title: "Блестящий результат",
    description: "Завершите экзамен без единой ошибки",
    goal: 100,
    value: (p: Progress) => p.exam_best,
  },
];
