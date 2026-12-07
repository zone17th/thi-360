"use client";

import { Button, HelpPopover, StatusChip } from "@thi360/ui";
import { useTranslations } from "next-intl";
import Link from "next/link";
import { createContext, useContext, useMemo, type ReactNode } from "react";
import { useCheckRanThisSession } from "../check-session";
import { examTabHref } from "../editor-tabs";
import type { StructureIssue } from "../matrix";
import { useExamCheck } from "../review-queries";
import { sectionCheckEvidence, sectionHintKey, visibleSectionState } from "../section-check-evidence";
import type { ExamPart, ExamSectionState } from "../types";

export const SECTION_STATE_TONES = {
  CHECKED: "success",
  NEEDS_CHECK: "warning",
  INCOMPLETE: "danger",
} as const;

export interface SectionCheckStatus {
  state: ExamSectionState["state"];
  hint: string;
}

/**
 * Nhãn kiểm nguồn từng môn ở bước 2 (UNI-3062). Cảnh báo bắt nguồn từ kiểm nguồn chỉ hiện khi phiên này đã chạy kiểm
 * ở bước 4 và lần kiểm đó còn lỗi ở môn; "Chưa hoàn tất" do cấu hình thiếu ở chính bước 2 vẫn hiện như trước.
 */
export function useSectionCheckStatus(
  examId: string,
  parts: readonly ExamPart[],
  sectionStates: readonly ExamSectionState[] | null,
  issues: readonly StructureIssue[],
) {
  const t = useTranslations("exams.structure.list");
  const checkRan = useCheckRanThisSession(examId);
  const { data } = useExamCheck(examId, checkRan);
  const check = checkRan ? data : undefined;
  const evidence = useMemo(() => sectionCheckEvidence(check, parts), [check, parts]);
  return (sectionId: string): SectionCheckStatus | null => {
    const state = sectionStates?.find((item) => item.sectionId === sectionId)?.state ?? null;
    const fact = evidence.get(sectionId);
    const configurationIssue = issues.some(
      (issue) => (issue.code === "BLOCKS_TOTAL" || issue.code === "BLOCK") && issue.location.sectionId === sectionId,
    );
    const visible = visibleSectionState(state, fact, configurationIssue);
    if (!visible) return null;
    const hint = t(`hint.${sectionHintKey(visible, check, fact)}`, { count: fact?.errors ?? 0 });
    return { state: visible, hint: visible === "NEEDS_CHECK" ? `${hint} ${t("hint.checkAction")}` : hint };
  };
}

/** Nhãn kèm giải thích và liên kết «Mở bước 4», đặt ở đầu panel môn đang mở, bên trái số câu đã phân bổ. */
export function SectionCheckStatusHint({ examId, parts, sectionStates, issues, sectionId, subject }: {
  examId: string;
  parts: readonly ExamPart[];
  sectionStates: readonly ExamSectionState[] | null;
  issues: readonly StructureIssue[];
  sectionId: string;
  subject: string;
}) {
  const t = useTranslations("exams.structure.list");
  const status = useSectionCheckStatus(examId, parts, sectionStates, issues)(sectionId);
  if (!status) return null;
  const label = t(`state.${status.state}`);
  return (
    <HelpPopover
      triggerClassName="min-h-0 pointer-coarse:relative pointer-coarse:after:absolute pointer-coarse:after:inset-x-0 pointer-coarse:after:-inset-y-2.5"
      label={t("hint.label", { state: label, subject })}
      description={status.hint}
      action={status.state !== "CHECKED" && (
        <Button asChild variant="link" size="sm" className="h-auto p-0">
          <Link href={examTabHref(examId, "review")}>{t("hint.open")}</Link>
        </Button>
      )}
    >
      <StatusChip tone={SECTION_STATE_TONES[status.state]}>{label}</StatusChip>
    </HelpPopover>
  );
}

/** Bước 2 đặt nhãn của môn đang mở vào đây; các panel môn (kể cả biểu mẫu riêng) chỉ cần chừa chỗ bằng `SectionCheckStatusSlot`. */
export const SectionCheckStatusContext = createContext<ReactNode>(null);

export function SectionCheckStatusSlot() {
  return useContext(SectionCheckStatusContext);
}
