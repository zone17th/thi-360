import type { ScoringRule } from "./types";

type Translate = (key: string, values?: Record<string, string | number>) => string;
type FormatNumber = (value: number) => string;

/**
 * Một dòng chữ mô tả quy tắc, ví dụ "Đúng trọn câu: 0,25 · sai 0 · bỏ trống 0", kèm quy tắc riêng của từng dạng câu
 * con (câu chùm nhiều dạng).
 */
export function ruleSummary(rule: ScoringRule | null, t: Translate, n: FormatNumber): string {
  const own = ownSummary(rule, t, n);
  const children = Object.entries(rule?.children ?? {}).flatMap(([type, child]) =>
    child ? [t("summary.child", { type: t(`types.${type}`), rule: ownSummary(child, t, n) })] : [],
  );
  return [own, ...children].join(" · ");
}

function ownSummary(rule: ScoringRule | null, t: Translate, n: FormatNumber): string {
  if (!rule?.mode) return t("summary.none");
  const value = (amount: number | null) => (amount === null ? t("summary.unset") : n(amount));
  switch (rule.mode) {
    case "WHOLE_ITEM":
      return t("summary.WHOLE_ITEM", { points: value(rule.points), wrong: value(rule.wrongPoints), blank: value(rule.blankPoints) });
    case "PER_UNIT":
      return rule.unitPoints !== null
        ? t("summary.PER_UNIT_UNIT", { unit: n(rule.unitPoints) })
        : t("summary.PER_UNIT_SPLIT", { points: value(rule.points) });
    case "COUNT_TABLE":
      return t("summary.COUNT_TABLE", { levels: (rule.levels ?? []).map(value).join(" / ") });
    case "MULTI_ANSWER":
      return t("summary.MULTI_ANSWER", {
        points: value(rule.points),
        one: value(rule.multiAnswer?.oneCorrect ?? null),
        missing: value(rule.multiAnswer?.missing ?? null),
        mixed: value(rule.multiAnswer?.mixed ?? null),
      });
    case "MANUAL":
      return t("summary.MANUAL", { points: value(rule.points) });
    case "QUESTION_POINTS":
      return t("summary.QUESTION_POINTS", { points: value(rule.points) });
  }
}
