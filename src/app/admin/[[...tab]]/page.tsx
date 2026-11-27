import { Admin } from "@/components/admin/admin";
import { currentAccount } from "@/lib/auth/session";
import { redirect } from "next/navigation";
import { Empty } from "@/components/ui";
export default async function Page({
  params,
}: {
  params: Promise<{ tab?: string[] }>;
}) {
  const account = await currentAccount();
  if (!account) redirect("/login");
  if (!account.admin)
    return (
      <Empty title="Доступ закрыт">
        Управление материалами доступно только владельцу сайта.
      </Empty>
    );
  return <Admin tab={(await params).tab?.[0] || "overview"} />;
}
