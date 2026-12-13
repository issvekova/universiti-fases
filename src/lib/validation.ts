import { z } from "zod";
export const cleanText = z
  .string()
  .trim()
  .refine((s) => !/[<>]/.test(s), "Разметка не допускается");
export const nicknameSchema = cleanText.pipe(
  z.string().min(2, "Не менее 2 символов").max(30, "Не более 30 символов"),
);
const safeImage = z
  .string()
  .max(2000)
  .refine(
    (s) =>
      !s ||
      s.startsWith("/avatars/") ||
      /^\/api\/uploads\/[a-f0-9-]{36}$/.test(s) ||
      /^https:\/\//.test(s),
    "Нужен HTTPS URL изображения",
  );
export const personSchema = z.object({
  id: z.uuid().optional(),
  first_name: cleanText.pipe(z.string().min(1).max(80)),
  last_name: cleanText.pipe(z.string().min(1).max(80)),
  patronymic: cleanText.pipe(z.string().max(80)).default(""),
  gender: z.enum(["auto", "male", "female"]).default("auto"),
  role: cleanText.pipe(z.string().min(1).max(250)),
  department: cleanText.pipe(z.string().max(250)).default(""),
  section_id: z.uuid(),
  photo_url: safeImage.default(""),
  focus_x: z.number().min(0).max(100).default(50),
  focus_y: z.number().min(0).max(100).default(50),
  bio: cleanText.pipe(z.string().max(2000)).default(""),
  source: cleanText.pipe(z.string().max(1000)).default(""),
  published: z.boolean().default(false),
  archived: z.boolean().default(false),
  demo: z.boolean().default(false),
  sort_order: z.number().int().min(0).default(0),
});
export const typesSchema = z
  .array(
    z.enum(["name", "role", "photo-name", "photo-role", "matching", "boolean"]),
  )
  .min(1);
export const sectionSchema = z.object({
  id: z.uuid().optional(),
  slug: z
    .string()
    .regex(/^[a-z0-9-]+$/)
    .max(80),
  title: cleanText.pipe(z.string().min(2).max(120)),
  description: cleanText.pipe(z.string().max(500)),
  icon: z.enum(["landmark", "graduation", "users"]).default("landmark"),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/),
  sort_order: z.number().int().min(0),
  published: z.boolean(),
});
export const lessonSchema = z.object({
  id: z.uuid().optional(),
  slug: z
    .string()
    .regex(/^[a-z0-9-]+$/)
    .max(80),
  section_id: z.uuid(),
  title: cleanText.pipe(z.string().min(2).max(120)),
  description: cleanText.pipe(z.string().max(500)),
  person_ids: z.array(z.uuid()).min(2),
  question_count: z.number().int().min(1).max(100),
  types: typesSchema,
  sort_order: z.number().int().min(0),
  published: z.boolean(),
  unlocked: z.boolean(),
});
export const settingsSchema = z.object({
  title: cleanText.pipe(z.string().min(2).max(120)),
  subtitle: cleanText.pipe(z.string().max(250)),
  primary: z.string().regex(/^#[0-9a-fA-F]{6}$/),
  logo_url: safeImage,
  enabled_types: typesSchema,
  xp_first: z.number().int().min(0).max(100),
  xp_second: z.number().int().min(0).max(100),
  xp_lesson: z.number().int().min(0).max(200),
  xp_perfect: z.number().int().min(0).max(200),
  xp_exam: z.number().int().min(0).max(500),
  xp_exam_50: z.number().int().min(0).max(500),
  xp_exam_65: z.number().int().min(0).max(500),
  xp_exam_90: z.number().int().min(0).max(500),
  xp_exam_perfect: z.number().int().min(0).max(500),
});
export const startSchema = z.object({
  mode: z.enum(["lesson", "practice", "mistakes", "exam"]),
  lesson_id: z.uuid().nullable().optional(),
  section_id: z.uuid().optional(),
  types: typesSchema,
  count: z.number().int().min(1).max(500),
});
export const answerSchema = z.object({
  session_id: z.uuid(),
  index: z.number().int().min(0).max(500),
  answer: z.string().max(1500),
  request_id: z.uuid(),
  skip: z.boolean().default(false),
});
