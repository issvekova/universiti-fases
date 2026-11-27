import { LessonGame } from "@/components/game/lesson";
export default async function Page({
  params,
}: {
  params: Promise<{ sectionSlug: string; lessonSlug: string }>;
}) {
  return <LessonGame {...await params} />;
}
