import type { Metadata } from "next";
import "./globals.css";
import { AppProviders } from "@/components/trpc-provider";

export const metadata: Metadata = {
  title: "Alpha Agent",
  description: "个人 AI 工作台",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="zh-CN">
      <body>
        <AppProviders>{children}</AppProviders>
      </body>
    </html>
  );
}
