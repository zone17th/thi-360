import { useState } from "react";
import type { ContentReference } from "@/features/content/types";
import en from "@/messages/en.json";
import reference from "@/test/fixtures/content-reference.json";
import mathLabels from "@/test/fixtures/tsa-math-labels.json";
import { renderWithProviders } from "@/test/render";
import { createRawInputStore, type RawInputStore } from "../subject-forms/raw-input-store";
import { RowListForm } from "../subject-forms/row-list-form";
import type { ExamKindStructureRules, ExamSection } from "../types";
import { part as buildPart } from "./subject-form-builders";

/** Bộ dựng chung của các kiểm thử form DS TSA (Đọc hiểu, UNI-3060): trục và nhãn như danh mục thật, form DS thật với điểm cắm sản phẩm. */

/** Trục lớp có thêm "Liên lớp" như danh mục thật: thống kê lớp của Toán là 6/15/19/0 (D-13). */
export const MATH_AXES = { grades: ["G10", "G11", "G12", "GLL"], difficulties: ["NB", "TH", "VD", "VDC"] };
const NAMES: Record<string, string> = mathLabels.names;
export const MATH_LABELS = { grade: (code: string) => NAMES[code] ?? code, difficulty: (code: string) => NAMES[code] ?? code };
export const TSA_RULES: ExamKindStructureRules = {
  maxBlocksPerPart: 60,
  pointsPerQuestion: 1,
  answerTypes: ["SINGLE_CHOICE", "TRUE_FALSE", "SHORT_ANSWER", "MATCHING"],
};

/** Cây kiến thức của fixture với môn Toán mang mã `TOAN` như danh mục TSA. */
export function mathReference(): ContentReference {
  const copy = structuredClone(reference) as unknown as ContentReference;
  copy.knowledgeTree = copy.knowledgeTree.map((node) => (node.subjectCode === "MATH" ? relabel(node) : node));
  copy.subjects = copy.subjects.map((subject) => (subject.code === "MATH" ? { ...subject, code: "TOAN" } : subject));
  return copy;
}

function relabel<T extends { subjectCode: string; children?: T[] }>(node: T): T {
  return { ...node, subjectCode: "TOAN", children: (node.children ?? []).map(relabel) };
}

export interface MathHarnessHandle {
  section: () => ExamSection;
  rawInputs: RawInputStore;
}

export function renderMath(initial: ExamSection, options: { reference?: ContentReference; locale?: "vi" | "en" } = {}): MathHarnessHandle {
  const rawInputs = createRawInputStore();
  let latest = initial;
  function Harness() {
    const [section, setSection] = useState(initial);
    latest = section;
    const partData = buildPart("p-math", [section]);
    return (
      <RowListForm
        context={{ part: partData, option: null, section, location: { partId: "p-math", optionId: null, sectionId: section.id } }}
        subjectName={mathLabels.subjectName}
        axes={MATH_AXES}
        labels={MATH_LABELS}
        reference={options.reference ?? mathReference()}
        onChange={(update) => setSection(update)}
        examId="exam-tsa"
        examKind="TSA"
        rawInputs={rawInputs}
        rules={TSA_RULES}
        scope="PART"
      />
    );
  }
  renderWithProviders(<Harness />, options.locale === "en" ? { locale: "en", messages: en } : {});
  return { section: () => latest, rawInputs };
}
