"use client";

import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  FormField,
  Select,
  Switch,
} from "@thi360/ui";
import { CircleAlert } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
import { useId, useState } from "react";
import { formatDisplayScore } from "../display-number";
import { DecimalInput } from "./decimal-input";
import { maxPerQuestion, missingValues, modesFor, roundPoints, ruleForMode, splitExact, withGroupTotal } from "./model";
import { ruleSummary } from "./rule-summary";
import type { ScoringMode, ScoringRow, ScoringRule } from "./types";

export interface RuleEditorTarget {
  /** Tiêu đề: tên nhóm, môn, phần hoặc "Toàn bài". */
  title: string;
  /** Dòng đang sửa (nhóm câu); `null` khi sửa quy tắc chung của phần/môn/bài. */
  row: ScoringRow | null;
  rule: ScoringRule | null;
  groupTotal: number | null;
  /** Quy tắc sẽ áp khi bỏ quy tắc riêng (để nói rõ cho người soạn); `null` khi không có. */
  inherited: ScoringRule | null;
  /** Đang sửa quy tắc riêng của dạng câu con này trong câu chùm: không có tổng nhóm. */
  childType?: string;
}

interface RuleEditorDialogProps {
  target: RuleEditorTarget | null;
  onClose: () => void;
  onSave: (rule: ScoringRule | null, groupTotal: number | null) => void;
}

export function RuleEditorDialog({ target, onClose, onSave }: RuleEditorDialogProps) {
  const t = useTranslations("exams.scoring");
  return (
    <Dialog open={target !== null} onOpenChange={(open) => (!open ? onClose() : undefined)}>
      <DialogContent size="lg" closeLabel={t("close")} data-testid="scoring-rule-dialog">
        {target ? <RuleEditorBody key={target.title} target={target} onClose={onClose} onSave={onSave} /> : null}
      </DialogContent>
    </Dialog>
  );
}

function RuleEditorBody({ target, onClose, onSave }: { target: RuleEditorTarget } & Omit<RuleEditorDialogProps, "target">) {
  const t = useTranslations("exams.scoring");
  const format = useFormatter();
  const row = target.row;
  const units = row?.unitsPerQuestion ?? null;
  const [rule, setRule] = useState<ScoringRule | null>(target.rule ?? (target.inherited ? { ...target.inherited } : null));
  const [splitTotal, setSplitTotal] = useState(target.groupTotal !== null);
  const [groupTotal, setGroupTotal] = useState<number | null>(target.groupTotal);
  const [perUnitBy, setPerUnitBy] = useState<"unit" | "question">(rule?.mode === "PER_UNIT" && rule.unitPoints === null && rule.points !== null ? "question" : "unit");
  const modes = modesFor(row, target.rule?.mode ?? null);
  const scoredCount = row ? (row.omitted ? 0 : (row.scoredCount ?? 0)) : null;
  const [childEditing, setChildEditing] = useState<string | null>(null);
  const childRule = childEditing ? (rule?.children?.[childEditing] ?? null) : null;
  const canSplit = !target.childType && row !== null && rule !== null && (rule.mode === "WHOLE_ITEM" || rule.mode === "MULTI_ANSWER" || rule.mode === "MANUAL" || rule.mode === "PER_UNIT");
  const applied = rule && canSplit && splitTotal ? withGroupTotal(rule, groupTotal, scoredCount) : rule;
  const max = maxPerQuestion(applied, units);
  const missing = applied ? missingValues(applied) : ["mode"];
  const n = (value: number | null) => (value === null ? t("notSet") : formatDisplayScore(format, value));
  const levelsId = useId();

  const patch = (next: Partial<ScoringRule>) => setRule((current) => (current ? { ...current, ...next } : current));

  const pointsField = (field: "points" | "wrongPoints" | "blankPoints", label: string, hint?: string) => (
    <FormField label={label} hint={hint}>
      {(props) => (
        <DecimalInput
          {...props}
          data-scoring-field={field}
          allowNegative={field !== "points"}
          value={rule?.[field] ?? null}
          onValueChange={(value) => patch({ [field]: value })}
        />
      )}
    </FormField>
  );

  return (
    <>
      <DialogHeader>
        <DialogTitle>{t("editor.title", { name: target.title })}</DialogTitle>
        <DialogDescription>
          {target.childType
            ? t("editor.childDescription", { type: t(`types.${target.childType}`) })
            : row
            ? t("editor.rowDescription", {
                type: t(`types.${row.questionType ?? "UNKNOWN"}`),
                count: row.scoredCount ?? 0,
                units: units ?? 1,
              })
            : t("editor.scopeDescription")}
        </DialogDescription>
      </DialogHeader>
      <div className="flex flex-col gap-4">
        <FormField label={t("editor.mode")}>
          {(props) => (
            <Select
              id={props.id}
              aria-describedby={props["aria-describedby"]}
              value={rule?.mode ?? ""}
              placeholder={t("editor.modePlaceholder")}
              options={modes.map((mode) => ({ value: mode, label: t(`modes.${mode}`) }))}
              onValueChange={(value) => {
                const mode = modes.find((candidate) => candidate === value);
                if (mode) setRule(ruleForMode(mode as ScoringMode, rule, units));
              }}
            />
          )}
        </FormField>
        {rule?.mode ? <p className="text-caption text-text-muted">{t(`modeHints.${rule.mode}`)}</p> : null}

        {rule?.mode === "WHOLE_ITEM" ? (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            {!splitTotal && pointsField("points", t("fields.points"))}
            {pointsField("wrongPoints", t("fields.wrongPoints"))}
            {pointsField("blankPoints", t("fields.blankPoints"))}
          </div>
        ) : null}

        {rule?.mode === "PER_UNIT" ? (
          <div className="flex flex-col gap-3">
            {!splitTotal ? (
              <>
                <Select
                  aria-label={t("fields.perUnitBy")}
                  value={perUnitBy}
                  options={[
                    { value: "unit", label: t("fields.perUnitByUnit") },
                    { value: "question", label: t("fields.perUnitByQuestion") },
                  ]}
                  onValueChange={(value) => {
                    const by = value === "question" ? "question" : "unit";
                    setPerUnitBy(by);
                    patch(by === "unit" ? { points: null } : { unitPoints: null });
                  }}
                />
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {perUnitBy === "unit" ? (
                    <FormField label={t("fields.unitPoints")} hint={units ? t("fields.unitsHint", { units }) : undefined}>
                      {(props) => (
                        <DecimalInput {...props} data-scoring-field="unitPoints" value={rule.unitPoints} onValueChange={(value) => patch({ unitPoints: value })} />
                      )}
                    </FormField>
                  ) : (
                    pointsField("points", t("fields.points"), units ? t("fields.splitUnitsHint", { units }) : undefined)
                  )}
                  {pointsField("blankPoints", t("fields.blankPoints"))}
                </div>
              </>
            ) : (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">{pointsField("blankPoints", t("fields.blankPoints"))}</div>
            )}
          </div>
        ) : null}

        {rule?.mode === "COUNT_TABLE" ? (
          <fieldset className="flex flex-col gap-2" aria-describedby={levelsId}>
            <legend className="text-body font-medium text-text-primary">{t("fields.levels")}</legend>
            <p id={levelsId} className="text-caption text-text-muted">
              {t("fields.levelsHint")}
            </p>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
              {(rule.levels ?? []).map((value, index) => (
                <FormField key={index} label={t("fields.levelLabel", { count: index })}>
                  {(props) => (
                    <DecimalInput
                      {...props}
                      data-scoring-field={`levels.${index}`}
                      value={value}
                      onValueChange={(next) => patch({ levels: (rule.levels ?? []).map((old, at) => (at === index ? next : old)) })}
                    />
                  )}
                </FormField>
              ))}
            </div>
            {units !== null && (rule.levels?.length ?? 0) !== units + 1 ? (
              <p className="flex items-center gap-1.5 text-caption text-warning">
                <CircleAlert aria-hidden className="size-4" />
                {t("fields.levelsSize", { units, levels: rule.levels?.length ?? 0 })}
              </p>
            ) : null}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">{pointsField("blankPoints", t("fields.blankPoints"))}</div>
          </fieldset>
        ) : null}

        {rule?.mode === "MULTI_ANSWER" ? (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {!splitTotal && pointsField("points", t("fields.multiFull"))}
            {(["oneCorrect", "missing", "mixed"] as const).map((level) => (
              <FormField key={level} label={t(`fields.multi.${level}`)}>
                {(props) => (
                  <DecimalInput
                    {...props}
                    data-scoring-field={`multiAnswer.${level}`}
                    value={rule.multiAnswer?.[level] ?? null}
                    onValueChange={(value) =>
                      patch({ multiAnswer: { oneCorrect: null, missing: null, mixed: null, ...rule.multiAnswer, [level]: value } })
                    }
                  />
                )}
              </FormField>
            ))}
            {pointsField("blankPoints", t("fields.blankPoints"))}
          </div>
        ) : null}

        {rule?.mode === "MANUAL" && !splitTotal ? (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">{pointsField("points", t("fields.manualPoints"))}</div>
        ) : null}

        {rule?.mode === "QUESTION_POINTS" ? (
          <p className="rounded-lg border border-warning/30 bg-warning-bg px-3 py-2 text-body text-text-secondary">{t("fields.questionPoints")}</p>
        ) : null}

        {canSplit ? (
          <div className="flex flex-col gap-2 rounded-lg border border-border px-3 py-3">
            <label className="flex items-center justify-between gap-3 text-body text-text-primary">
              <span>{t("fields.splitTotal")}</span>
              <Switch
                checked={splitTotal}
                onCheckedChange={(checked) => {
                  setSplitTotal(checked);
                  if (!checked) setGroupTotal(null);
                  else if (max !== null && scoredCount) setGroupTotal(roundPoints(max * scoredCount));
                }}
                aria-label={t("fields.splitTotal")}
              />
            </label>
            {splitTotal ? (
              <>
                <FormField label={t("fields.groupTotal")} hint={t("fields.groupTotalHint", { count: scoredCount ?? 0 })}>
                  {(props) => <DecimalInput {...props} data-scoring-field="groupTotal" value={groupTotal} onValueChange={setGroupTotal} />}
                </FormField>
                {groupTotal !== null && scoredCount ? (
                  <p className={splitExact(groupTotal, scoredCount) ? "text-caption text-text-muted" : "text-caption text-warning"}>
                    {splitExact(groupTotal, scoredCount)
                      ? t("fields.splitEach", { each: n(roundPoints(groupTotal / scoredCount)) })
                      : t("fields.splitInexact", { each: n(roundPoints(groupTotal / scoredCount)) })}
                  </p>
                ) : null}
              </>
            ) : null}
          </div>
        ) : null}

        {rule?.children && Object.keys(rule.children).length > 0 ? (
          <section className="flex flex-col gap-2 rounded-lg border border-border px-3 py-3" data-testid="scoring-child-rules">
            <h3 className="text-body font-medium text-text-primary">{t("editor.childRules")}</h3>
            <p className="text-caption text-text-muted">{t("editor.childRulesHint")}</p>
            <ul className="flex flex-col gap-2">
              {Object.entries(rule.children).map(([type, child]) =>
                child ? (
                  <li key={type} className="flex flex-wrap items-center justify-between gap-2 text-body">
                    <span>{t("summary.child", { type: t(`types.${type}`), rule: ruleSummary(child, t, n) })}</span>
                    <Button type="button" variant="secondary" size="sm" onClick={() => setChildEditing(type)}>
                      {t("editor.editChild", { type: t(`types.${type}`) })}
                    </Button>
                  </li>
                ) : null,
              )}
            </ul>
          </section>
        ) : null}

        <dl className="grid grid-cols-2 gap-3 rounded-lg bg-subtle px-3 py-3 text-body">
          <div>
            <dt className="text-caption text-text-muted">{t("columns.maxPerQuestion")}</dt>
            <dd className="font-medium tabular-nums">{n(max)}</dd>
          </div>
          {row && !target.childType ? (
            <div>
              <dt className="text-caption text-text-muted">{t("columns.rowMax")}</dt>
              <dd className="font-medium tabular-nums">{max === null ? t("notSet") : n(roundPoints(max * (scoredCount ?? 0)))}</dd>
            </div>
          ) : null}
        </dl>
        {rule && missing.length > 0 ? (
          <p role="status" className="flex items-start gap-1.5 text-caption text-warning">
            <CircleAlert aria-hidden className="mt-0.5 size-4 shrink-0" />
            {t("editor.missing", { fields: missing.map((field) => t(`missingFields.${field.replace(".", "_")}`)).join(", ") })}
          </p>
        ) : null}
      </div>
      <DialogFooter>
        {target.rule ? (
          <Button type="button" variant="link" className="mr-auto" onClick={() => onSave(null, null)}>
            {target.inherited || !row ? t("editor.clear") : t("editor.clearUnset")}
          </Button>
        ) : null}
        <Button type="button" variant="secondary" onClick={onClose}>
          {t("cancel")}
        </Button>
        <Button
          type="button"
          disabled={!rule?.mode}
          onClick={() => {
            if (!rule) return;
            const keepTotal = canSplit && splitTotal ? groupTotal : null;
            // Có tổng nhóm thì máy chủ tự chia cho số câu được chấm (giữ đúng tổng khi số câu đổi), nên không gửi mức chia.
            onSave(keepTotal !== null ? { ...rule, points: null, unitPoints: rule.mode === "PER_UNIT" ? null : rule.unitPoints } : rule, keepTotal);
          }}
        >
          {t("editor.apply")}
        </Button>
      </DialogFooter>
      <RuleEditorDialog
        target={
          childEditing && rule
            ? {
                title: `${target.title} · ${t(`types.${childEditing}`)}`,
                row: row ? { ...row, questionType: childEditing, childAnswerType: null, unitsPerQuestion: null } : null,
                rule: childRule,
                groupTotal: null,
                inherited: { ...rule, children: null },
                childType: childEditing,
              }
            : null
        }
        onClose={() => setChildEditing(null)}
        onSave={(next) => {
          // Bỏ quy tắc riêng của dạng câu con: câu con dạng đó chấm theo quy tắc của câu chùm.
          setRule((current) => {
            if (!current || !childEditing) return current;
            const children = { ...current.children };
            if (next) children[childEditing] = next;
            else delete children[childEditing];
            return { ...current, children: Object.keys(children).length ? children : null };
          });
          setChildEditing(null);
        }}
      />
    </>
  );
}
