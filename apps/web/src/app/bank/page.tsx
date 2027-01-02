import { Landmark, Plus } from "lucide-react";
import Link from "next/link";
import { AppShell } from "@/components/layout/AppShell";

export default function BankPage() {
  return (
    <AppShell backHref="/" backLabel="Quay lại">
      <div className="max-w-5xl mx-auto px-6 py-7 space-y-5">
        <div>
          <h1 className="text-lg font-bold text-white">Ngân hàng câu hỏi</h1>
          <p className="text-xs text-azota-muted">0 ngân hàng - Sắp ra mắt</p>
        </div>
        <div className="rounded-2xl bg-azota-card border border-azota-border p-16 text-center space-y-4 shadow-card">
          <div className="w-16 h-16 rounded-full bg-purple-500/15 border border-dashed border-purple-400/40 text-purple-300 flex items-center justify-center mx-auto">
            <Landmark className="w-7 h-7" />
          </div>
          <div className="space-y-1">
            <div className="text-base font-semibold text-white">Bạn chưa có ngân hàng câu hỏi nào</div>
            <p className="text-xs text-azota-muted">
              Tính năng gom câu hỏi từ nhiều đề để trộn ngẫu nhiên theo ma trận đang được lên kế hoạch.
            </p>
          </div>
          <Link
            href="/exams/new"
            className="h-10 px-5 rounded-xl bg-azota-purple hover:bg-azota-purpleHover text-sm font-semibold text-white inline-flex items-center gap-1.5 shadow-glowPurple"
          >
            <Plus className="w-4 h-4" /> Tạo đề mới từ file
          </Link>
        </div>
      </div>
    </AppShell>
  );
}
