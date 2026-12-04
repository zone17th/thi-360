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
  evidence: SectionEvidence | undefined, configurationIssue: boolean,
) {
  if (state === "CHECKED") return "checked";
  if (state === "INCOMPLETE") {
    if (evidence?.errors) return "errors";
    return configurationIssue ? "configuration" : "incomplete";
  }
  if (check === null) return "noCheck"; // GET /check trả null khi bài chưa có kết quả.
  if (check?.stale && check.invalidReason) return check.invalidReason;
  if (!check?.stale && evidence?.unconfirmed) return "unconfirmed";
  return "needsCheck";
}
