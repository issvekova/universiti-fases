import type { Metadata } from "next";
import "./globals.css";
import { getContent } from "@/lib/data/content";
import { Provider } from "@/components/provider";
import { Shell } from "@/components/layout/shell";
export const metadata: Metadata = {
  title: {
    default: "Университет в лицах — узнавай своих",
    template: "%s · Университет в лицах",
  },
  description:
    "Интерактивный тренажёр: узнавай лица, запоминай имена и знакомься с университетом.",
};
export const dynamic = "force-dynamic";
export default async function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const content = await getContent();
  return (
    <html lang="ru">
      <body>
        <Provider content={content}>
          <Shell>{children}</Shell>
        </Provider>
      </body>
    </html>
  );
}
