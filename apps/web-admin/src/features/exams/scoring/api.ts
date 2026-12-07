import type { components } from "@thi360/api-client";
import { createBrowserApiClient } from "@/lib/api/client";
import { toExamsApiError } from "../errors";
import { requestRows } from "./model";
import {
  BAND_BASES,
  ROUNDING_MODES,
  SCORING_BASES,
  SCORING_MODES,
  type ExamScoring,
  type RestorePreview,
  type RestoreScope,
  type ScoringBasis,
  type ScoringDraft,
  type ScoringFingerprint,
  type ScoringIssue,
  type ScoringLevel,
  type ScoringRow,
  type ScoringRule,
  type ScoringSettings,
  type TrialAnswer,
  type TrialResult,
} from "./types";

type ApiScoring = components["schemas"]["ExamScoringResponse"];
type ApiRow = components["schemas"]["ExamScoringRow"];
type ApiRule = components["schemas"]["ScoringRule"];
type ApiSettings = components["schemas"]["ScoringSettings"];
type ApiIssue = components["schemas"]["ExamScoringIssue"];
type ApiFingerprint = components["schemas"]["ExamScoringFingerprint"];
type ApiUpdate = components["schemas"]["UpdateExamScoringRequest"];

const LEVELS: readonly ScoringLevel[] = ["ROW", "SECTION", "PART", "EXAM"];

function oneOf<T extends string>(values: readonly T[], value: string | undefined | null): T | null {
  return values.find((candidate) => candidate === value) ?? null;
}

function num(value: number | undefined | null): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

export function mapRule(rule: ApiRule | undefined | null): ScoringRule | null {
  if (!rule) return null;
  return {
    mode: oneOf(SCORING_MODES, rule.mode),
    points: num(rule.points),
    unitPoints: num(rule.unitPoints),
    levels: rule.levels ? rule.levels.map((value) => num(value)) : null,
    multiAnswer: rule.multiAnswer
      ? { oneCorrect: num(rule.multiAnswer.oneCorrect), missing: num(rule.multiAnswer.missing), mixed: num(rule.multiAnswer.mixed) }
      : null,
    wrongPoints: num(rule.wrongPoints),
    blankPoints: num(rule.blankPoints),
    children: rule.children
      ? Object.fromEntries(
          Object.entries(rule.children).flatMap(([type, child]) => {
            const mapped = mapRule(child);
            return mapped ? [[type, mapped]] : [];
          }),
        )
      : null,
  };
}

function toApiRule(rule: ScoringRule): ApiRule {
  const body: ApiRule = {};
  if (rule.mode) body.mode = rule.mode;
  if (rule.points !== null) body.points = rule.points;
  if (rule.unitPoints !== null) body.unitPoints = rule.unitPoints;
  // Ô bảng mức để trống gửi như "chưa khai báo"; máy chủ báo "Chưa đủ quy tắc" cho đúng dòng.
  if (rule.levels) body.levels = rule.levels as number[];
  if (rule.multiAnswer) {
    body.multiAnswer = {
      ...(rule.multiAnswer.oneCorrect !== null ? { oneCorrect: rule.multiAnswer.oneCorrect } : {}),
      ...(rule.multiAnswer.missing !== null ? { missing: rule.multiAnswer.missing } : {}),
      ...(rule.multiAnswer.mixed !== null ? { mixed: rule.multiAnswer.mixed } : {}),
    };
  }
  if (rule.wrongPoints !== null) body.wrongPoints = rule.wrongPoints;
  if (rule.blankPoints !== null) body.blankPoints = rule.blankPoints;
  if (rule.children) {
    body.children = Object.fromEntries(Object.entries(rule.children).flatMap(([type, child]) => (child ? [[type, toApiRule(child)]] : [])));
  }
  return body;
}

function mapSettings(settings: ApiSettings | undefined | null): ScoringSettings {
  return {
    scale: settings?.scale ?? 2,
    roundingMode: oneOf(ROUNDING_MODES, settings?.roundingMode) ?? "HALF_UP",
    bands: (settings?.bands ?? []).map((band) => ({ from: num(band.from), to: num(band.to), label: band.label ?? "" })),
    bandBasis: oneOf(BAND_BASES, settings?.bandBasis) ?? "RAW",
  };
}

function toApiSettings(settings: ScoringSettings): ApiSettings {
  return {
    scale: settings.scale,
    roundingMode: settings.roundingMode,
    bandBasis: settings.bandBasis,
    bands: settings.bands.map((band) => ({
      ...(band.from !== null ? { from: band.from } : {}),
      ...(band.to !== null ? { to: band.to } : {}),
      label: band.label,
    })),
  };
}

function mapIssue(issue: ApiIssue): ScoringIssue {
  return {
    code: issue.code ?? "",
    blockId: issue.blockId ?? null,
    field: issue.field ?? null,
    blocking: issue.blocking ?? false,
    args: issue.args ?? [],
  };
}

function mapFingerprint(value: ApiFingerprint | undefined | null): ScoringFingerprint | null {
  if (!value) return null;
  return {
    questionType: value.questionType ?? null,
    childAnswerType: value.childAnswerType ?? null,
    questionCount: num(value.questionCount),
    unitsPerQuestion: num(value.unitsPerQuestion),
    omitted: value.omitted ?? false,
  };
}

function mapRow(row: ApiRow): ScoringRow {
  return {
    blockId: row.blockId,
    blockName: row.blockName ?? "",
    partId: row.partId,
    partName: row.partName ?? "",
    partOrder: row.partOrder ?? 0,
    sectionId: row.sectionId ?? null,
    subjectCode: row.subjectCode ?? null,
    optionId: row.optionId ?? null,
    optionCode: row.optionCode ?? null,
    optionName: row.optionName ?? null,
    pool: row.pool ?? false,
    questionType: row.questionType ?? null,
    childAnswerType: row.childAnswerType ?? null,
    questionCount: num(row.questionCount),
    scoredCount: num(row.scoredCount),
    unitsPerQuestion: num(row.unitsPerQuestion),
    omitted: row.omitted ?? false,
    rule: mapRule(row.rule),
    groupTotal: num(row.groupTotal),
    effectiveRule: mapRule(row.effectiveRule),
    level: oneOf(LEVELS, row.level),
    maxPerQuestion: num(row.maxPerQuestion),
    rowMax: num(row.rowMax),
    basis: oneOf<ScoringBasis>(SCORING_BASES, row.basis),
    customized: row.customized ?? false,
    needsReview: row.needsReview ?? false,
    fingerprint: mapFingerprint(row.fingerprint),
    previous: mapFingerprint(row.previous),
    defaultMaxPerQuestion: num(row.defaultMaxPerQuestion),
    hasDefault: row.hasDefault ?? false,
    issues: (row.issues ?? []).map(mapIssue),
  };
}

function numbers(record: Record<string, number> | undefined): Record<string, number> {
  return Object.fromEntries(Object.entries(record ?? {}).filter(([, value]) => typeof value === "number"));
}

export function mapScoring(data: ApiScoring): ExamScoring {
  return {
    examId: data.examId,
    revision: data.revision,
    source: data.source
      ? {
          templateCode: data.source.templateCode ?? null,
          templateLabel: data.source.templateLabel ?? null,
          kindCode: data.source.kindCode ?? null,
          scope: data.source.scope ?? null,
          partCode: data.source.partCode ?? null,
          subjectCode: data.source.subjectCode ?? null,
          structureYear: num(data.source.structureYear),
          migrated: data.source.migrated ?? false,
        }
      : null,
    examRule: mapRule(data.examRule),
    scopeRules: (data.scopeRules ?? []).flatMap((scope) => {
      const rule = mapRule(scope.rule);
      return rule ? [{ partId: scope.partId, sectionId: scope.sectionId ?? null, rule }] : [];
    }),
    rows: (data.rows ?? []).map(mapRow),
    settings: mapSettings(data.settings),
    issues: (data.issues ?? []).map(mapIssue),
    totals: {
      sections: numbers(data.totals?.sections),
      options: numbers(data.totals?.options),
      parts: numbers(data.totals?.parts),
      exam: num(data.totals?.exam),
      examComplete: data.totals?.examComplete ?? false,
    },
    blocking: data.blocking ?? false,
    templateDefaults: data.templateDefaults ?? false,
  };
}

export function toUpdateRequest(draft: ScoringDraft, revision: number): ApiUpdate {
  return {
    expectedRevision: revision,
    ...(draft.examRule ? { examRule: toApiRule(draft.examRule) } : {}),
    scopeRules: draft.scopeRules.map((scope) => ({
      partId: scope.partId,
      ...(scope.sectionId ? { sectionId: scope.sectionId } : {}),
      rule: toApiRule(scope.rule),
    })),
    rows: requestRows(draft).map(({ blockId, rule, groupTotal, needsReview }) => ({
      blockId,
      ...(rule ? { rule: toApiRule(rule) } : {}),
      ...(groupTotal !== undefined ? { groupTotal } : {}),
      ...(needsReview !== undefined ? { needsReview } : {}),
    })),
    settings: toApiSettings(draft.settings),
  };
}

export async function getExamScoring(examId: string): Promise<ExamScoring> {
  const client = createBrowserApiClient();
  const { data, error, response } = await client.GET("/api/v1/admin/exams/{examId}/scoring", {
    params: { path: { examId } },
  });
  if (!response.ok || !data) throw toExamsApiError(response.status, error);
  return mapScoring(data);
}

export async function updateExamScoring(examId: string, draft: ScoringDraft, revision: number): Promise<ExamScoring> {
  const client = createBrowserApiClient();
  const { data, error, response } = await client.PUT("/api/v1/admin/exams/{examId}/scoring", {
    params: { path: { examId } },
    body: toUpdateRequest(draft, revision),
  });
  if (!response.ok || !data) throw toExamsApiError(response.status, error);
  return mapScoring(data);
}

export async function restoreExamScoring(
  examId: string,
  request: { scope: RestoreScope; targetId: string | null; revision: number; apply: boolean },
): Promise<RestorePreview> {
  const client = createBrowserApiClient();
  const { data, error, response } = await client.POST("/api/v1/admin/exams/{examId}/scoring/restore", {
    params: { path: { examId } },
    body: {
      expectedRevision: request.revision,
      scope: request.scope,
      ...(request.targetId ? { targetId: request.targetId } : {}),
      apply: request.apply,
    },
  });
  if (!response.ok || !data) throw toExamsApiError(response.status, error);
  return {
    applied: data.applied ?? false,
    scoring: data.scoring ? mapScoring(data.scoring) : null,
    changes: (data.changes ?? []).map((change) => ({
      blockId: change.blockId ?? "",
      blockName: change.blockName ?? "",
      current: mapRule(change.current),
      defaults: mapRule(change.defaults),
      currentMax: num(change.currentMax),
      defaultMax: num(change.defaultMax),
    })),
  };
}

export async function trialExamScoring(
  examId: string,
  answers: readonly TrialAnswer[],
  draft: { draft: ScoringDraft; revision: number } | null,
): Promise<TrialResult> {
  const client = createBrowserApiClient();
  const { data, error, response } = await client.POST("/api/v1/admin/exams/{examId}/scoring/trial", {
    params: { path: { examId } },
    body: {
      ...(draft ? { draft: toUpdateRequest(draft.draft, draft.revision) } : {}),
      answers: answers.map((answer) => ({ ...answer })),
    },
  });
  if (!response.ok || !data) throw toExamsApiError(response.status, error);
  return {
    lines: (data.lines ?? []).map((line) => ({
      blockId: line.blockId ?? "",
      earned: num(line.earned) ?? 0,
      max: num(line.max),
      outcome: line.outcome ?? "",
      reason: line.reason ?? null,
      level: oneOf(LEVELS, line.level),
    })),
    total: num(data.total) ?? 0,
    max: num(data.max) ?? 0,
    rounded: num(data.rounded) ?? 0,
    band: data.band ?? null,
  };
}
