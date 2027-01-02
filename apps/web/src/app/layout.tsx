import type { Metadata } from "next";
import { Inter } from "next/font/google";
import { APPEARANCE_INIT_SCRIPT, DEFAULT_APPEARANCE } from "@/lib/appearance-config";
import "./globals.css";

const inter = Inter({ subsets: ["latin", "vietnamese"], variable: "--font-inter" });

export const metadata: Metadata = {
  title: "Epizota — Tạo & Làm Đề Thi Miễn Phí",
  description: "Nền tảng tạo đề thi từ Word/PDF và thi trực tuyến, bất kỳ tài khoản nào cũng tạo được đề.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="vi" className={`${inter.variable} ${DEFAULT_APPEARANCE.mode}`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: APPEARANCE_INIT_SCRIPT }} />
      </head>
      <body className="font-sans bg-azota-canvas text-azota-text min-h-screen">{children}</body>
    </html>
  );
}
