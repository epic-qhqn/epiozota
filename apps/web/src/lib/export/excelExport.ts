import ExcelJS from "exceljs";
import {
  SCORE_BUCKET_LABELS,
  formatDurationShort,
  getGradeBandLabel,
  normalizeScore10,
  type ExamAnalyticsSummary,
} from "../exam/examAnalytics";
import type { QuestionItemAnalysisRow } from "../exam/itemAnalysis";

export interface ExamExcelAttemptRow {
  participant_name: string;
  classroom_name: string;
  score: number | null;
  max_score: number;
  duration_seconds: number | null;
  violation_count: number;
  needs_grading: boolean;
  submitted_at: string;
  teacher_comment?: string;
}

export interface ExamReportExcelInput {
  exam_title: string;
  exam_code: string;
  subject: string;
  analytics: ExamAnalyticsSummary;
  attempts: ExamExcelAttemptRow[];
  question_analysis: QuestionItemAnalysisRow[];
}

const HEADER_FILL: ExcelJS.Fill = {
  type: "pattern",
  pattern: "solid",
  fgColor: { argb: "FF1E3A8A" },
};

const HEADER_FONT: Partial<ExcelJS.Font> = {
  bold: true,
  color: { argb: "FFFFFFFF" },
  size: 11,
};

const THIN_BORDER: Partial<ExcelJS.Borders> = {
  top: { style: "thin", color: { argb: "FFCBD5E1" } },
  left: { style: "thin", color: { argb: "FFCBD5E1" } },
  bottom: { style: "thin", color: { argb: "FFCBD5E1" } },
  right: { style: "thin", color: { argb: "FFCBD5E1" } },
};

function styleHeaderRow(row: ExcelJS.Row) {
  row.height = 24;
  row.eachCell((cell) => {
    cell.fill = HEADER_FILL;
    cell.font = HEADER_FONT;
    cell.alignment = { vertical: "middle", horizontal: "center", wrapText: true };
    cell.border = THIN_BORDER;
  });
}

function autoFitColumns(sheet: ExcelJS.Worksheet, minWidth = 10, maxWidth = 42) {
  sheet.columns.forEach((col) => {
    let best = minWidth;
    col.eachCell?.({ includeEmpty: false }, (cell) => {
      const text = cell.value === null || cell.value === undefined ? "" : String(cell.value);
      best = Math.max(best, Math.min(maxWidth, text.length + 3));
    });
    col.width = best;
  });
}

export async function buildExamReportWorkbookBuffer(
  input: ExamReportExcelInput
): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  wb.creator = "Epiozota";
  wb.created = new Date();

  const { analytics } = input;

  // Sheet 1: TongQuan
  const s1 = wb.addWorksheet("TongQuan");
  s1.addRow(["BÁO CÁO THỐNG KÊ ĐỀ THI - EPIOZOTA"]).font = { bold: true, size: 14, color: { argb: "FF1E3A8A" } };
  s1.addRow(["Tên đề thi", input.exam_title]);
  s1.addRow(["Mã đề", input.exam_code]);
  s1.addRow(["Môn học", input.subject]);
  s1.addRow(["Xuất báo cáo lúc", new Date().toLocaleString("vi-VN")]);
  s1.addRow([]);

  const kpiHeader = s1.addRow(["Chỉ số thống kê", "Giá trị"]);
  styleHeaderRow(kpiHeader);
  const kpiRows: [string, string | number][] = [
    ["Số người đăng ký thi", analytics.total_registered],
    ["Tổng lượt làm đã nộp", analytics.total_attempts],
    ["Số người chưa thi", analytics.unsubmitted_count],
    ["Điểm trung bình (thang gốc)", analytics.avg],
    ["Điểm trung bình (thang 10)", analytics.avg10],
    ["Trung vị (Median, thang 10)", analytics.median10],
    ["Độ lệch chuẩn (SD, thang 10)", analytics.std_dev10],
    ["Tứ phân vị P25 / P75", `${analytics.p25_10} / ${analytics.p75_10}`],
    ["Mốc điểm phổ biến nhất (Mode)", `${analytics.mode_score10} (${analytics.mode_count} bài)`],
    ["Điểm cao nhất / thấp nhất", `${analytics.max} / ${analytics.min}`],
    ["Số thí sinh đạt < 1 điểm", analytics.lt1_count],
    ["Số thí sinh đạt >= 5 điểm", `${analytics.gte5_count} (${analytics.pass_rate_pct}%)`],
    ["Thời gian làm bài trung bình", formatDurationShort(analytics.avg_duration_sec)],
    ["Thời gian nhanh nhất / chậm nhất", `${formatDurationShort(analytics.fastest_sec)} / ${formatDurationShort(analytics.slowest_sec)}`],
    ["Tổng lượt cảnh báo rời màn hình", analytics.total_violations],
  ];
  for (const r of kpiRows) {
    const row = s1.addRow(r);
    row.eachCell((cell) => {
      cell.border = THIN_BORDER;
    });
  }

  s1.addRow([]);
  const bandHeader = s1.addRow(["Xếp loại (Thang 10)", "Khoảng điểm", "Số lượng", "Tỉ lệ (%)"]);
  styleHeaderRow(bandHeader);
  for (const b of analytics.grade_bands) {
    const row = s1.addRow([b.label, b.range_label, b.count, b.pct]);
    row.eachCell((cell) => {
      cell.border = THIN_BORDER;
    });
  }
  autoFitColumns(s1, 14, 48);

  // Sheet 2: BangDiem
  const s2 = wb.addWorksheet("BangDiem");
  s2.views = [{ state: "frozen", ySplit: 1 }];
  const s2Header = s2.addRow([
    "STT",
    "Họ và tên",
    "Lớp",
    "Điểm",
    "Điểm tối đa",
    "Quy đổi 10",
    "Xếp loại",
    "Thời gian làm bài",
    "Thoát màn hình",
    "Trạng thái",
    "Nộp lúc",
    "Nhận xét GV",
  ]);
  styleHeaderRow(s2Header);
  input.attempts.forEach((a, idx) => {
    const s10 = Math.round(normalizeScore10(a.score, a.max_score) * 100) / 100;
    const row = s2.addRow([
      idx + 1,
      a.participant_name,
      a.classroom_name,
      a.score ?? 0,
      a.max_score,
      s10,
      getGradeBandLabel(s10),
      formatDurationShort(a.duration_seconds),
      a.violation_count || 0,
      a.needs_grading ? "Chờ chấm TL" : "Đã chấm",
      a.submitted_at ? new Date(a.submitted_at).toLocaleString("vi-VN") : "-",
      a.teacher_comment || "",
    ]);
    if (idx % 2 === 1) {
      row.eachCell((cell) => {
        cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFF8FAFC" } };
      });
    }
    row.eachCell((cell) => {
      cell.border = THIN_BORDER;
    });
  });
  autoFitColumns(s2, 10, 38);

  // Sheet 3: BangTanSo
  const s3 = wb.addWorksheet("BangTanSo");
  s3.views = [{ state: "frozen", ySplit: 1 }];
  const freqCols = ["Lớp", "Đăng ký", "Dự thi"];
  for (const label of SCORE_BUCKET_LABELS) {
    freqCols.push(`${label} (SL)`, `${label} (%)`);
  }
  freqCols.push("Trên TB >=5 (SL)", "Trên TB >=5 (%)");
  const s3Header = s3.addRow(freqCols);
  styleHeaderRow(s3Header);
  for (const fr of analytics.class_frequency) {
    const vals: (string | number)[] = [fr.classroom_name, fr.registered, fr.attempted];
    for (const b of fr.buckets) {
      vals.push(b.count, b.pct);
    }
    vals.push(fr.pass_count, fr.pass_pct);
    const row = s3.addRow(vals);
    row.eachCell((cell) => {
      cell.border = THIN_BORDER;
      if (fr.is_total) {
        cell.font = { bold: true };
        cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFE2E8F0" } };
      }
    });
  }
  autoFitColumns(s3, 8, 28);

  // Sheet 4: PhanTichCauHoi
  const s4 = wb.addWorksheet("PhanTichCauHoi");
  s4.views = [{ state: "frozen", ySplit: 1 }];
  const s4Header = s4.addRow([
    "STT",
    "Câu",
    "Loại",
    "Mức độ",
    "Nội dung tóm tắt",
    "Dự thi",
    "Đã làm",
    "Chưa làm",
    "Đúng",
    "Sai",
    "Tỉ lệ đúng (%)",
    "Độ khó",
    "D-index",
    "Hay chọn nhầm",
  ]);
  styleHeaderRow(s4Header);
  input.question_analysis.forEach((q, idx) => {
    const diffLabel =
      q.difficulty === "hard"
        ? "Khó"
        : q.difficulty === "medium"
          ? "Trung bình"
          : q.difficulty === "easy"
            ? "Dễ"
            : "Tự luận / Chưa thi";
    const row = s4.addRow([
      idx + 1,
      `Câu ${q.display_number}`,
      q.type,
      q.cognitive_level || "-",
      q.stem_preview,
      q.total_attempts,
      q.answered_count,
      q.unanswered_count,
      q.correct_count,
      q.wrong_count,
      q.correct_rate,
      diffLabel,
      q.discrimination_index === null ? "-" : q.discrimination_index,
      q.top_wrong_choice || "-",
    ]);
    if (idx % 2 === 1) {
      row.eachCell((cell) => {
        cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFF8FAFC" } };
      });
    }
    row.eachCell((cell) => {
      cell.border = THIN_BORDER;
    });
  });
  autoFitColumns(s4, 9, 44);

  const ab = await wb.xlsx.writeBuffer();
  return Buffer.from(ab as ArrayBuffer);
}

export interface ClassGradebookExcelInput {
  classroom_name: string;
  grade: string;
  school_year: string;
  columns: { key: string; title: string; kind: "exam" | "assignment" }[];
  rows: {
    full_name: string;
    student_code: string;
    cells: Record<string, { score10: number | null; status: string }>;
    submitted_count: number;
    total_items: number;
    completion_pct: number;
    avg10: number | null;
  }[];
}

export async function buildClassGradebookWorkbookBuffer(
  input: ClassGradebookExcelInput
): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  wb.creator = "Epiozota";
  wb.created = new Date();

  const s1 = wb.addWorksheet("BangDiemLop");
  s1.views = [{ state: "frozen", xSplit: 2, ySplit: 1 }];
  const header = [
    "STT",
    "Họ và tên",
    "Mã HS",
    ...input.columns.map((c) => `${c.kind === "exam" ? "[Đề]" : "[BT]"} ${c.title}`),
    "Hoàn thành",
    "Tỉ lệ (%)",
    "Điểm TB (hệ 10)",
  ];
  const hRow = s1.addRow(header);
  styleHeaderRow(hRow);

  input.rows.forEach((r, idx) => {
    const vals: (string | number)[] = [
      idx + 1,
      r.full_name,
      r.student_code || "",
      ...input.columns.map((c) => {
        const cell = r.cells[c.key];
        if (!cell || cell.status === "missing") return "Chưa nộp";
        if (cell.status === "needs_grading") return "Chờ chấm";
        return cell.score10 ?? "";
      }),
      `${r.submitted_count}/${r.total_items}`,
      r.completion_pct,
      r.avg10 ?? "",
    ];
    const row = s1.addRow(vals);
    if (idx % 2 === 1) {
      row.eachCell((cell) => {
        cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFF8FAFC" } };
      });
    }
    row.eachCell((cell) => {
      cell.border = THIN_BORDER;
    });
  });
  autoFitColumns(s1, 10, 34);

  const s2 = wb.addWorksheet("TongHopLop");
  s2.addRow(["BẢNG ĐIỂM TỔNG HỢP LỚP HỌC - EPIOZOTA"]).font = {
    bold: true,
    size: 13,
    color: { argb: "FF1E3A8A" },
  };
  s2.addRow(["Lớp", input.classroom_name]);
  s2.addRow(["Khối", input.grade || "-"]);
  s2.addRow(["Năm học", input.school_year || "-"]);
  s2.addRow(["Sĩ số", input.rows.length]);
  s2.addRow(["Số đầu điểm", input.columns.length]);
  s2.addRow(["Ngày xuất", new Date().toLocaleString("vi-VN")]);
  autoFitColumns(s2, 16, 40);

  const ab = await wb.xlsx.writeBuffer();
  return Buffer.from(ab as ArrayBuffer);
}
