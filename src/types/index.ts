export type Person = {
  id: string;
  first_name: string;
  last_name: string;
  patronymic: string;
  gender?: "auto" | "male" | "female";
  role: string;
  department: string;
  section_id: string;
  photo_url: string;
  focus_x: number;
  focus_y: number;
  bio: string;
  source: string;
  published: boolean;
  archived: boolean;
  demo: boolean;
  sort_order: number;
};
export type Section = {
  id: string;
  slug: string;
  title: string;
  description: string;
  icon: string;
  color: string;
  sort_order: number;
  published: boolean;
};
export type Lesson = {
  id: string;
  slug: string;
  section_id: string;
  title: string;
  description: string;
  person_ids: string[];
  question_count: number;
  types: QuestionType[];
  sort_order: number;
  published: boolean;
  unlocked: boolean;
};
export type QuestionType =
  "name" | "role" | "photo-name" | "photo-role" | "matching" | "boolean";
export type Option = { id: string; label: string; person?: Person };
export type PublicQuestion = {
  id: string;
  key: string;
  type: QuestionType;
  prompt: string;
  person?: Person;
  options: Option[];
  left?: Option[];
  statement?: string;
};
export type Question = PublicQuestion & {
  answer: string;
  person_ids: string[];
  explanation: string;
};
export type AnswerResult = {
  correct?: boolean;
  answer?: string;
  explanation?: string;
  xp: number;
  next: number;
  finished: boolean;
  retry?: boolean;
};
export type GameSession = {
  id: string;
  mode: "lesson" | "practice" | "mistakes" | "exam";
  lesson_id: string | null;
  questions: PublicQuestion[];
  index: number;
  answers: Record<string, AnswerResult>;
  complete?: boolean;
  result?: GameResult;
};
export type GameResult = {
  total: number;
  correct: number;
  accuracy: number;
  xp: number;
  people: number;
  review: { prompt: string; explanation: string; correct: boolean }[];
};
export type Progress = {
  lessons: string[];
  perfect: string[];
  studied: string[];
  correct: number;
  total: number;
  mistakes: Record<string, number>;
  history: { date: string; title: string; accuracy: number; mode: string }[];
  exam_best: number;
  achievement_dates: Record<string, string>;
};
export type Profile = {
  id: string;
  nickname: string;
  blocked: boolean;
  xp: number;
  progress: Progress;
};
export type Settings = {
  title: string;
  subtitle: string;
  primary: string;
  logo_url: string;
  enabled_types: QuestionType[];
  xp_first: number;
  xp_second: number;
  xp_lesson: number;
  xp_perfect: number;
  xp_exam: number;
  xp_exam_50: number;
  xp_exam_65: number;
  xp_exam_90: number;
  xp_exam_perfect: number;
};
export type Content = {
  people: Person[];
  sections: Section[];
  lessons: Lesson[];
  settings: Settings;
  demo: boolean;
  connected: boolean;
  error?: string;
};
