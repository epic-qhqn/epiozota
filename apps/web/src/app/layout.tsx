import type { Metadata } from "next";
import { Inter } from "next/font/google";
import { AppProviders } from "@/components/providers/AppProviders";
import { UI_PREFS_BOOT_SCRIPT } from "@/lib/ui/preferences";
import "./globals.css";

const inter = Inter({ subsets: ["latin", "vietnamese"], variable: "--font-inter" });

export const metadata: Metadata = {
  title: "Epiozota - Tạo & Làm Đề Thi Miễn Phí",
  description:
    "Nền tảng tạo đề thi từ Word/PDF/Excel, giao bài tập, quản lý lớp học và thi trực tuyến theo chuẩn Azota.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="vi" className={inter.variable} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: UI_PREFS_BOOT_SCRIPT }} />
      </head>
      <body className="font-sans bg-azota-canvas text-azota-text min-h-screen">
        <AppProviders>{children}</AppProviders>
      </body>
    </html>
  );
}
