import type { ContentReference } from "@/features/content/types";
import reference from "@/test/fixtures/content-reference.json";
import mathLabels from "@/test/fixtures/tsa-math-labels.json";

/** Trục và nhãn môn Toán như danh mục thật, dùng cho kiểm thử ma trận 2 chữ số thập phân. */
export const MATH_AXES = { grades: ["G10", "G11", "G12", "GLL"], difficulties: ["NB", "TH", "VD", "VDC"] };
const NAMES: Record<string, string> = mathLabels.names;
export const MATH_LABELS = { grade: (code: string) => NAMES[code] ?? code, difficulty: (code: string) => NAMES[code] ?? code };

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
