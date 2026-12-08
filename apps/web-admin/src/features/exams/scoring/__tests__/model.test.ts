import { describe, expect, it } from "vitest";
import { mapRule, toUpdateRequest } from "../api";
import { parseDecimal } from "../decimal-input";
import {
  blocksPublish,
  draftOf,
  effectiveRuleOf,
  emptyRule,
  examTotalOf,
  isDraftDirty,
  liveRow,
  maxPerQuestion,
  missingValues,
  modesFor,
  requestRows,
  ruleForMode,
  splitExact,
  withRowReviewed,
  withRowRule,
  withScopeRule,
} from "../model";
import type { ExamScoring, ScoringDraft, ScoringRow, ScoringRule } from "../types";

function rule(patch: Partial<ScoringRule>): ScoringRule {
  return { ...emptyRule(), ...patch };
}

const WHOLE = rule({ mode: "WHOLE_ITEM", points: 0.25, wrongPoints: 0, blankPoints: 0 });

function row(patch: Partial<ScoringRow>): ScoringRow {
  return {
    blockId: "b1",
    blockName: "Nhóm 1",
    partId: "p1",
    partName: "Phần 1",
    partOrder: 0,
    sectionId: "s1",
    subjectCode: "TOAN",
    optionId: null,
    optionCode: null,
    optionName: null,
    pool: false,
    questionType: "SINGLE_CHOICE",
    childAnswerType: null,
    questionCount: 12,
    scoredCount: 12,
    unitsPerQuestion: 1,
    omitted: false,
    rule: null,
    groupTotal: null,
    effectiveRule: null,
    level: null,
    maxPerQuestion: null,
    rowMax: null,
    basis: null,
    customized: false,
    needsReview: false,
    fingerprint: null,
    previous: null,
    defaultMaxPerQuestion: null,
    hasDefault: false,
    issues: [],
    ...patch,
  };
}

function draft(patch: Partial<ScoringDraft> = {}): ScoringDraft {
  return {
    examRule: null,
    scopeRules: [],
    rows: {},
    settings: { bands: [] },
    ...patch,
  };
}

describe("quy tắc chấm (UNI-3061)", () => {
  it("điểm tối đa mỗi câu theo cách chấm", () => {
    expect(maxPerQuestion(WHOLE, 1)).toBe(0.25);
    expect(maxPerQuestion(rule({ mode: "PER_UNIT", unitPoints: 0.25 }), 4)).toBe(1);
    expect(maxPerQuestion(rule({ mode: "PER_UNIT", unitPoints: 0.25 }), null)).toBeNull();
    expect(maxPerQuestion(rule({ mode: "COUNT_TABLE", levels: [0, 0.1, 0.25, 0.5, 1] }), 4)).toBe(1);
    expect(maxPerQuestion(rule({ mode: "COUNT_TABLE", levels: [null, null] }), 4)).toBeNull();
    expect(maxPerQuestion(null, 1)).toBeNull();
  });

  it("báo giá trị còn thiếu (Chưa đủ quy tắc); ô trống khác 0", () => {
    expect(missingValues(null)).toEqual(["mode"]);
    expect(missingValues(WHOLE)).toEqual([]);
    expect(missingValues(rule({ mode: "WHOLE_ITEM", points: 1 }))).toEqual(["wrongPoints", "blankPoints"]);
    expect(missingValues(rule({ mode: "MULTI_ANSWER", points: 1, multiAnswer: { oneCorrect: 0.5, missing: null, mixed: 0 } }))).toEqual([
      "multiAnswer.missing",
    ]);
    expect(missingValues(rule({ mode: "COUNT_TABLE", levels: [0, null, 0.5] }))).toEqual(["levels"]);
    expect(missingValues(rule({ mode: "MANUAL", points: 0 }))).toEqual([]);
  });

  it("cách chấm hợp với dạng câu; câu chùm theo dạng câu con", () => {
    expect(modesFor(row({ questionType: "ESSAY" }))).toEqual(["MANUAL"]);
    expect(modesFor(row({ questionType: "MULTIPLE_CHOICE" }))).toEqual(["WHOLE_ITEM", "MULTI_ANSWER"]);
    expect(modesFor(row({ questionType: "QUESTION_SET", childAnswerType: "TRUE_FALSE" }))).toEqual(["WHOLE_ITEM", "PER_UNIT", "COUNT_TABLE"]);
    expect(modesFor(row({ questionType: "SHORT_ANSWER" }))).toEqual(["WHOLE_ITEM"]);
    expect(modesFor(row({ questionType: "SINGLE_CHOICE" }), "QUESTION_POINTS")).toContain("QUESTION_POINTS");
  });

  it("đổi cách chấm giữ điểm tối đa, bảng mức có ô 0 ý đúng = 0", () => {
    expect(ruleForMode("WHOLE_ITEM", rule({ mode: "PER_UNIT", unitPoints: 0.25 }), 4)).toMatchObject({ points: 1, wrongPoints: 0, blankPoints: 0 });
    expect(ruleForMode("COUNT_TABLE", null, 4).levels).toEqual([0, null, null, null, null]);
  });
});

describe("kế thừa và tổng", () => {
  it("quy tắc hiệu lực: dòng → môn → phần → toàn bài", () => {
    const target = row({});
    const exam = rule({ mode: "WHOLE_ITEM", points: 1, wrongPoints: 0, blankPoints: 0 });
    const part = rule({ mode: "WHOLE_ITEM", points: 2, wrongPoints: 0, blankPoints: 0 });
    let current = draft({ examRule: exam });
    expect(effectiveRuleOf(current, target)).toEqual({ rule: exam, level: "EXAM" });
    current = withScopeRule(current, "p1", null, part);
    expect(effectiveRuleOf(current, target).level).toBe("PART");
    current = withScopeRule(current, "p1", "s1", WHOLE);
    expect(effectiveRuleOf(current, target).level).toBe("SECTION");
    current = withRowRule(current, "b1", rule({ mode: "WHOLE_ITEM", points: 3, wrongPoints: 0, blankPoints: 0 }), null);
    expect(effectiveRuleOf(current, target)).toMatchObject({ level: "ROW", rule: { points: 3 } });
  });

  it("tổng nhóm chia đều cho số câu được chấm", () => {
    const current = withRowRule(draft(), "b1", rule({ mode: "WHOLE_ITEM", wrongPoints: 0, blankPoints: 0 }), 3);
    const live = liveRow(current, row({}), draft());
    expect(live.maxPerQuestion).toBe(0.25);
    expect(live.rowMax).toBe(3);
    expect(splitExact(3, 12)).toBe(true);
    expect(splitExact(1, 3)).toBe(false);
  });

  it("tổng bài: nhánh lựa chọn chỉ tính nhánh lớn nhất, nhóm tạm bỏ qua không tính", () => {
    const current = draft({ examRule: WHOLE });
    const lives = [
      row({ blockId: "shared", scoredCount: 4 }),
      row({ blockId: "omitted", scoredCount: 4, omitted: true }),
      row({ blockId: "a", optionId: "oA", scoredCount: 8 }),
      row({ blockId: "b", optionId: "oB", scoredCount: 12 }),
    ].map((item) => liveRow(current, item, current));
    expect(examTotalOf(lives)).toEqual({ total: 4, complete: true });
    const incomplete = liveRow(draft(), row({ blockId: "x" }), draft());
    expect(examTotalOf([...lives, incomplete]).complete).toBe(false);
  });
});

describe("bản nháp và yêu cầu lưu", () => {
  const scoring: ExamScoring = {
    examId: "e1",
    revision: 7,
    source: null,
    examRule: null,
    scopeRules: [],
    rows: [row({ rule: WHOLE }), row({ blockId: "b2", needsReview: true, rule: WHOLE }), row({ blockId: "b3" })],
    settings: draft().settings,
    issues: [],
    totals: { sections: {}, options: {}, parts: {}, exam: null, examComplete: false },
    blocking: true,
    templateDefaults: true,
  };

  it("gửi đủ mọi dòng có quy tắc riêng để giữ giá trị mặc định của mẫu", () => {
    const current = draftOf(scoring);
    expect(isDraftDirty(current, draftOf(scoring))).toBe(false);
    expect(requestRows(current).map((item) => item.blockId)).toEqual(["b1", "b2"]);
    const reviewed = withRowReviewed(current, "b2");
    expect(isDraftDirty(reviewed, current)).toBe(true);
    const body = toUpdateRequest(reviewed, scoring.revision);
    expect(body.expectedRevision).toBe(7);
    expect(body.rows).toEqual([
      { blockId: "b1", rule: { mode: "WHOLE_ITEM", points: 0.25, wrongPoints: 0, blankPoints: 0 }, needsReview: false },
      { blockId: "b2", rule: { mode: "WHOLE_ITEM", points: 0.25, wrongPoints: 0, blankPoints: 0 }, needsReview: false },
    ]);
  });

  it("dòng \"Cần kiểm tra lại\" chặn công bố như dòng chưa đủ quy tắc, bỏ chặn khi đã kiểm tra (BA 08/12)", () => {
    const flagged = row({ rule: WHOLE, effectiveRule: WHOLE, needsReview: true });
    const saved = draft({ rows: { b1: { rule: WHOLE, groupTotal: null, needsReview: true } } });
    expect(blocksPublish(liveRow(saved, flagged, saved), [], false)).toBe(true);
    // Still blocking while other edits are unsaved: the flag lives in the draft, not in the server issues.
    expect(blocksPublish(liveRow(saved, flagged, saved), [], true)).toBe(true);
    const reviewed = withRowReviewed(saved, "b1");
    expect(blocksPublish(liveRow(reviewed, flagged, saved), [], true)).toBe(false);
    expect(blocksPublish(liveRow(saved, { ...flagged, omitted: true }, saved), [], false)).toBe(false);
    const incomplete = row({ rule: rule({ mode: "WHOLE_ITEM", points: 0.25 }) });
    const withIncomplete = draft({ rows: { b1: { rule: incomplete.rule, groupTotal: null, needsReview: false } } });
    expect(blocksPublish(liveRow(withIncomplete, incomplete, withIncomplete), [], false)).toBe(true);
    const serverBlocked = row({ rule: WHOLE, issues: [{ code: "SCORING_LEVELS_SIZE", blockId: "b1", field: "levels", blocking: true, args: [] }] });
    const plain = draft({ rows: { b1: { rule: WHOLE, groupTotal: null, needsReview: false } } });
    expect(blocksPublish(liveRow(plain, serverBlocked, plain), [], false)).toBe(true);
    expect(blocksPublish(liveRow(plain, serverBlocked, plain), [], true)).toBe(false);
  });

  it("bỏ quy tắc riêng thì dòng quay về kế thừa", () => {
    const cleared = withRowRule(draftOf(scoring), "b1", null, null);
    expect(cleared.rows.b1).toBeUndefined();
  });

  it("câu chùm nhiều dạng: quy tắc riêng của dạng câu con đi qua đọc, đổi cách chấm và gửi lại", () => {
    const table = rule({ mode: "COUNT_TABLE", levels: [0, 1, 2, 3, 6], blankPoints: 0 });
    const cluster = rule({ mode: "WHOLE_ITEM", points: 6, wrongPoints: 0, blankPoints: 0, children: { TRUE_FALSE: table } });
    expect(mapRule({ mode: "WHOLE_ITEM", points: 6, wrongPoints: 0, blankPoints: 0, children: { TRUE_FALSE: { mode: "COUNT_TABLE", levels: [0, 1, 2, 3, 6], blankPoints: 0 } } })).toEqual(cluster);
    expect(ruleForMode("PER_UNIT", cluster, 1).children).toEqual({ TRUE_FALSE: table });
    expect(missingValues(cluster)).toEqual([]);
    expect(missingValues({ ...cluster, children: { TRUE_FALSE: rule({ mode: "COUNT_TABLE", levels: [0, null] }) } })).toEqual(["children"]);
    const body = toUpdateRequest(withRowRule(draftOf(scoring), "b1", cluster, null), scoring.revision);
    expect(body.rows?.[0]).toEqual({
      blockId: "b1",
      rule: { mode: "WHOLE_ITEM", points: 6, wrongPoints: 0, blankPoints: 0, children: { TRUE_FALSE: { mode: "COUNT_TABLE", levels: [0, 1, 2, 3, 6], blankPoints: 0 } } },
      needsReview: false,
    });
  });
});

describe("ô điểm", () => {
  it("nhận phẩy hoặc chấm, tối đa 4 chữ số lẻ; âm chỉ khi cho phép", () => {
    expect(parseDecimal("")).toBeNull();
    expect(parseDecimal("0,25")).toBe(0.25);
    expect(parseDecimal("0.1234")).toBe(0.1234);
    expect(parseDecimal("0.12345")).toBeUndefined();
    expect(parseDecimal("-0,25")).toBeUndefined();
    expect(parseDecimal("-0,25", true)).toBe(-0.25);
  });
});
