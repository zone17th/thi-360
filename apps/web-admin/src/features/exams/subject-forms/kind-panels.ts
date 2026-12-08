import type { KindPanels, SubjectPanels } from "./kind-panel-types";

/** Điểm cắm theo kỳ và môn (plan B3); cặp không có ở đây giữ màn chung. Cả 5 môn TSA dùng ma trận như Toán HSA (uniworkos 1764). */
export const KIND_PANELS: KindPanels = {};

export function panelsFor(panels: KindPanels, kindCode: string, subjectCode: string): SubjectPanels | null {
  return panels[kindCode]?.[subjectCode] ?? null;
}
