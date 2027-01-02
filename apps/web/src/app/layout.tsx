import type { Metadata } from "next";
import { Inter } from "next/font/google";
import "./globals.css";

const inter = Inter({ subsets: ["latin", "vietnamese"], variable: "--font-inter" });

export const metadata: Metadata = {
  title: "Epiozota - Tạo & Làm Đề Thi Miễn Phí",
  description: "Nền tảng tạo đề thi từ Word/PDF và thi trực tuyến dark mode, bất kỳ tài khoản nào cũng tạo được đề.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="vi" className={`${inter.variable} dark`}>
      <body className="font-sans bg-azota-canvas text-azota-text min-h-screen">{children}</body>
    </html>
  );
}
