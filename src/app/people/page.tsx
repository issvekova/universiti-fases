import { Suspense } from "react";
import { People } from "@/components/learning/people";
export default function Page() {
  return (
    <Suspense fallback={<p>Загружаем карточки…</p>}>
      <People />
    </Suspense>
  );
}
