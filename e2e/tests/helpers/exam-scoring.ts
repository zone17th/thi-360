import { expect } from "@playwright/test";
import { ADMIN_URL, type AdminApi } from "./editor-qa";

/**
 * Bước "Thiết lập điểm" của bài thi (UNI-3061): câu hỏi không còn mang điểm, điểm nằm ở biểu điểm của bài và công bố bị
 * chặn (`EXAM_SCORING_INCOMPLETE`) khi biểu điểm còn dòng thiếu hoặc chưa đủ quy tắc.
 */

interface ScoringRuleLite {
  mode: "WHOLE_ITEM" | "PER_UNIT" | "COUNT_TABLE" | "MULTI_ANSWER" | "MANUAL" | "QUESTION_POINTS";
  points?: number | null;
  unitPoints?: number | null;
  levels?: number[] | null;
  multiAnswer?: { oneCorrect?: number | null; missing?: number | null; mixed?: number | null } | null;
  wrongPoints?: number | null;
  blankPoints?: number | null;
}

interface ScoringRowLite {
  blockId: string;
  questionType?: string | null;
  childAnswerType?: string | null;
  rule?: ScoringRuleLite | null;
  effectiveRule?: ScoringRuleLite | null;
  groupTotal?: number | null;
  maxPerQuestion?: number | null;
  issues?: Array<{ code: string; blocking: boolean }>;
}

interface ExamScoringLite {
  revision: number;
  examRule?: ScoringRuleLite | null;
  scopeRules?: Array<{ partId: string; sectionId?: string | null; rule: ScoringRuleLite }>;
  rows: ScoringRowLite[];
  blocking: boolean;
}

async function getExamScoring(admin: AdminApi, examId: string): Promise<ExamScoringLite> {
  const res = await admin.api.get(`${ADMIN_URL}/api/v1/admin/exams/${examId}/scoring`, { headers: admin.headers });
  expect(res.status(), `GET scoring ${examId}: ${await res.text()}`).toBe(200);
  return (await res.json()) as ExamScoringLite;
}

/**
 * Bảo đảm biểu điểm của bài nháp đủ để công bố: dòng nào còn lỗi chặn thì đặt quy tắc riêng (Tự luận: MANUAL; dạng khác,
 * kể cả câu nhiều đáp án thiếu mức: WHOLE_ITEM, sai 0, bỏ trống 0), giữ điểm tối đa đang hiện của dòng nếu có, không thì
 * `opts.points` (mặc định 1). Dòng đã có quy tắc riêng và không lỗi được gửi lại nguyên vẹn (PUT thay toàn bộ biểu điểm).
 *
 * Trả `true` khi đã lưu thay đổi: máy chủ chép điểm vào cấu trúc nên kết quả "Kiểm tra cấu hình" trước đó đã cũ, người gọi
 * phải kiểm tra lại trước khi công bố (xem {@link recheckExam}).
 */
export async function ensureExamScoring(admin: AdminApi, examId: string, opts: { points?: number } = {}): Promise<boolean> {
  const sheet = await getExamScoring(admin, examId);
  if (!sheet.blocking) return false;
  const seen = new Set<string>();
  const rows: Array<{ blockId: string; rule: ScoringRuleLite; groupTotal?: number; basis?: string; needsReview?: boolean }> = [];
  let fixed = 0;
  for (const row of sheet.rows) {
    if (seen.has(row.blockId)) continue;
    seen.add(row.blockId);
    const blocking = (row.issues ?? []).filter((issue) => issue.blocking).map((issue) => issue.code);
    if (blocking.length === 0) {
      if (row.rule) rows.push({ blockId: row.blockId, rule: row.rule, ...(row.groupTotal != null ? { groupTotal: row.groupTotal } : {}) });
      continue;
    }
    fixed += 1;
    const effective = row.rule ?? row.effectiveRule ?? null;
    if (effective && blocking.every((code) => code === "SCORING_BASIS_INCOMPLETE")) {
      // Quy tắc đủ giá trị, chỉ nguồn còn "chưa đủ": giữ nguyên quy tắc, ghi nhận là quy ước luyện tập.
      rows.push({ blockId: row.blockId, rule: effective, basis: "PRACTICE", needsReview: false });
      continue;
    }
    const kept = Number(row.maxPerQuestion ?? effective?.points ?? 0);
    const points = kept > 0 ? kept : (opts.points ?? 1);
    const essay = row.questionType === "ESSAY" || (row.questionType === "QUESTION_SET" && row.childAnswerType === "ESSAY");
    const rule: ScoringRuleLite = essay ? { mode: "MANUAL", points } : { mode: "WHOLE_ITEM", points, wrongPoints: 0, blankPoints: 0 };
    rows.push({ blockId: row.blockId, rule, basis: "PRACTICE", needsReview: false });
  }
  if (fixed === 0) return false;
  const res = await admin.api.put(`${ADMIN_URL}/api/v1/admin/exams/${examId}/scoring`, {
    headers: admin.headers,
    data: {
      expectedRevision: sheet.revision,
      ...(sheet.examRule ? { examRule: sheet.examRule } : {}),
      scopeRules: sheet.scopeRules ?? [],
      rows,
    },
  });
  expect(res.status(), `PUT scoring ${examId}: ${await res.text()}`).toBe(200);
  return true;
}

/** Chạy lại "Kiểm tra cấu hình" bằng API (200 ngay, hoặc 202 rồi chờ kết quả mới nhất); trả kết quả thô. */
export async function recheckExam(admin: AdminApi, examId: string, timeout = 180_000): Promise<unknown> {
  const res = await admin.api.post(`${ADMIN_URL}/api/v1/admin/exams/${examId}/check`, {
    headers: admin.headers,
    data: { scope: "EXAM" },
    timeout,
  });
  const text = await res.text();
  if (res.status() === 200) return JSON.parse(text) as unknown;
  expect(res.status(), text).toBe(202);
  let latest: unknown = null;
  await expect
    .poll(
      async () => {
        const polled = await admin.api.get(`${ADMIN_URL}/api/v1/admin/exams/${examId}/check`, { headers: admin.headers });
        if (!polled.ok()) return null;
        const json = (await polled.json()) as { status?: string } | null;
        if (!json?.status || json.status === "RUNNING") return null;
        latest = json;
        return json.status;
      },
      { timeout, message: `Chờ kết quả kiểm tra bài ${examId}` },
    )
    .not.toBeNull();
  return latest;
}
