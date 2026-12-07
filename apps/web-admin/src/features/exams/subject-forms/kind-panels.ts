import type { KindPanels, SubjectPanels } from "./kind-panel-types";
import { AnswerQuotas, answerQuotaRule } from "./tsa/answer-quotas";
import { MatrixUnit } from "./tsa/matrix-unit";
import { readingPanels } from "./tsa/reading";

/** Danh sách chỉ tiêu dạng và đơn vị ma trận của Đọc hiểu; luật của danh sách nối sau luật riêng của môn (D-127). */
const withShared = (panels: Omit<SubjectPanels, "AnswerQuotas" | "MatrixUnit">): SubjectPanels => ({
  ...panels,
  AnswerQuotas,
  MatrixUnit,
  rowRules: [...panels.rowRules, answerQuotaRule],
});

/** Điểm cắm theo kỳ và môn (plan B3); cặp không có ở đây giữ màn chung. Toán và Khoa học TSA dùng ma trận như HSA (UNI-3060). */
export const KIND_PANELS: KindPanels = {
  TSA: {
    VAN: withShared(readingPanels),
  },
};

export function panelsFor(panels: KindPanels, kindCode: string, subjectCode: string): SubjectPanels | null {
  return panels[kindCode]?.[subjectCode] ?? null;
}
