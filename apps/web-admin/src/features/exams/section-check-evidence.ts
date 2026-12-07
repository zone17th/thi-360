import { collectCheckIssues, findBlockContext } from "./check";
import type { ExamCheckResult } from "./review-types";
import type { ExamPart, ExamSectionState } from "./types";

export interface SectionEvidence { errors: number; unconfirmed: boolean }

/** Chỉ đếm các lỗi mà máy chủ định vị được đến môn này; một khóa có thể lặp lại ở nhiều đường thi. */
export function sectionCheckEvidence(check: ExamCheckResult | null | undefined, parts: readonly ExamPart[]) {
  const bySection = new Map<string, SectionEvidence>();
  if (!check) return bySection;
  for (const issue of collectCheckIssues(check)) {
    const sectionId = issue.sectionId ?? findBlockContext({ parts }, issue.blockId)?.section?.id;
    if (!sectionId || issue.severity === "WARNING") continue;
    const evidence = bySection.get(sectionId) ?? { errors: 0, unconfirmed: false };
    if (issue.severity === "ERROR") evidence.errors++;
    else if (issue.severity === "UNCONFIRMED") evidence.unconfirmed = true;
    bySection.set(sectionId, evidence);
  }
  return bySection;
}

export function sectionHintKey(
  state: ExamSectionState["state"], check: ExamCheckResult | null | undefined,
  evidence: SectionEvidence | undefined,
) {
  if (state === "CHECKED") return "checked";
  // Bước 2 chỉ hiện "Chưa hoàn tất" khi lần kiểm của phiên còn lỗi ở môn hoặc cấu hình thiếu ngay ở bước 2 (UNI-3062).
  if (state === "INCOMPLETE") return evidence?.errors ? "errors" : "configuration";
  if (check?.stale && check.invalidReason) return check.invalidReason;
  if (!check?.stale && evidence?.unconfirmed) return "unconfirmed";
  return "needsCheck";
}

/**
 * UNI-3062: trạng thái môn được hiện ở bước 2. `NEEDS_CHECK` và `INCOMPLETE` do lần kiểm nguồn chỉ hiện khi lần kiểm
 * chạy trong phiên này còn lỗi ở môn (`evidence` chỉ có khi phiên đã chạy kiểm); `INCOMPLETE` do cấu hình thiếu ngay ở
 * bước 2 và `CHECKED` không phải cảnh báo của bước 4 nên giữ nguyên.
 */
export function visibleSectionState(
  state: ExamSectionState["state"] | null, evidence: SectionEvidence | undefined, configurationIssue: boolean,
): ExamSectionState["state"] | null {
  if (state === "CHECKED" || (state === "INCOMPLETE" && configurationIssue)) return state;
  return state && evidence?.errors ? state : null;
}
