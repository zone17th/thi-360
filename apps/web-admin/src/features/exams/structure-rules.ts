import { QUESTION_TYPES, type QuestionType } from "@/features/content/types";
import type { ExamKindStructureRules, ExamPart } from "./types";

/** Dạng câu được khai ở dòng và câu con; kỳ không có luật dùng mọi dạng. */
export function allowedAnswerTypes(rules: ExamKindStructureRules | null): readonly QuestionType[] {
  const allowed = rules?.answerTypes;
  return allowed?.length ? QUESTION_TYPES.filter((type) => allowed.includes(type)) : QUESTION_TYPES;
}

/** Số dòng tối đa của một phần khi kỳ không đặt riêng. */
const DEFAULT_MAX_PART_ROWS = 30;

export const maxPartRows = (rules: ExamKindStructureRules | null): number => rules?.maxBlocksPerPart ?? DEFAULT_MAX_PART_ROWS;

/** Bỏ `displaySegments` mẫu khi số câu hoặc điểm tối đa của phần không còn khớp phân đoạn (UNI-1769). */
export function syncDisplaySegments(part: ExamPart): ExamPart {
  const segments = part.displaySegments;
  if (!segments || segments.length === 0) return part;
  const last = segments.at(-1);
  const totalPoints = segments.reduce((sum, segment) => sum + segment.maxPoints, 0);
  const countMatches = last !== undefined && last.toPosition === part.questionCount;
  const pointsMatches = part.maxPoints != null && Math.abs(totalPoints - part.maxPoints) < 1e-6;
  if (countMatches && pointsMatches) return part;
  const next = { ...part };
  delete next.displaySegments;
  return next;
}

/** Mục tiêu môn đổi: số câu của phần là tổng mục tiêu các môn (D-14). Điểm và thang khai ở bước 1 nên không đổi (D-7). */
export function withSectionTarget(part: ExamPart, sectionId: string, target: number): ExamPart {
  const sections = part.sections.map((section) => (section.id === sectionId ? { ...section, questionCount: target } : section));
  const total = sections.reduce((sum, section) => sum + (section.questionCount ?? 0), 0);
  return syncDisplaySegments({ ...part, sections, questionCount: total, questionCountOnPaper: total, questionCountRequired: total });
}
