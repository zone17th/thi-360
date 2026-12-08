import type {
  ExamScoring,
  RowDraft,
  ScopeRule,
  ScoringDraft,
  ScoringLevel,
  ScoringMode,
  ScoringIssue,
  ScoringRow,
  ScoringRule,
} from "./types";

/**
 * Tính toán phía giao diện của bước "Thiết lập điểm" (UNI-3061). Máy chủ là nguồn đúng (sau khi lưu, bảng lấy lại số
 * của máy chủ); các hàm ở đây chỉ để xem ngay điểm tối đa và tổng khi đang soạn, theo cùng quy tắc với
 * `ScoringRule.maxPerQuestion` và `ScoringEvaluation` ở backend.
 */

export function emptyRule(mode: ScoringMode | null = null): ScoringRule {
  return { mode, points: null, unitPoints: null, levels: null, multiAnswer: null, wrongPoints: null, blankPoints: null, children: null };
}

/**
 * Quy tắc mới khi đổi cách chấm: giữ điểm tối đa và mặc định sai/bỏ trống bằng 0 như mẫu. Quy tắc riêng của các dạng
 * câu con giữ nguyên.
 */
export function ruleForMode(mode: ScoringMode, previous: ScoringRule | null, units: number | null): ScoringRule {
  return { ...baseRuleForMode(mode, previous, units), children: previous?.children ?? null };
}

function baseRuleForMode(mode: ScoringMode, previous: ScoringRule | null, units: number | null): ScoringRule {
  const points = previous ? maxPerQuestion(previous, units) : null;
  switch (mode) {
    case "WHOLE_ITEM":
      return { ...emptyRule(mode), points, wrongPoints: 0, blankPoints: 0 };
    case "PER_UNIT":
      return { ...emptyRule(mode), points, blankPoints: 0 };
    case "COUNT_TABLE": {
      const size = Math.max(2, units ?? 4) + 1;
      return { ...emptyRule(mode), levels: Array.from({ length: size }, (_, index) => (index === 0 ? 0 : null)), blankPoints: 0 };
    }
    case "MULTI_ANSWER":
      return { ...emptyRule(mode), points, multiAnswer: { oneCorrect: null, missing: null, mixed: null }, blankPoints: 0 };
    case "MANUAL":
      return { ...emptyRule(mode), points };
    case "QUESTION_POINTS":
      return { ...emptyRule(mode), points };
  }
}

export function roundPoints(value: number): number {
  return Math.round(value * 1_000_000) / 1_000_000;
}

/** Điểm tối đa của một câu theo quy tắc; `null` khi chưa tính được (thiếu giá trị hoặc thiếu số ý). */
export function maxPerQuestion(rule: ScoringRule | null, units: number | null): number | null {
  if (!rule?.mode) return null;
  switch (rule.mode) {
    case "WHOLE_ITEM":
    case "MULTI_ANSWER":
    case "MANUAL":
    case "QUESTION_POINTS":
      return rule.points;
    case "PER_UNIT":
      if (rule.unitPoints !== null) return units === null ? null : roundPoints(rule.unitPoints * units);
      return rule.points;
    case "COUNT_TABLE": {
      const values = (rule.levels ?? []).filter((value): value is number => value !== null);
      return values.length ? Math.max(...values) : null;
    }
  }
}

/** Mã các giá trị còn thiếu để quy tắc chấm được ("Chưa đủ quy tắc"); rỗng khi đủ. */
export function missingValues(rule: ScoringRule | null): string[] {
  if (!rule?.mode) return ["mode"];
  const missing: string[] = [];
  switch (rule.mode) {
    case "WHOLE_ITEM":
      if (rule.points === null) missing.push("points");
      if (rule.wrongPoints === null) missing.push("wrongPoints");
      if (rule.blankPoints === null) missing.push("blankPoints");
      break;
    case "PER_UNIT":
      if (rule.points === null && rule.unitPoints === null) missing.push("unitPoints");
      break;
    case "COUNT_TABLE":
      if (!rule.levels?.length || rule.levels.some((value) => value === null)) missing.push("levels");
      break;
    case "MULTI_ANSWER":
      if (rule.points === null) missing.push("points");
      if (rule.multiAnswer?.oneCorrect == null) missing.push("multiAnswer.oneCorrect");
      if (rule.multiAnswer?.missing == null) missing.push("multiAnswer.missing");
      if (rule.multiAnswer?.mixed == null) missing.push("multiAnswer.mixed");
      break;
    case "MANUAL":
      if (rule.points === null) missing.push("points");
      break;
    case "QUESTION_POINTS":
      break;
  }
  if (Object.values(rule.children ?? {}).some((child) => missingValues(child ?? null).length > 0)) missing.push("children");
  return missing;
}

/** Dạng câu được chấm của dòng: câu chùm chấm theo dạng câu con. */
export function scoredType(row: Pick<ScoringRow, "questionType" | "childAnswerType">): string | null {
  return row.questionType === "QUESTION_SET" ? row.childAnswerType : row.questionType;
}

/** Cách chấm hợp với dạng câu của dòng (cùng quy tắc với `ScoringEvaluation.modeMismatch`). */
export function modesFor(row: Pick<ScoringRow, "questionType" | "childAnswerType"> | null, current?: ScoringMode | null): ScoringMode[] {
  const type = row ? scoredType(row) : null;
  let modes: ScoringMode[];
  if (type === "ESSAY") modes = ["MANUAL"];
  else if (type === "MULTIPLE_CHOICE") modes = ["WHOLE_ITEM", "MULTI_ANSWER"];
  else if (type === "TRUE_FALSE" || type === "MATCHING" || type === "CLOZE") modes = ["WHOLE_ITEM", "PER_UNIT", "COUNT_TABLE"];
  else if (type === null) modes = ["WHOLE_ITEM", "PER_UNIT", "COUNT_TABLE", "MULTI_ANSWER", "MANUAL"];
  else modes = ["WHOLE_ITEM"];
  // Dữ liệu chuyển đổi giữ được cách "điểm theo câu" cho tới khi người soạn đổi sang quy tắc mới.
  if (current === "QUESTION_POINTS") modes = [...modes, "QUESTION_POINTS"];
  return modes;
}

export function draftOf(scoring: ExamScoring): ScoringDraft {
  const rows: Record<string, RowDraft> = {};
  for (const row of scoring.rows) {
    if (row.rule || row.groupTotal !== null || row.needsReview) {
      rows[row.blockId] = { rule: row.rule, groupTotal: row.groupTotal, needsReview: row.needsReview };
    }
  }
  return {
    examRule: scoring.examRule,
    scopeRules: scoring.scopeRules,
    rows,
    settings: scoring.settings,
  };
}

function scopeRuleOf(scopes: readonly ScopeRule[], partId: string, sectionId: string | null): ScoringRule | null {
  return scopes.find((scope) => scope.partId === partId && scope.sectionId === sectionId)?.rule ?? null;
}

/** Quy tắc đang áp cho dòng: riêng của nhóm → môn → phần → toàn bài. */
export function effectiveRuleOf(draft: ScoringDraft, row: ScoringRow): { rule: ScoringRule | null; level: ScoringLevel | null } {
  const own = draft.rows[row.blockId]?.rule ?? null;
  if (own) return { rule: withGroupTotal(own, draft.rows[row.blockId]?.groupTotal ?? null, row.scoredCount), level: "ROW" };
  if (row.sectionId) {
    const section = scopeRuleOf(draft.scopeRules, row.partId, row.sectionId);
    if (section) return { rule: section, level: "SECTION" };
  }
  const part = scopeRuleOf(draft.scopeRules, row.partId, null);
  if (part) return { rule: part, level: "PART" };
  if (draft.examRule) return { rule: draft.examRule, level: "EXAM" };
  return { rule: null, level: null };
}

/** Tổng nhóm chia đều cho số câu được chấm (cùng cách với `ScoringEvaluation.applyGroupTotal`). */
export function withGroupTotal(rule: ScoringRule, groupTotal: number | null, scoredCount: number | null): ScoringRule {
  if (groupTotal === null || !scoredCount || scoredCount <= 0) return rule;
  if (rule.mode !== "WHOLE_ITEM" && rule.mode !== "MULTI_ANSWER" && rule.mode !== "MANUAL" && rule.mode !== "PER_UNIT") return rule;
  const each = roundPoints(groupTotal / scoredCount);
  return rule.mode === "PER_UNIT" ? { ...rule, points: each, unitPoints: null } : { ...rule, points: each };
}

/** Tổng nhóm chia đều có chính xác tới 6 chữ số lẻ không (0,125 được; 1/3 thì không). */
export function splitExact(groupTotal: number, count: number): boolean {
  if (count <= 0) return true;
  const each = roundPoints(groupTotal / count);
  return Math.abs(each * count - groupTotal) < 1e-9;
}

export interface LiveRow {
  row: ScoringRow;
  rule: ScoringRule | null;
  level: ScoringLevel | null;
  maxPerQuestion: number | null;
  rowMax: number | null;
  missing: string[];
  customized: boolean;
  needsReview: boolean;
}

/** Dòng như đang soạn: quy tắc hiệu lực, điểm tối đa mỗi câu và của nhóm, giá trị còn thiếu. */
export function liveRow(draft: ScoringDraft, row: ScoringRow, saved: ScoringDraft): LiveRow {
  const { rule, level } = effectiveRuleOf(draft, row);
  const max = maxPerQuestion(rule, row.unitsPerQuestion);
  const counted = row.omitted ? 0 : (row.scoredCount ?? 0);
  const ownDraft = draft.rows[row.blockId];
  const changed = JSON.stringify(ownDraft ?? null) !== JSON.stringify(saved.rows[row.blockId] ?? null);
  return {
    row,
    rule,
    level,
    maxPerQuestion: max,
    rowMax: max === null ? null : roundPoints(max * counted),
    missing: rule ? missingValues(rule) : ["mode"],
    customized: changed ? Boolean(ownDraft?.rule) : row.customized,
    needsReview: ownDraft?.needsReview ?? row.needsReview,
  };
}

/**
 * Dòng chặn công bố: chưa thiết lập hoặc chưa đủ quy tắc, còn "Cần kiểm tra lại" (BA chốt 08/12, bỏ chặn khi bấm "Đã
 * kiểm tra"), hoặc máy chủ báo lỗi chặn ở bản đã lưu (bỏ qua khi đang có thay đổi chưa lưu).
 */
export function blocksPublish(live: LiveRow, issues: readonly ScoringIssue[], dirty: boolean): boolean {
  if (live.row.omitted) return false;
  if (live.missing.length > 0 || live.needsReview) return true;
  if (dirty) return false;
  return issues.some((issue) => issue.blocking && issue.blockId === live.row.blockId) || live.row.issues.some((issue) => issue.blocking);
}

export interface ScoringGroup {
  key: string;
  partId: string;
  partName: string;
  sectionId: string | null;
  optionName: string | null;
  subjectCode: string | null;
  rows: ScoringRow[];
}

export interface ScoringPart {
  partId: string;
  partName: string;
  groups: ScoringGroup[];
}

/** Gom dòng theo cây cấu trúc đã thiết lập: phần → môn/phương án → nhóm, giữ thứ tự của máy chủ. */
export function groupRows(rows: readonly ScoringRow[]): ScoringPart[] {
  const parts: ScoringPart[] = [];
  for (const row of rows) {
    let part = parts.find((candidate) => candidate.partId === row.partId);
    if (!part) {
      part = { partId: row.partId, partName: row.partName, groups: [] };
      parts.push(part);
    }
    const key = `${row.partId}|${row.optionId ?? ""}|${row.sectionId ?? ""}`;
    let group = part.groups.find((candidate) => candidate.key === key);
    if (!group) {
      group = {
        key,
        partId: row.partId,
        partName: row.partName,
        sectionId: row.sectionId,
        optionName: row.optionName,
        subjectCode: row.subjectCode,
        rows: [],
      };
      part.groups.push(group);
    }
    group.rows.push(row);
  }
  return parts;
}

/** Tổng điểm tối đa đang soạn của một tập dòng; `complete=false` khi có dòng chưa tính được. */
export function totalOf(rows: readonly LiveRow[]): { total: number; complete: boolean } {
  let total = 0;
  let complete = true;
  for (const live of rows) {
    if (live.row.omitted) continue;
    if (live.rowMax === null) complete = false;
    else total += live.rowMax;
  }
  return { total: roundPoints(total), complete };
}

/** Tổng của bài: phương án/môn tự chọn chỉ tính một lần (lấy phương án lớn nhất), như tổng của máy chủ. */
export function examTotalOf(lives: readonly LiveRow[]): { total: number; complete: boolean } {
  const byPart = new Map<string, LiveRow[]>();
  for (const live of lives) byPart.set(live.row.partId, [...(byPart.get(live.row.partId) ?? []), live]);
  let total = 0;
  let complete = true;
  for (const partRows of byPart.values()) {
    const shared = partRows.filter((live) => !live.row.optionId);
    const options = new Map<string, LiveRow[]>();
    for (const live of partRows) {
      if (live.row.optionId) options.set(live.row.optionId, [...(options.get(live.row.optionId) ?? []), live]);
    }
    const base = totalOf(shared);
    total += base.total;
    complete &&= base.complete;
    if (options.size) {
      const optionTotals = [...options.values()].map(totalOf);
      total += Math.max(...optionTotals.map((option) => option.total));
      complete &&= optionTotals.every((option) => option.complete);
    }
  }
  return { total: roundPoints(total), complete };
}

/** Thân yêu cầu lưu: mọi dòng có quy tắc riêng (kể cả giá trị mặc định nạp từ mẫu). */
export function requestRows(draft: ScoringDraft): { blockId: string; rule?: ScoringRule; groupTotal?: number; needsReview?: boolean }[] {
  return Object.entries(draft.rows).flatMap(([blockId, row]) =>
    row.rule
      ? [
          {
            blockId,
            rule: row.rule,
            ...(row.groupTotal !== null ? { groupTotal: row.groupTotal } : {}),
            ...(row.needsReview ? {} : { needsReview: false }),
          },
        ]
      : [],
  );
}

export function isDraftDirty(draft: ScoringDraft, saved: ScoringDraft): boolean {
  return JSON.stringify(normalize(draft)) !== JSON.stringify(normalize(saved));
}

function normalize(draft: ScoringDraft) {
  return {
    examRule: draft.examRule,
    scopeRules: [...draft.scopeRules].sort((a, b) => `${a.partId}|${a.sectionId}`.localeCompare(`${b.partId}|${b.sectionId}`)),
    rows: Object.fromEntries(Object.entries(draft.rows).filter(([, row]) => row.rule || row.needsReview).sort(([a], [b]) => a.localeCompare(b))),
    settings: draft.settings,
  };
}

/** Đặt (hoặc bỏ khi `rule=null`) quy tắc chung của một phần hoặc một môn. */
export function withScopeRule(draft: ScoringDraft, partId: string, sectionId: string | null, rule: ScoringRule | null): ScoringDraft {
  const others = draft.scopeRules.filter((scope) => !(scope.partId === partId && scope.sectionId === sectionId));
  return { ...draft, scopeRules: rule ? [...others, { partId, sectionId, rule }] : others };
}

export function withRowRule(draft: ScoringDraft, blockId: string, rule: ScoringRule | null, groupTotal: number | null): ScoringDraft {
  const previous = draft.rows[blockId];
  const rows = { ...draft.rows };
  if (!rule && !previous?.needsReview) delete rows[blockId];
  else rows[blockId] = { rule, groupTotal: rule ? groupTotal : null, needsReview: previous?.needsReview ?? false };
  return { ...draft, rows };
}

/** Người soạn xác nhận dòng "Cần kiểm tra lại" sau khi đổi cấu trúc. */
export function withRowReviewed(draft: ScoringDraft, blockId: string): ScoringDraft {
  const previous = draft.rows[blockId];
  if (!previous) return draft;
  return { ...draft, rows: { ...draft.rows, [blockId]: { ...previous, needsReview: false } } };
}
