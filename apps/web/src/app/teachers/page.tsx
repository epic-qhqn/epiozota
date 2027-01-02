import { Users } from "lucide-react";
import Link from "next/link";
import { AppShell } from "@/components/layout/AppShell";

export default function TeachersPage() {
  return (
    <AppShell backHref="/" backLabel="Quay lại">
      <div className="max-w-5xl mx-auto px-6 py-7 space-y-5">
        <h1 className="text-lg font-bold text-white">Nhóm &amp; Thành viên</h1>
        <div className="rounded-2xl bg-azota-card border border-azota-border p-16 text-center space-y-4 shadow-card">
          <div className="w-16 h-16 rounded-full bg-purple-500/15 border border-dashed border-purple-400/40 text-purple-300 flex items-center justify-center mx-auto">
            <Users className="w-7 h-7" />
          </div>
          <div className="space-y-1">
            <div className="text-base font-semibold text-white">Chưa có nhóm nào</div>
            <p className="text-xs text-azota-muted">
              Trên Epiozota mọi tài khoản đều tự tạo đề được ngay, không cần phân quyền giáo viên.
            </p>
          </div>
          <Link
            href="/exams"
            className="h-10 px-5 rounded-xl bg-azota-purple hover:bg-azota-purpleHover text-sm font-semibold text-white inline-flex items-center"
          >
            Về kho đề thi
          </Link>
        </div>
      </div>
    </AppShell>
  );
}
