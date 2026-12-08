"use client";

import { createContext, useContext } from "react";
import { normalizeMapidSection } from "./mapid-rules";
import { subjectFormFor } from "./subject-forms/registry";
import type { ExamPart, ExamPartOption, ExamSection } from "./types";

const HSA_EXAM_KIND = "HSA";

export function isHsaExam(kind: string | null | undefined): boolean {
  return kind === HSA_EXAM_KIND;
}

/** Môn của kỳ thi có dùng quy tắc MAPID không: mọi cặp của bảng đăng ký biểu mẫu (R-18). */
export function supportsMapidRules(kind: string | null | undefined, subjectCode: string): boolean {
  return kind != null && subjectFormFor(kind, subjectCode) !== null;
}

/** Bài đang soạn có phải HSA không. Ngoài trình soạn cấu trúc: không. */
export const HsaExamContext = createContext(false);

export function useHsaExam(): boolean {
  return useContext(HsaExamContext);
}

/** Môn của bài đang soạn có dùng quy tắc MAPID không; trong ngữ cảnh HSA tra theo HSA. */
export function useSupportsMapidRules(examKind: string | null | undefined, subjectCode: string): boolean {
  const hsa = useHsaExam();
  return supportsMapidRules(hsa ? HSA_EXAM_KIND : examKind, subjectCode);
}

/** Giữ nguyên tham chiếu khi không phần tử nào đổi, để so sánh bản nháp với bản đã lưu không báo thay đổi giả. */
function mapKeep<T>(items: readonly T[], change: (item: T) => T): T[] {
  let changed = false;
  const next = items.map((item) => {
    const result = change(item);
    if (result !== item) changed = true;
    return result;
  });
  return changed ? next : (items as T[]);
}

function normalizeSection(section: ExamSection): ExamSection {
  return normalizeMapidSection(section);
}

function normalizeOption(option: ExamPartOption): ExamPartOption {
  const sections = mapKeep(option.sections, normalizeSection);
  return sections === option.sections ? option : { ...option, sections };
}

function normalizePart(part: ExamPart): ExamPart {
  const sections = mapKeep(part.sections, normalizeSection);
  const options = mapKeep(part.options, normalizeOption);
  const subjectPool = part.subjectPool ? mapKeep(part.subjectPool, normalizeSection) : part.subjectPool;
  if (sections === part.sections && options === part.options && subjectPool === part.subjectPool) return part;
  return { ...part, sections, options, ...(subjectPool ? { subjectPool } : {}) };
}

/** Chuẩn hóa quy tắc MAPID cũ của bài HSA; không ép khóa mức áp dụng (UNI-1769). */
export function normalizeHsaParts(parts: readonly ExamPart[]): ExamPart[] {
  return mapKeep(parts, normalizePart);
}

export function useHsaNormalizedDraft(hsa: boolean, draft: ExamPart[], setDraft: (parts: ExamPart[]) => void): void {
  if (!hsa) return;
  const nextParts = normalizeHsaParts(draft);
  if (nextParts !== draft) setDraft(nextParts);
}
