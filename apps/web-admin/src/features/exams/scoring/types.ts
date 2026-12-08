/** Bước "Thiết lập điểm" (UNI-3061): kiểu dữ liệu phía giao diện, ánh xạ từ `ExamScoringResponse`. */

export const SCORING_MODES = ["WHOLE_ITEM", "PER_UNIT", "COUNT_TABLE", "MULTI_ANSWER", "MANUAL", "QUESTION_POINTS"] as const;
export type ScoringMode = (typeof SCORING_MODES)[number];

export const ROUNDING_MODES = ["HALF_UP", "HALF_EVEN", "DOWN"] as const;
export type RoundingMode = (typeof ROUNDING_MODES)[number];

export const BAND_BASES = ["RAW", "ROUNDED"] as const;
export type BandBasis = (typeof BAND_BASES)[number];

export const SCORING_BASES = ["DOCUMENTED", "PRACTICE", "INCOMPLETE", "NEEDS_CONFIRMATION"] as const;
export type ScoringBasis = (typeof SCORING_BASES)[number];

export type ScoringLevel = "ROW" | "SECTION" | "PART" | "EXAM";

export type RestoreScope = "EXAM" | "PART" | "SECTION" | "ROW";

export interface MultiAnswerLevels {
  oneCorrect: number | null;
  missing: number | null;
  mixed: number | null;
}

/** Một quy tắc chấm; `null` ở một giá trị là "chưa khai báo". */
export interface ScoringRule {
  mode: ScoringMode | null;
  points: number | null;
  unitPoints: number | null;
  levels: (number | null)[] | null;
  multiAnswer: MultiAnswerLevels | null;
  wrongPoints: number | null;
  blankPoints: number | null;
  /** Quy tắc riêng theo dạng câu con của câu chùm nhiều dạng; dạng không có ở đây chấm theo chính quy tắc này. */
  children: Partial<Record<string, ScoringRule>> | null;
}

export interface ScoringIssue {
  code: string;
  blockId: string | null;
  field: string | null;
  blocking: boolean;
  args: string[];
}

export interface ScoringFingerprint {
  questionType: string | null;
  childAnswerType: string | null;
  questionCount: number | null;
  unitsPerQuestion: number | null;
  omitted: boolean;
}

export interface ScoringRow {
  blockId: string;
  blockName: string;
  partId: string;
  partName: string;
  partOrder: number;
  sectionId: string | null;
  subjectCode: string | null;
  optionId: string | null;
  optionCode: string | null;
  optionName: string | null;
  pool: boolean;
  questionType: string | null;
  childAnswerType: string | null;
  questionCount: number | null;
  scoredCount: number | null;
  unitsPerQuestion: number | null;
  omitted: boolean;
  rule: ScoringRule | null;
  groupTotal: number | null;
  effectiveRule: ScoringRule | null;
  level: ScoringLevel | null;
  maxPerQuestion: number | null;
  rowMax: number | null;
  basis: ScoringBasis | null;
  customized: boolean;
  needsReview: boolean;
  fingerprint: ScoringFingerprint | null;
  previous: ScoringFingerprint | null;
  defaultMaxPerQuestion: number | null;
  hasDefault: boolean;
  issues: ScoringIssue[];
}

export interface ScoringBand {
  from: number | null;
  to: number | null;
  label: string;
}

export interface ScoringSettings {
  scale: number;
  roundingMode: RoundingMode;
  bands: ScoringBand[];
  bandBasis: BandBasis;
}

export interface ScopeRule {
  partId: string;
  sectionId: string | null;
  rule: ScoringRule;
}

export interface ScoringSource {
  templateCode: string | null;
  templateLabel: string | null;
  kindCode: string | null;
  scope: string | null;
  partCode: string | null;
  subjectCode: string | null;
  structureYear: number | null;
  migrated: boolean;
}

export interface ScoringTotals {
  sections: Record<string, number>;
  options: Record<string, number>;
  parts: Record<string, number>;
  exam: number | null;
  examComplete: boolean;
}

export interface ExamScoring {
  examId: string;
  revision: number;
  source: ScoringSource | null;
  examRule: ScoringRule | null;
  scopeRules: ScopeRule[];
  rows: ScoringRow[];
  settings: ScoringSettings;
  issues: ScoringIssue[];
  totals: ScoringTotals;
  blocking: boolean;
  templateDefaults: boolean;
}

/** Quy tắc riêng của một dòng đang soạn. */
export interface RowDraft {
  rule: ScoringRule | null;
  groupTotal: number | null;
  /** `false` khi người soạn đã xác nhận dòng "Cần kiểm tra lại". */
  needsReview: boolean;
}

/** Bản đang soạn của cả biểu điểm (chưa lưu). */
export interface ScoringDraft {
  examRule: ScoringRule | null;
  scopeRules: ScopeRule[];
  rows: Record<string, RowDraft>;
  settings: ScoringSettings;
}

export interface RestoreChange {
  blockId: string;
  blockName: string;
  current: ScoringRule | null;
  defaults: ScoringRule | null;
  currentMax: number | null;
  defaultMax: number | null;
}

export interface RestorePreview {
  changes: RestoreChange[];
  applied: boolean;
  scoring: ExamScoring | null;
}

/** Một câu chấm thử. */
export interface TrialAnswer {
  blockId: string;
  units?: number;
  correctUnits?: number;
  blank?: boolean;
  correctSelected?: number;
  wrongSelected?: number;
  totalCorrect?: number;
}

export interface TrialLine {
  blockId: string;
  earned: number;
  max: number | null;
  outcome: string;
  reason: string | null;
  level: ScoringLevel | null;
}

export interface TrialResult {
  lines: TrialLine[];
  total: number;
  max: number;
  rounded: number;
  band: string | null;
}
