"use client";

import { Label, Switch } from "@thi360/ui";
import { PenLine } from "lucide-react";
import { useTranslations } from "next-intl";
import { useId } from "react";
import type { MultipleChoiceRule, ScoringDefaults } from "@/features/content/types";
import type { BlockExpectedScoring, QuestionBlock } from "../types";
import { ChoiceCardGroup } from "./create-exam-fields";

function round(value: number): number {
  return Math.round(value * 10_000) / 10_000;
}

/** Bảng chia đều theo số ý: đúng `i` ý được `i / n` điểm của câu. */
export function evenTrueFalseTable(statementCount: number, points: number): number[] {
  return Array.from({ length: statementCount }, (_, index) => round((points * (index + 1)) / statementCount));
}

export function defaultTrueFalseTable(defaults: ScoringDefaults | null, points: number): number[] {
  const table = defaults?.trueFalse.table;
  if (!table?.length) return evenTrueFalseTable(4, points);
  const max = table.at(-1) || 1;
  return table.map((value) => round((value * points) / max));
}

export function expectedScoringFor(
  questionType: QuestionBlock["questionType"],
  defaults: ScoringDefaults | null,
  points: number,
): BlockExpectedScoring | undefined {
  if (questionType === "TRUE_FALSE" && defaults?.trueFalse.table.length) {
    return { trueFalseTable: defaultTrueFalseTable(defaults, points) };
  }
  if (questionType === "MULTIPLE_CHOICE" && defaults) return { multipleChoiceRule: defaults.multipleChoiceRule };
  return undefined;
}

interface BlockScoringEditorProps {
  block: QuestionBlock;
  /** Quy tắc chấm mặc định của kỳ thi; `null` khi chưa tải được danh mục. */
  defaults: ScoringDefaults | null;
  onChange: (expectedScoring: BlockExpectedScoring | undefined) => void;
}

/**
 * Quy tắc chấm mong đợi của nhóm ở bước Cấu trúc: chỉ còn quy tắc câu nhiều đáp án (lọc nguồn theo quy tắc của câu).
 * Bảng điểm Đúng/Sai và mọi mức điểm đặt ở bước "Thiết lập điểm" (UNI-3061).
 */
export function BlockScoringEditor({ block, defaults, onChange }: BlockScoringEditorProps) {
  const t = useTranslations("exams.structure.scoring");
  const switchId = useId();
  const hintId = useId();

  if (block.questionType === "ESSAY") {
    return (
      <section className="flex flex-col gap-2 rounded-md border border-border p-4" aria-label={t("title")}>
        <h3 className="flex items-center gap-2 text-label font-semibold text-text">
          <PenLine aria-hidden className="size-4 shrink-0" />
          {t("title")}
        </h3>
        <p className="text-body text-text-secondary">{t("essay")}</p>
      </section>
    );
  }
  if (block.questionType !== "MULTIPLE_CHOICE") return null;

  const rule = block.expectedScoring?.multipleChoiceRule;
  const enabled = Boolean(rule);

  const toggle = (on: boolean) => {
    if (!on) onChange(undefined);
    else onChange({ multipleChoiceRule: defaults?.multipleChoiceRule ?? "ALL_OR_NOTHING" });
  };

  return (
    <section className="flex flex-col gap-3 rounded-md border border-border p-4" aria-label={t("title")}>
      <h3 className="text-label font-semibold text-text">{t("title")}</h3>
      <div className="flex items-start gap-3">
        <Switch id={switchId} checked={enabled} aria-describedby={hintId} onCheckedChange={toggle} />
        <div className="flex flex-col gap-0.5">
          <Label htmlFor={switchId} className="cursor-pointer text-body font-medium text-text">
            {t("compare")}
          </Label>
          <p id={hintId} className="text-caption text-text-muted">
            {t("compareHint")}
          </p>
        </div>
      </div>

      {enabled && rule && (
        <ChoiceCardGroup<MultipleChoiceRule>
          legend={t("ruleLegend")}
          name={`${block.id}-scoring-rule`}
          value={rule}
          onChange={(multipleChoiceRule) => onChange({ multipleChoiceRule })}
          options={[
            { value: "ALL_OR_NOTHING", label: t("rules.ALL_OR_NOTHING"), description: t("ruleHints.ALL_OR_NOTHING") },
            { value: "PARTIAL", label: t("rules.PARTIAL"), description: t("ruleHints.PARTIAL") },
          ]}
        />
      )}
    </section>
  );
}
