import type { ScoringRule } from "./types";

type Translate = (key: string, values?: Record<string, string | number>) => string;
type FormatNumber = (value: number) => string;

/** Một dòng mô tả ngắn gọn của quy tắc chấm điểm (UNI-1744 v2). */
export function ruleSummary(rule: ScoringRule | null, t: Translate, n: FormatNumber): string {
  if (!rule?.mode) return t("summary.none");
  const value = (amount: number | null | undefined) => (amount === null || amount === undefined ? t("summary.unset") : n(amount));
  switch (rule.mode) {
    case "FIXED_POINTS":
      return rule.wrongPoints && rule.wrongPoints < 0
        ? t("summary.FIXED_POINTS_PENALTY", { points: value(rule.points), deduct: n(Math.abs(rule.wrongPoints)) })
        : t("summary.FIXED_POINTS", { points: value(rule.points) });
    case "ALL_OR_NOTHING":
      return t("summary.ALL_OR_NOTHING", { points: value(rule.points) });
    case "PER_UNIT":
      return rule.unitPoints !== null
        ? t("summary.PER_UNIT_UNIT", { unit: n(rule.unitPoints) })
        : t("summary.PER_UNIT_SPLIT", { points: value(rule.points) });
    case "COUNT_TABLE":
      return t("summary.COUNT_TABLE", { levels: (rule.levels ?? []).map(value).join(" · ") });
    case "MULTI_ANSWER": {
      const ma = rule.multiAnswer;
      const policy = ma?.wrongPolicy
        ? ma.wrongPolicy === "DEDUCT_PER_WRONG"
          ? t("summary.multiPolicyDeduct", { penalty: value(ma.wrongPenalty) })
          : t(`summary.multiPolicy.${ma.wrongPolicy}`)
        : t("summary.unset");
      return t("summary.MULTI_ANSWER", { points: value(rule.points), policy });
    }
    case "IRT":
      return t("summary.IRT", { max: value(rule.partMaxPoints) });
    case "MANUAL":
      return t("summary.MANUAL", { points: value(rule.points) });
    case "QUESTION_POINTS":
      return t("summary.QUESTION_POINTS", { points: value(rule.points) });
  }
}
