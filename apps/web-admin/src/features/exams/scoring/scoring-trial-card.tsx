"use client";

import { Button, Card, Checkbox, FormField, IconButton, Input, Select } from "@thi360/ui";
import { CircleAlert, Play, Plus, Trash2 } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
import { useId, useState } from "react";
import type { LiveRow } from "./model";
import { useTrialExamScoring } from "./queries";
import type { ScoringDraft, ScoringRow, TrialAnswer, TrialResult } from "./types";

type Outcome = "correct" | "wrong" | "blank";

interface TrialInput {
  key: number;
  blockId: string;
  outcome: Outcome;
  correctUnits: number;
  correctSelected: number;
  wrongSelected: number;
  totalCorrect: number;
}

/** Cách nhập của một câu chấm thử theo quy tắc đang áp cho dòng. */
function inputKind(live: LiveRow | undefined): "units" | "multi" | "single" {
  if (!live) return "single";
  if (live.rule?.mode === "MULTI_ANSWER") return "multi";
  if ((live.row.unitsPerQuestion ?? 1) > 1) return "units";
  return "single";
}

function toAnswer(input: TrialInput, live: LiveRow | undefined): TrialAnswer {
  const kind = inputKind(live);
  if (input.outcome === "blank") return { blockId: input.blockId, blank: true };
  if (kind === "multi") {
    return { blockId: input.blockId, correctSelected: input.correctSelected, wrongSelected: input.wrongSelected, totalCorrect: input.totalCorrect };
  }
  if (kind === "units") return { blockId: input.blockId, correctUnits: input.correctUnits };
  return { blockId: input.blockId, correctUnits: input.outcome === "correct" ? 1 : 0 };
}

/**
 * Chấm thử tại bước điểm: chọn nhóm, nhập số ý đúng hoặc đúng/sai/bỏ trống cho từng câu, xem điểm từng dòng, lý do và
 * tổng. Máy chủ chấm bằng cùng bộ xử lý với chấm thi thật, theo biểu điểm đang soạn (chưa lưu) nếu có.
 */
export function ScoringTrialCard({
  examId,
  rows,
  lives,
  draft,
}: {
  examId: string;
  rows: readonly ScoringRow[];
  lives: readonly LiveRow[];
  draft: { draft: ScoringDraft; revision: number } | null;
}) {
  const t = useTranslations("exams.scoring.trial");
  const format = useFormatter();
  const n = (value: number) => format.number(value, { maximumFractionDigits: 6 });
  const trial = useTrialExamScoring(examId);
  const scoredRows = rows.filter((row) => !row.omitted);
  const [inputs, setInputs] = useState<TrialInput[]>([]);
  const [nextKey, setNextKey] = useState(1);
  const [result, setResult] = useState<TrialResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const headingId = useId();
  const liveOf = (blockId: string) => lives.find((live) => live.row.blockId === blockId);

  const add = () => {
    const first = scoredRows[0];
    if (!first) return;
    setInputs((current) => [
      ...current,
      { key: nextKey, blockId: first.blockId, outcome: "correct", correctUnits: first.unitsPerQuestion ?? 1, correctSelected: 1, wrongSelected: 0, totalCorrect: 2 },
    ]);
    setNextKey((key) => key + 1);
    setResult(null);
  };

  const update = (key: number, patch: Partial<TrialInput>) => {
    setInputs((current) => current.map((input) => (input.key === key ? { ...input, ...patch } : input)));
    setResult(null);
  };

  const run = async () => {
    setError(null);
    try {
      setResult(await trial.mutateAsync({ answers: inputs.map((input) => toAnswer(input, liveOf(input.blockId))), draft }));
    } catch {
      setError(t("failed"));
    }
  };

  const integer = (value: string, max: number) => Math.max(0, Math.min(max, Number.parseInt(value, 10) || 0));

  return (
    <Card className="flex flex-col gap-4" aria-labelledby={headingId} data-testid="scoring-trial">
      <div className="flex flex-col gap-1">
        <h3 id={headingId} className="text-h4 font-semibold text-text-primary">
          {t("title")}
        </h3>
        <p className="text-caption text-text-muted">{draft ? t("descriptionDraft") : t("description")}</p>
      </div>
      {scoredRows.length === 0 ? <p className="text-body text-text-secondary">{t("noRows")}</p> : null}
      {inputs.map((input, index) => {
        const live = liveOf(input.blockId);
        const kind = inputKind(live);
        const units = live?.row.unitsPerQuestion ?? 1;
        const line = result?.lines[index];
        return (
          <div key={input.key} className="flex flex-col gap-2 rounded-lg border border-border px-3 py-3" data-testid="scoring-trial-line">
            <div className="grid grid-cols-1 items-end gap-2 sm:grid-cols-[2fr_1fr_1fr_auto]">
              <FormField label={t("group")}>
                {(props) => (
                  <Select
                    id={props.id}
                    value={input.blockId}
                    options={scoredRows.map((row) => ({ value: row.blockId, label: row.blockName || row.blockId }))}
                    onValueChange={(blockId) => update(input.key, { blockId, correctUnits: rows.find((row) => row.blockId === blockId)?.unitsPerQuestion ?? 1 })}
                  />
                )}
              </FormField>
              {kind === "units" ? (
                <FormField label={t("correctUnits", { units })}>
                  {(props) => (
                    <Input
                      {...props}
                      type="number"
                      min={0}
                      max={units}
                      disabled={input.outcome === "blank"}
                      value={input.correctUnits}
                      onChange={(event) => update(input.key, { correctUnits: integer(event.target.value, units) })}
                    />
                  )}
                </FormField>
              ) : null}
              {kind === "multi" ? (
                <>
                  <FormField label={t("correctSelected")}>
                    {(props) => (
                      <Input
                        {...props}
                        type="number"
                        min={0}
                        disabled={input.outcome === "blank"}
                        value={input.correctSelected}
                        onChange={(event) => update(input.key, { correctSelected: integer(event.target.value, 20) })}
                      />
                    )}
                  </FormField>
                  <FormField label={t("wrongSelected")}>
                    {(props) => (
                      <Input
                        {...props}
                        type="number"
                        min={0}
                        disabled={input.outcome === "blank"}
                        value={input.wrongSelected}
                        onChange={(event) => update(input.key, { wrongSelected: integer(event.target.value, 20) })}
                      />
                    )}
                  </FormField>
                </>
              ) : null}
              {kind === "single" ? (
                <FormField label={t("outcome")}>
                  {(props) => (
                    <Select
                      id={props.id}
                      value={input.outcome}
                      options={(["correct", "wrong", "blank"] as const).map((outcome) => ({ value: outcome, label: t(`outcomes.${outcome}`) }))}
                      onValueChange={(value) => update(input.key, { outcome: value === "wrong" ? "wrong" : value === "blank" ? "blank" : "correct" })}
                    />
                  )}
                </FormField>
              ) : null}
              <IconButton aria-label={t("remove", { index: index + 1 })} icon={<Trash2 />} onClick={() => setInputs((current) => current.filter((item) => item.key !== input.key))} />
            </div>
            {kind === "multi" ? (
              <FormField label={t("totalCorrect")}>
                {(props) => (
                  <Input
                    {...props}
                    type="number"
                    min={1}
                    className="max-w-40"
                    value={input.totalCorrect}
                    onChange={(event) => update(input.key, { totalCorrect: Math.max(1, integer(event.target.value, 20)) })}
                  />
                )}
              </FormField>
            ) : null}
            {kind !== "single" ? (
              <label className="flex items-center gap-2 text-body text-text-secondary">
                <Checkbox
                  checked={input.outcome === "blank"}
                  onCheckedChange={(checked) => update(input.key, { outcome: checked === true ? "blank" : "correct" })}
                />
                {t("outcomes.blank")}
              </label>
            ) : null}
            {line ? (
              <p className="text-body" data-testid="scoring-trial-result-line">
                <strong className="tabular-nums">
                  {t("lineScore", { earned: n(line.earned), max: line.max === null ? "—" : n(line.max) })}
                </strong>{" "}
                <span className="text-text-secondary">· {t(`reasons.${line.reason ?? "UNKNOWN"}`)}</span>
              </p>
            ) : null}
          </div>
        );
      })}
      <div className="flex flex-wrap gap-2">
        <Button type="button" variant="secondary" size="sm" disabled={scoredRows.length === 0} onClick={add}>
          <Plus aria-hidden />
          {t("add")}
        </Button>
        <Button type="button" size="sm" disabled={inputs.length === 0} loading={trial.isPending} onClick={() => void run()}>
          <Play aria-hidden />
          {t("run")}
        </Button>
      </div>
      {error ? (
        <p role="alert" className="flex items-start gap-1.5 text-body text-danger">
          <CircleAlert aria-hidden className="mt-0.5 size-4 shrink-0" />
          {error}
        </p>
      ) : null}
      {result ? (
        <dl className="grid grid-cols-2 gap-3 rounded-lg bg-subtle px-3 py-3 sm:grid-cols-4" data-testid="scoring-trial-total" aria-live="polite">
          <div>
            <dt className="text-caption text-text-muted">{t("total")}</dt>
            <dd className="font-semibold tabular-nums">{n(result.total)}</dd>
          </div>
          <div>
            <dt className="text-caption text-text-muted">{t("max")}</dt>
            <dd className="font-semibold tabular-nums">{n(result.max)}</dd>
          </div>
          <div>
            <dt className="text-caption text-text-muted">{t("rounded")}</dt>
            <dd className="font-semibold tabular-nums">{n(result.rounded)}</dd>
          </div>
          <div>
            <dt className="text-caption text-text-muted">{t("band")}</dt>
            <dd className="font-semibold">{result.band ?? t("noBand")}</dd>
          </div>
        </dl>
      ) : null}
    </Card>
  );
}
