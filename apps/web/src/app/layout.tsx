import type { Metadata } from "next";
import { Inter } from "next/font/google";
import { AppProviders } from "@/components/providers/AppProviders";
import "./globals.css";

const inter = Inter({ subsets: ["latin", "vietnamese"], variable: "--font-inter" });

export const metadata: Metadata = {
  title: "Epiozota - Tạo & Làm Đề Thi Miễn Phí",
  description:
    "Nền tảng tạo đề thi từ Word/PDF/Excel, giao bài tập, quản lý lớp học và thi trực tuyến theo chuẩn Azota.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="vi" className={`${inter.variable} dark`}>
      <body className="font-sans bg-azota-canvas text-azota-text min-h-screen">
        <AppProviders>{children}</AppProviders>
      </body>
    </html>
  );
}
