import { describe, expect, it } from "vitest";
import { formBlockingIssues } from "../subject-forms/blocking";
import { answerQuotaRule } from "../subject-forms/tsa/answer-quotas";
import { KIND_PANELS } from "../subject-forms/kind-panels";
import type { SubjectFormPins } from "../subject-forms/selection";
import type { ExamKindStructureRules, ExamSection } from "../types";
import { block, part as buildPart, section as buildSection } from "./subject-form-builders";

/** D-127: luật danh sách chỉ tiêu dạng nối sau luật riêng của Đọc hiểu TSA; Toán và Khoa học TSA dùng ma trận như HSA (UNI-3060), không có điểm cắm. */

const TSA_RULES: ExamKindStructureRules = {
  maxBlocksPerPart: 60,
  pointsPerQuestion: 1,
  answerTypes: ["SINGLE_CHOICE", "TRUE_FALSE", "SHORT_ANSWER", "MATCHING"],
};

const duplicateQuotas = (id: string, subject: string): ExamSection =>
  buildSection(id, subject, [block(`${id}-r`, { questionType: "SINGLE_CHOICE", questionCount: 10 })], {
    questionCount: 10,
    answerQuotas: {
      unit: "COUNT",
      items: [
        { answerType: "SHORT_ANSWER", value: 5, answerFormats: ["DECIMAL"] },
        { answerType: "SHORT_ANSWER", value: 5, answerFormats: ["DECIMAL", "INTEGER"] },
      ],
    },
  });

describe("D-127 (1): luật danh sách chỉ tiêu dạng ở Đọc hiểu TSA", () => {
  it("VAN: hai mục Trả lời ngắn tập giao nhau chặn lưu tại answerQuotas", () => {
    const sec = duplicateQuotas("s-VAN", "VAN");
    const pinnedForms: SubjectFormPins = { [sec.id]: { form: "ROWS", notice: false } };
    const issues = formBlockingIssues({ exam: { kind: "TSA", buildMode: "STANDARD" } as never, draft: [buildPart("p", [sec])], pinnedForms, rawInputs: [], scope: "SUBJECT", rules: TSA_RULES });
    expect(issues.filter((issue) => issue.field === "answerQuotas").map((issue) => issue.code)).toEqual(["ANSWER_QUOTA_DUPLICATE"]);
  });

  it.each(["TOAN", "LY", "HOA", "SINH"])("%s: môn ma trận không có điểm cắm của kỳ", (subject) => {
    expect(KIND_PANELS.TSA?.[subject]).toBeUndefined();
  });

  it("kỳ khác không có điểm cắm nên danh sách trùng không qua luật này", () => {
    const sec = duplicateQuotas("s-hsa", "LY");
    const issues = formBlockingIssues({ exam: { kind: "HSA", buildMode: "STANDARD" } as never, draft: [buildPart("p", [sec])], pinnedForms: { [sec.id]: { form: "ROWS", notice: false } }, rawInputs: [] });
    expect(issues.some((issue) => issue.field === "answerQuotas")).toBe(false);
  });

  it("luật riêng của môn đứng trước luật danh sách", () => {
    const rules = KIND_PANELS.TSA!.VAN!.rowRules;
    expect(rules.length).toBeGreaterThan(1);
    expect(rules.at(-1)).toBe(answerQuotaRule);
  });
});
