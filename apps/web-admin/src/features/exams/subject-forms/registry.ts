import type { QuotaEnforcement } from "../types";

export type SubjectFormKind = "MATRIX" | "ROWS";

export interface SubjectFormEntry {
  form: SubjectFormKind;
  percentEntry: "NONE" | "TWO_COLUMNS" | "COUNT_OR_PERCENT";
  /** Mức áp dụng mặc định khi mới nhập ma trận; người soạn luôn đổi được Bắt buộc ↔ Chỉ đối chiếu. */
  defaultEnforcement: QuotaEnforcement;
  combinedMatrix: "NONE" | "PART_LEVEL";
  hideGrade: boolean;
  gradeOptional: boolean;
  gradeMixedColumn: boolean;
  flexibleSets: boolean;
  /** `ROW_RULES`: như `HSA_RULES`, thêm bảng quy tắc riêng ở màn sửa từng dòng (R-18). */
  mapidFlow: "HSA_RULES" | "ROW_RULES";
  setSource: boolean;
  /** Cặp theo luật cấu trúc riêng của kỳ (TSA Đọc hiểu): tên dạng theo kỳ, ma trận chia dư theo thứ tự lưu. */
  kindRules: boolean;
  /** Môn Ngữ văn (ngoài TSA): thêm/xóa/sửa dòng tự đồng bộ tổng số câu và thang điểm phần. */
  literatureSync: boolean;
  /** H-SCA Tiếng Anh: hiện nút tách dòng câu chùm/đơn thành nhiều dòng con. */
  rowsSplittable: boolean;
  /** SP2E, SPT, THPTQG, H-SCA (uniworkos 1759, 1761): dòng thêm mới hoặc tách ra không mang sẵn điều kiện, kể cả điểm mỗi câu. */
  rowsPlain: boolean;
}

/** Mã kỳ trong bảng đăng ký (cùng mã với `EXAM_KINDS`). */
type SubjectFormExamKind = "HSA" | "QDA" | "BCA" | "VACT" | "SP2E" | "SPT" | "THPTQG" | "HSCA" | "VSAT" | "TSA";

interface KindRule {
  defaultEnforcement: QuotaEnforcement;
  /** Mức mặc định của môn dạng danh sách dòng khi khác mức của kỳ (SP2E, SPT, THPTQG, H-SCA như HSA, uniworkos 1760, 1761). */
  rowsDefaultEnforcement?: QuotaEnforcement;
  combinedMatrix: SubjectFormEntry["combinedMatrix"];
  percent: Record<SubjectFormKind, SubjectFormEntry["percentEntry"]>;
  hideGrade: readonly string[];
  matrix: readonly string[];
  rows: readonly string[];
}

const SOCIAL_AND_ENGLISH = ["SU", "DIA", "ECON_LAW", "ANH"] as const;
const SCIENCE_MATRIX = ["TOAN", "LY", "HOA", "SINH", "SU", "DIA"] as const;
const TWELVE_SUBJECTS = [
  "TOAN",
  "LY",
  "HOA",
  "SINH",
  "SU",
  "DIA",
  "ECON_LAW",
  "TECH_INDUSTRY",
  "TECH_AGRICULTURE",
  "INFORMATICS",
  "ANH",
  "VAN",
] as const;

const KIND_RULES: Readonly<Record<SubjectFormExamKind, KindRule>> = {
  HSA: {
    defaultEnforcement: "REQUIRED",
    combinedMatrix: "NONE",
    percent: { MATRIX: "NONE", ROWS: "NONE" },
    hideGrade: ["ANH", "VAN", "SU", "DIA"],
    matrix: SCIENCE_MATRIX,
    rows: ["VAN", "ANH"],
  },
  QDA: {
    defaultEnforcement: "REQUIRED",
    combinedMatrix: "NONE",
    percent: { MATRIX: "NONE", ROWS: "NONE" },
    hideGrade: ["ANH", "VAN", "SU", "DIA"],
    matrix: SCIENCE_MATRIX,
    rows: ["VAN", "ANH"],
  },
  BCA: {
    defaultEnforcement: "REFERENCE",
    combinedMatrix: "NONE",
    percent: { MATRIX: "NONE", ROWS: "NONE" },
    // Tiếng Anh dùng ma trận như các môn BCA còn lại, không khai khối lớp (uniworkos 1729).
    hideGrade: ["ANH", "SU", "DIA"],
    matrix: ["TOAN", "SU", "LY", "HOA", "SINH", "DIA", "ANH"],
    rows: ["VAN"],
  },
  VACT: {
    defaultEnforcement: "REFERENCE",
    combinedMatrix: "NONE",
    percent: { MATRIX: "TWO_COLUMNS", ROWS: "NONE" },
    // Cả 4 môn V-ACT dùng ma trận (uniworkos 1766, 1767); Tiếng Anh không khai khối lớp.
    hideGrade: ["ANH"],
    matrix: ["TOAN", "VIETNAMESE", "ANH", "SCIENTIFIC_THINKING"],
    rows: [],
  },
  SP2E: {
    defaultEnforcement: "REFERENCE",
    rowsDefaultEnforcement: "REQUIRED",
    combinedMatrix: "NONE",
    percent: { MATRIX: "NONE", ROWS: "NONE" },
    hideGrade: SOCIAL_AND_ENGLISH,
    matrix: ["TOAN"],
    rows: ["VAN", "LY", "HOA", "SINH", "DIA", "SU", "ECON_LAW", "ANH"],
  },
  SPT: {
    defaultEnforcement: "REFERENCE",
    rowsDefaultEnforcement: "REQUIRED",
    combinedMatrix: "NONE",
    percent: { MATRIX: "NONE", ROWS: "NONE" },
    hideGrade: SOCIAL_AND_ENGLISH,
    matrix: ["TOAN"],
    rows: TWELVE_SUBJECTS.filter((subject) => subject !== "TOAN"),
  },
  THPTQG: {
    defaultEnforcement: "REQUIRED",
    combinedMatrix: "NONE",
    percent: { MATRIX: "NONE", ROWS: "NONE" },
    hideGrade: SOCIAL_AND_ENGLISH,
    matrix: [],
    rows: TWELVE_SUBJECTS,
  },
  HSCA: {
    defaultEnforcement: "REFERENCE",
    rowsDefaultEnforcement: "REQUIRED",
    combinedMatrix: "NONE",
    percent: { MATRIX: "NONE", ROWS: "NONE" },
    hideGrade: [],
    matrix: [],
    rows: ["TOAN", "LY", "HOA", "SINH", "VAN", "ANH"],
  },
  VSAT: {
    defaultEnforcement: "REFERENCE",
    combinedMatrix: "PART_LEVEL",
    percent: { MATRIX: "NONE", ROWS: "COUNT_OR_PERCENT" },
    hideGrade: ["DIA", "ANH", "VAN"],
    matrix: [],
    rows: ["TOAN", "LY", "HOA", "SINH", "SU", "DIA", "VAN", "ANH"],
  },
  TSA: {
    defaultEnforcement: "REFERENCE",
    combinedMatrix: "NONE",
    percent: { MATRIX: "NONE", ROWS: "NONE" },
    hideGrade: ["VAN"],
    // Cả 5 môn TSA dùng ma trận như Toán HSA (uniworkos 1764); Đọc hiểu không khai khối lớp (R-4).
    // Giữ REFERENCE_WITH_APPLY (không khóa công tắc Bắt buộc ↔ Chỉ đối chiếu, khớp hướng bỏ khóa theo mẫu uniworkos 1769).
    matrix: ["TOAN", "VAN", "LY", "HOA", "SINH"],
    rows: [],
  },
};

/** Môn của danh sách dòng có quy tắc MAPID riêng từng dòng. */
const ROW_RULE_SUBJECTS: readonly string[] = ["VAN", "ANH"];
/** Kỳ chỉnh cấu trúc dạng danh sách dòng theo uniworkos 1746, 1759, 1761: dòng mới không mang sẵn điều kiện. */
const ROW_ADJUSTED_KINDS: readonly string[] = ["SP2E", "SPT", "THPTQG", "HSCA"];

/** Dòng thêm mới ở kỳ này không mang sẵn điều kiện (uniworkos 1759, 1761); dùng cả ở màn môn đầy đủ. */
export function rowsWithoutDefaultConditions(kind: string): boolean {
  return ROW_ADJUSTED_KINDS.includes(kind);
}

function buildEntry(kind: SubjectFormExamKind, subject: string, form: SubjectFormKind): SubjectFormEntry {
  const rule = KIND_RULES[kind];
  const matrix = form === "MATRIX";
  return {
    form,
    percentEntry: rule.percent[form],
    defaultEnforcement: matrix ? rule.defaultEnforcement : (rule.rowsDefaultEnforcement ?? rule.defaultEnforcement),
    combinedMatrix: rule.combinedMatrix,
    hideGrade: rule.hideGrade.includes(subject),
    gradeOptional: kind === "VACT" && (subject === "VIETNAMESE" || subject === "SCIENTIFIC_THINKING"),
    gradeMixedColumn: kind === "VACT" && subject === "TOAN",
    flexibleSets: kind === "VACT" && subject === "TOAN",
    mapidFlow: !matrix && ROW_RULE_SUBJECTS.includes(subject) ? "ROW_RULES" : "HSA_RULES",
    // Only BCA history carries a set-source tag (SU_TU_LIEU_LICH_SU) in its template; V-ACT matches the other kinds (uniworkos 1766).
    setSource: matrix && kind === "BCA" && subject === "SU",
    kindRules: kind === "TSA" && !matrix,
    literatureSync: !matrix && subject === "VAN" && kind !== "TSA",
    rowsSplittable: !matrix && kind === "HSCA" && subject === "ANH",
    rowsPlain: !matrix && ROW_ADJUSTED_KINDS.includes(kind),
  };
}

const pairKey = (kind: string, subject: string) => `${kind}:${subject}`;

const REGISTRY: ReadonlyMap<string, SubjectFormEntry> = (() => {
  const map = new Map<string, SubjectFormEntry>();
  for (const [kind, rule] of Object.entries(KIND_RULES) as Array<[SubjectFormExamKind, KindRule]>) {
    for (const subject of rule.matrix) map.set(pairKey(kind, subject), buildEntry(kind, subject, "MATRIX"));
    for (const subject of rule.rows) map.set(pairKey(kind, subject), buildEntry(kind, subject, "ROWS"));
  }
  return map;
})();

/**
 * Mã kỳ của biểu mẫu khi bài là bài ôn theo môn (uniworkos 1771): mọi môn khai từng dòng và ma trận như Toán HSA,
 * không theo cặp kỳ – môn của bài. Không phải mã kỳ thật.
 */
export const REVIEW_FORM_KIND = "REVIEW";

const REVIEW_ENTRY: SubjectFormEntry = buildEntry("HSA", "TOAN", "MATRIX");

/** Mã kỳ dùng để tra biểu mẫu và luật chặn lưu của môn: bài ôn dùng `REVIEW_FORM_KIND`. */
export function formKindCode(exam: { kind: string; buildMode?: string | null }): string {
  return exam.buildMode === "REVIEW" ? REVIEW_FORM_KIND : exam.kind;
}

/** Cặp theo luật cấu trúc của kỳ (TSA Đọc hiểu): danh sách dạng theo kỳ, ma trận chia dư theo thứ tự lưu. */
export const followsKindRules = (entry: Pick<SubjectFormEntry, "kindRules">): boolean => entry.kindRules;

export function subjectFormFor(kindCode: string, subjectCode: string): SubjectFormEntry | null {
  if (kindCode === REVIEW_FORM_KIND) return REVIEW_ENTRY;
  return REGISTRY.get(pairKey(kindCode, subjectCode)) ?? null;
}

/** Mọi cặp của bảng đăng ký (80 cặp), theo thứ tự kỳ rồi MT trước DS. Dùng để dựng bảng phủ và kiểm thử. */
export function listSubjectFormPairs(): Array<{ kindCode: string; subjectCode: string; entry: SubjectFormEntry }> {
  return [...REGISTRY.entries()].map(([key, entry]) => {
    const [kindCode, subjectCode] = key.split(":") as [string, string];
    return { kindCode, subjectCode, entry };
  });
}
