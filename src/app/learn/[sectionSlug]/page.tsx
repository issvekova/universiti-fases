import { Learn } from "@/components/learning/learn";
export default async function Page({
  params,
}: {
  params: Promise<{ sectionSlug: string }>;
}) {
  return <Learn slug={(await params).sectionSlug} />;
}
