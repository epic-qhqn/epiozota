import { FileText, Plus } from "lucide-react";
import Link from "next/link";
import { AppShell } from "@/components/layout/AppShell";

export default function AssignmentsPage() {
  return (
    <AppShell backHref="/" backLabel="Quay lại">
      <div className="max-w-5xl mx-auto px-6 py-7 space-y-5">
        <h1 className="text-lg font-bold text-white">Bài tập</h1>
        <div className="rounded-2xl bg-azota-card border border-azota-border p-16 text-center space-y-4 shadow-card">
          <div className="w-16 h-16 rounded-full bg-purple-500/15 border border-dashed border-purple-400/40 text-purple-300 flex items-center justify-center mx-auto">
            <FileText className="w-7 h-7" />
          </div>
          <div className="space-y-1">
            <div className="text-base font-semibold text-white">Chưa có bài tập nào</div>
            <p className="text-xs text-azota-muted">
              Bạn có thể tạo đề/bài tập ngay từ file Word, PDF hoặc soạn trực tiếp bằng DSL.
            </p>
          </div>
          <div className="flex flex-wrap justify-center gap-3 pt-1">
            <Link
              href="/exams/new"
              className="h-10 px-5 rounded-xl bg-azota-purple hover:bg-azota-purpleHover text-sm font-semibold text-white inline-flex items-center gap-1.5 shadow-glowPurple"
            >
              <Plus className="w-4 h-4" /> Tạo bài tập
            </Link>
            <Link
              href="/exams"
              className="h-10 px-5 rounded-xl bg-azota-pill hover:bg-azota-cardHover border border-azota-border text-sm font-medium text-white inline-flex items-center"
            >
              Mở kho đề thi
            </Link>
          </div>
        </div>
      </div>
    </AppShell>
  );
}
